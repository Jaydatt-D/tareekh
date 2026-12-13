// POST /api/v1/command — a spoken (or typed) command on any page.
// multipart/form-data: text or audio, lang, page, actions (the page's own
// list, JSON), pending (a change waiting for a yes, JSON).
//
// Rules in ten languages answer first; what they miss goes to the model
// ladder with the page's actions as its only choices. Nothing runs here: the
// page runs the action it gets back, and an action that changes data comes
// back with confirm: true and is run only after a yes.

import { z } from "zod";
import { llm, speech } from "@/adapters";
import { LANG_CODES, STAGE_CODES, type StageCode } from "@/core/domain/types";
import { detectLang } from "@/core/i18n/languages";
import { todayIst } from "@/core/speech/format";
import { fill, matchCommand, proceed, startsDictation, type Decision } from "@/core/voice-commands/match";
import { replyFor } from "@/core/voice-commands/reply";
import type { Chosen, CommandReply, PageAction } from "@/core/voice-commands/types";
import { COMMAND_WORDS } from "@/core/voice-commands/words";
import { asksLawyerNews, GLOBAL_WORDS, splitRequests } from "@/core/voice-commands/global-words";
import { namesInRequest, wantsNewCase } from "@/core/nlu/add-case";
import { partiesFrom } from "@/core/nlu/parties";
import { cnrFromSpeech } from "@/core/cnr/cnr";
import type { Lang } from "@/core/domain/types";
import { ownerOfUser, userOf } from "@/services/accounts";
import { lawyerNews } from "@/services/lawyer-news";
import { AppError } from "@/platform/errors";
import { route } from "@/platform/http";
import { log } from "@/platform/logger";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const short = z.string().max(300);
const Target = z.object({ id: z.string().max(80), name: short, aliases: z.array(short).max(6).optional(), tags: z.array(z.string().max(20)).max(4).optional() });
const Ids = z.array(z.string().max(80)).max(200);
const Action = z.object({
  id: z.string().regex(/^[a-z_]{2,40}$/),
  kind: z.enum(["go", "open", "read", "set", "add", "send"]),
  changes: z.boolean(),
  label: short,
  say: short.optional(),
  phrases: z.array(short).max(20).optional(),
  targets: z.array(Target).max(200).optional(),
  defaultTarget: z.string().max(80).optional(),
  needs: z.array(z.enum(["target", "date", "stage", "text", "update"])).max(5).optional(),
  multi: z.boolean().optional(),
  dateDefault: z.literal("today").optional(),
  answer: z.string().max(800).optional(),
  short: z.boolean().optional(),
});
const Pending = z.object({
  id: z.string().max(40),
  target: z.string().max(80).optional(),
  targets: Ids.optional(),
  date: z.string().max(10).optional(),
  stage: z.enum(STAGE_CODES).optional(),
  text: z.string().max(1000).optional(),
});

const AUDIO_MAX = 3 * 1024 * 1024;
/** The case page's own answer to a lawyer's update (even "none is waiting") comes before the news. */
const ANSWERS_UPDATES = new Set(["accept_update", "decline_update"]);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function json<T>(raw: FormDataEntryValue | null, schema: z.ZodType<T>): T | undefined {
  if (typeof raw !== "string" || !raw) return undefined;
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export const POST = route("command", async (req) => {
  enforce(`command-ip:${clientIp(req)}`, LIMITS.turnPerIp);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new AppError("INVALID_INPUT", "Expected multipart form data.");
  }
  const langRaw = form.get("lang");
  const lang = z.enum(LANG_CODES).catch("en").parse(langRaw);
  const actions: PageAction[] | undefined = json(form.get("actions"), z.array(Action).max(60));
  if (!actions?.length) throw new AppError("INVALID_INPUT", "This page sent no actions.");
  const pending: Chosen | undefined = json(form.get("pending"), Pending);
  // A command still missing something, and who the last one was about ("them").
  const asking: Chosen | undefined = pending ? undefined : json(form.get("asking"), Pending);
  const context: string[] | undefined = json(form.get("context"), Ids);

  let heard = typeof form.get("text") === "string" ? String(form.get("text")).slice(0, 1200).trim() : "";
  const audio = form.get("audio");
  if (!heard && audio instanceof Blob && audio.size > 0) {
    if (audio.size > AUDIO_MAX) throw new AppError("PAYLOAD_TOO_LARGE");
    if (audio.type && !audio.type.startsWith("audio/") && audio.type !== "video/webm") throw new AppError("UNSUPPORTED_MEDIA");
    // Names on screen help the recogniser hear them.
    const keywords = actions.flatMap((a) => a.targets?.map((t) => t.name) ?? []).slice(0, 40);
    const res = await speech.transcribe({ data: Buffer.from(await audio.arrayBuffer()), mimeType: audio.type || "audio/wav" }, { lang, keywords }).catch((err) => {
      log.warn("command: speech not recognised", { err });
      return null;
    });
    heard = res?.value.text.trim() ?? "";
  }
  if (!heard) {
    const reply: CommandReply = { heard: "", lang, say: COMMAND_WORDS[lang].heardNothing, via: "none" };
    return Response.json(reply);
  }

  const replyLang = detectLang(heard, lang) ?? lang;
  const today = todayIst();
  const page = String(form.get("page") ?? "").slice(0, 80);
  const owner = await userOf(req)
    .then((u) => (u ? ownerOfUser(u) : null))
    .catch(() => null);

  /** One request: this page's actions, else the model with them as its only choices. */
  const pageReply = async (text: string): Promise<CommandReply> => {
    const fresh = matchCommand({ text, actions, pending, today, context });
    // Finishing the command that asked, unless this is a whole new command of its own.
    const resumed = asking ? proceed(asking, text, actions, today) : undefined;
    const freshWins = resumed?.type === "ask" && (fresh.type === "confirm" || fresh.type === "do") && fresh.action.id !== asking?.id;
    let decision: Decision = resumed && !freshWins ? resumed : fresh;
    let via: CommandReply["via"] = "rules";
    if (decision.type === "none" && llm.available("understand")) {
      const pick = await llm
        .pickAction({ transcript: text, lang: replyLang, today, actions: actions.map((a) => ({ id: a.id, label: a.label, needs: a.needs, multi: a.multi, targets: a.targets })) })
        .catch((err) => {
          log.warn("command: model pick failed", { err });
          return null;
        });
      // Checked again here: only this page's actions and its own targets.
      const action = pick?.action ? actions.find((a) => a.id === pick.action) : undefined;
      if (action && pick) {
        const valid = (id: string | null | undefined): id is string => Boolean(id && action.targets?.some((t) => t.id === id));
        const several = action.multi ? [...new Set((pick.targets ?? []).filter(valid))] : [];
        decision = fill(action, text, today, {
          target: valid(pick.target) ? pick.target : several[0],
          ...(several.length > 1 ? { targets: several } : {}),
          date: pick.date && ISO.test(pick.date) && pick.date >= today ? pick.date : undefined,
          stage: pick.stage && (STAGE_CODES as readonly string[]).includes(pick.stage) ? (pick.stage as StageCode) : undefined,
          text: pick.text?.trim() ? pick.text.trim().slice(0, 1000) : undefined,
        }, context);
        via = "model";
      }
    }
    // In languages that put the verb last, the words to send are harder to cut
    // out by rule: the model gives them, for the same action and only the words.
    if (decision.type === "confirm" && decision.action.needs?.includes("text") && !given(asking, "text") && !["en", "hi"].includes(replyLang) && llm.available("understand")) {
      const action = decision.action;
      const pick = await llm.pickAction({ transcript: text, lang: replyLang, today, actions: [{ id: action.id, label: action.label, needs: action.needs, multi: action.multi, targets: action.targets }] }).catch(() => null);
      if (pick?.action === action.id && pick.text?.trim()) decision = { ...decision, chosen: { ...decision.chosen, text: pick.text.trim().slice(0, 1000) } };
    }
    return replyFor(decision, { heard: text, lang: replyLang, actions, via: decision.type === "none" ? "none" : via });
  };

  // The lawyer's and operator's pages keep to their own actions: the person's
  // chat and the person's lawyer news are not theirs.
  const personPage = !/^\/(?:lawyer|console)(?:\/|$)/.test(page);
  // A yes or no for a waiting change is about that change only.
  const parts = pending || asking || startsDictation(heard) ? [heard] : keepMessagesWhole(splitRequests(heard), actions, today);
  const replies: CommandReply[] = [];
  for (const part of parts) {
    // This page's own change ("accept my lawyer's update" on the case page) comes before the news about it.
    const own = matchCommand({ text: part, actions, today });
    const pageOwnsIt = (own.type === "confirm" || own.type === "ask" || own.type === "do") && (own.action.changes || ANSWERS_UPDATES.has(own.action.id));
    const global = pending || asking || !personPage || pageOwnsIt ? null : await globalReply(part, { lang: replyLang, owner, page });
    const r = global ?? (await pageReply(part));
    // Not something this page does, but a real request: the chat can take it.
    const handOver = personPage && r.via === "none" && !pending && page !== "/" && part.split(/\s+/).length >= 3;
    replies.push(handOver ? toChat(part, replyLang) : r);
    if (r.confirm) break;
  }
  const reply = combine(heard, replyLang, replies);
  if (reply.say && speech.serverTtsAvailable()) {
    reply.url = (await speech.synthesize(reply.say, reply.lang).catch(() => null))?.url ?? null;
  }
  log.info("command", { page, via: reply.via, action: reply.do?.id, confirm: Boolean(reply.confirm), parts: parts.length });
  return Response.json(reply);
});

/**
 * "Ask them to submit the deed and show it to the court": split at "and show",
 * but the second half is the message, not a command. A part this page can't
 * do, after one that takes words, goes back onto it.
 */
function keepMessagesWhole(parts: string[], actions: PageAction[], today: string): string[] {
  const out: string[] = [];
  for (const part of parts) {
    const prev = out.at(-1);
    const takesWords = prev !== undefined && (() => {
      const d = matchCommand({ text: prev, actions, today });
      return d.type !== "none" && d.type !== "cancel" && d.type !== "language" && (d.action.needs ?? []).includes("text");
    })();
    if (takesWords && matchCommand({ text: part, actions, today }).type === "none") out[out.length - 1] = `${prev} and ${part}`;
    else out.push(part);
  }
  return out;
}

/** The command was waiting for exactly this: what they say now is it, word for word. */
function given(asking: Chosen | undefined, what: "text"): boolean {
  return Boolean(asking && what === "text" && !asking.text);
}

/** A request the chat does: said there, as if typed. */
function toChat(text: string, lang: Lang): CommandReply {
  return { heard: text, lang, say: GLOBAL_WORDS[lang].toChat, do: { id: "ask_chat", text: text.slice(0, 300) }, via: "rules" };
}

/** Requests that are not about one page: what their lawyer sent, a case to add with its names. */
async function globalReply(text: string, ctx: { lang: Lang; owner: string | null; page: string }): Promise<CommandReply | null> {
  const base = { heard: text, lang: ctx.lang, via: "rules" as const };
  if (asksLawyerNews(text)) return { ...base, say: await lawyerNews(ctx.owner, ctx.lang) };
  // "Add a case of Murugan vs Selvi": the chat adds it with the names (the
  // Add case page would start empty). Without names, the page's own action.
  if (wantsNewCase(text) && (namesInRequest(text, partiesFrom) || cnrFromSpeech(text).cnr) && ctx.page !== "/") return toChat(text, ctx.lang);
  return null;
}

/** Several requests said at once: everything to say, and the one thing to do. */
function combine(heard: string, lang: Lang, replies: CommandReply[]): CommandReply {
  if (replies.length === 1) return { ...replies[0], heard };
  const understood = replies.filter((r) => r.via !== "none");
  const shown = understood.length ? understood : replies;
  // A change waiting for a yes is the question now; else the chat, if one went there; else the first.
  const waiting = shown.find((r) => r.confirm);
  const chat = shown.find((r) => r.do?.id === "ask_chat");
  const main = waiting ?? chat ?? shown.find((r) => r.do) ?? shown[0];
  const say = shown
    .filter((r) => r !== main || !r.do || r.do.id !== "ask_chat")
    .map((r) => r.say)
    .concat(main.do?.id === "ask_chat" ? [main.say] : [])
    .filter(Boolean)
    .join(" ");
  return { ...main, heard, lang, say, via: shown.some((r) => r.via === "model") ? "model" : main.via, chips: main.chips };
}
