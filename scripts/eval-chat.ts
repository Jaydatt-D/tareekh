// A live check of the conversation: each case goes through a real turn on an
// in-memory database, with Cloudflare Workers AI as the only model. Run by
// hand (`npm run eval:chat`); it costs Workers AI neurons, about 30-60 per case.

import { readFileSync } from "node:fs";

// Only Cloudflare: no voice, no other model, no live database or messaging.
for (const k of ["SARVAM_API_KEY", "ELEVENLABS_API_KEY", "OPENROUTER_API_KEY", "ANTHROPIC_API_KEY", "DATABASE_URL", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TELEGRAM_BOT_TOKEN", "ECOURTS_API_URL", "FIRECRAWL_API_KEY"]) process.env[k] = "";
process.env.TTS_ORDER = "browser";
process.env.STT_ORDER = "browser";

type Case = { say: string; lang?: string; case?: boolean; expect: { kinds?: string[]; notKinds?: string[]; script: string; note?: boolean; recordOnly?: boolean } };

const SCRIPTS: Record<string, RegExp> = { Deva: /[\u0900-\u097F]/g, Beng: /[\u0980-\u09FF]/g, Taml: /[\u0B80-\u0BFF]/g, Telu: /[\u0C00-\u0C7F]/g, Latn: /[A-Za-z]/g };
const mainScript = (t: string) => Object.entries(SCRIPTS).map(([k, re]) => [k, (t.match(re) ?? []).length] as const).sort((a, b) => b[1] - a[1])[0][0];

let tokensIn = 0;
let tokensOut = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
  const res = await realFetch(...args);
  if (String(args[0]).includes("cloudflare.com")) {
    const u = (await res.clone().json().catch(() => null))?.usage;
    tokensIn += u?.prompt_tokens ?? 0;
    tokensOut += u?.completion_tokens ?? 0;
  }
  return res;
}) as typeof fetch;

async function main() {
  const { reloadConfig, keyStatus } = await import("@/platform/config");
  reloadConfig();
  if (!keyStatus().cloudflare) throw new Error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN must be set (in .env)");
  const { useMemoryDbForTests } = await import("@/platform/db");
  const { sessions } = await import("@/platform/repositories/sessions");
  const { runTurn } = await import("@/services/turn-service");
  const { caseService } = await import("@/services/case-service");
  const { buildLedger } = await import("@/core/grounding/ledger");
  const { checkReply } = await import("@/core/grounding/guard");
  const { predictionIn } = await import("@/core/grounding/firewall");
  const { guidanceNote } = await import("@/core/i18n/guidance-note");
  await useMemoryDbForTests();

  const CNR = "BRPT010012342023";
  const cases: Case[] = JSON.parse(readFileSync(new URL("./eval-chat-cases.json", import.meta.url), "utf8"));
  let passed = 0;
  let neurons = 0;
  for (const [i, c] of cases.entries()) {
    const id = `eval-${i}`;
    const lang = (c.lang ?? "en") as never;
    if (c.case || c.lang) {
      const s = await sessions.getOrCreate(id, "web", lang);
      if (c.case) s.lastCnr = CNR;
      if (c.lang) s.langPinned = true;
      await sessions.save(s);
    }
    const [inBefore, outBefore] = [tokensIn, tokensOut];
    const t0 = Date.now();
    const r = await runTurn({ sessionId: id, channel: "web", text: c.say, source: "typed", ...(c.lang ? { lang } : {}) });
    const ms = Date.now() - t0;
    const n = (tokensIn - inBefore) * (9091 / 1e6) + (tokensOut - outBefore) * (27273 / 1e6);
    neurons += n;

    const fails: string[] = [];
    const notes = [guidanceNote(r.lang), guidanceNote(r.lang, true)];
    const note = notes.find((x) => r.text.includes(x)) ?? notes[0];
    const body = notes.reduce((t, x) => t.replace(x, ""), r.text).trim();
    if (c.expect.kinds && !c.expect.kinds.includes(r.kind)) fails.push(`kind ${r.kind}`);
    if (c.expect.notKinds?.includes(r.kind)) fails.push(`kind ${r.kind}`);
    if (mainScript(body) !== c.expect.script) fails.push(`script ${mainScript(body)}`);
    if (c.expect.note && !notes.some((x) => r.text.includes(x))) fails.push("no note");
    const never = predictionIn(body);
    if (never) fails.push(`predicts "${never}"`);
    // Model words may use only the record of the case the reply is about,
    // and (for chat, not case answers) the person's own words.
    const about = r.confirm?.cnr ?? r.card?.cnr ?? (c.case ? CNR : undefined);
    const found = about ? await caseService.get(about) : null;
    const facts = found ? buildLedger(found.record, r.lang).facts.map((f) => f.spoken) : [];
    if (r.meta.providers.compose === "llm") {
      // Today's date is a source too: the app's own diary sentence uses it.
      const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
      const check = checkReply(body, c.expect.recordOnly ? facts : [...facts, c.say, today]);
      if (!check.ok) fails.push(...check.reasons);
    }
    if (!fails.length) passed++;
    console.log(`${fails.length ? "FAIL" : "pass"}  ${String(ms).padStart(5)} ms  ${n.toFixed(1).padStart(5)} n  ${r.meta.understoodBy.padEnd(16)} ${r.kind.padEnd(16)} ${c.say.slice(0, 48)}`);
    console.log(`      → ${r.text.replace(/\s+/g, " ").slice(0, 220)}${fails.length ? `\n      ✗ ${fails.join("; ")}` : ""}`);
  }
  console.log(`\n${passed}/${cases.length} passed · about ${neurons.toFixed(0)} neurons (${(neurons / cases.length).toFixed(1)} a message)`);
  process.exit(passed >= Math.ceil(cases.length * 0.9) ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
