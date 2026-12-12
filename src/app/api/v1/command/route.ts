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
import { fill, matchCommand, type Decision } from "@/core/voice-commands/match";
import { replyFor } from "@/core/voice-commands/reply";
import type { Chosen, CommandReply, PageAction } from "@/core/voice-commands/types";
import { COMMAND_WORDS } from "@/core/voice-commands/words";
import { AppError } from "@/platform/errors";
import { route } from "@/platform/http";
import { log } from "@/platform/logger";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const short = z.string().max(300);
const Target = z.object({ id: z.string().max(80), name: short, aliases: z.array(short).max(6).optional() });
const Action = z.object({
  id: z.string().regex(/^[a-z_]{2,40}$/),
  kind: z.enum(["go", "open", "read", "set", "add", "send"]),
  changes: z.boolean(),
  label: short,
  say: short.optional(),
  phrases: z.array(short).max(20).optional(),
  targets: z.array(Target).max(200).optional(),
  defaultTarget: z.string().max(80).optional(),
  needs: z.array(z.enum(["target", "date", "stage", "text"])).max(4).optional(),
  answer: z.string().max(800).optional(),
  short: z.boolean().optional(),
});
const Pending = z.object({ id: z.string().max(40), target: z.string().max(80).optional(), date: z.string().max(10).optional(), stage: z.enum(STAGE_CODES).optional(), text: short.optional() });

const AUDIO_MAX = 3 * 1024 * 1024;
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

  let heard = typeof form.get("text") === "string" ? String(form.get("text")).slice(0, 500).trim() : "";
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
  let decision: Decision = matchCommand({ text: heard, actions, pending, today });
  let via: CommandReply["via"] = "rules";

  if (decision.type === "none" && llm.available("understand")) {
    const pick = await llm
      .pickAction({ transcript: heard, lang: replyLang, today, actions: actions.map((a) => ({ id: a.id, label: a.label, needs: a.needs, targets: a.targets })) })
      .catch((err) => {
        log.warn("command: model pick failed", { err });
        return null;
      });
    // Checked again here: only this page's actions and its own targets.
    const action = pick?.action ? actions.find((a) => a.id === pick.action) : undefined;
    if (action && pick) {
      decision = fill(action, heard, today, {
        target: pick.target && action.targets?.some((t) => t.id === pick.target) ? pick.target : undefined,
        date: pick.date && ISO.test(pick.date) && pick.date >= today ? pick.date : undefined,
        stage: pick.stage && (STAGE_CODES as readonly string[]).includes(pick.stage) ? (pick.stage as StageCode) : undefined,
        text: pick.text?.trim() ? pick.text.trim().slice(0, 300) : undefined,
      });
      via = "model";
    }
  }

  const reply = replyFor(decision, { heard, lang: replyLang, actions, via: decision.type === "none" ? "none" : via });
  if (reply.say && speech.serverTtsAvailable()) {
    reply.url = (await speech.synthesize(reply.say, reply.lang).catch(() => null))?.url ?? null;
  }
  log.info("command", { page: String(form.get("page") ?? "").slice(0, 80), via: reply.via, action: reply.do?.id, confirm: Boolean(reply.confirm) });
  return Response.json(reply);
});
