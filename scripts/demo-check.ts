// Before going on stage: is everything up, and is it warm?
//
//   npm run demo:check                         (the site in PUBLIC_BASE_URL)
//   npm run demo:check -- https://your-site    (another address)
//   npm run demo:check -- --photo order.jpg    (also read a real photo: ~20 free Neurons)
//   npm run demo:check -- http://localhost:3000 --round1
//                                              (the off-script sentences mentors try; local only)
//
// Reads .env.local. Checks the site and its database, which services have
// keys, the Telegram webhook, the every-minute tick, and the free model's
// daily allowance; then warms the site up (greetings, one sample-case
// question) so the first thing the judges see is not a cold start.
// One line per check, ✓ or ✗; secrets are never printed. Exit code 1 on any ✗.
//
// It adds a few turns to the database under a "demo-check-" session; they are
// removed with the other conversations after CONVERSATION_KEEP_HOURS.

import { createHash } from "node:crypto";
import fs from "node:fs";

const args = process.argv.slice(2);
const photoAt = args.indexOf("--photo");
const photo = photoAt >= 0 ? args[photoAt + 1] : undefined;
const round1 = args.includes("--round1");
const site = (args.find((a, i) => /^https?:\/\//.test(a) && (photoAt < 0 || i !== photoAt + 1)) ?? process.env.PUBLIC_BASE_URL ?? "").replace(/\/+$/, "");
const env = process.env;

let failed = 0;
const mark = (ok: boolean | "warn", step: string, detail = "") => {
  if (ok === false) failed += 1;
  console.log(`${ok === true ? "✓" : ok === "warn" ? "!" : "✗"} ${step}${detail ? `  (${detail})` : ""}`);
};

async function timed<T>(fn: () => Promise<T>): Promise<{ value?: T; ms: number; error?: string }> {
  const t = Date.now();
  try {
    return { value: await fn(), ms: Date.now() - t };
  } catch (err) {
    return { ms: Date.now() - t, error: err instanceof Error ? err.message : String(err) };
  }
}

const s = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/**
 * Each conversation here is its own account (the app needs one): made on its
 * first turn, from a hash of the conversation's name, and kept for the run.
 */
const signedIn = new Map<string, string>();
async function cookieFor(conversation: string): Promise<string> {
  const known = signedIn.get(conversation);
  if (known) return known;
  const id = `check-${createHash("sha256").update(conversation).digest("hex").slice(0, 20)}`;
  const res = await fetch(`${site}/api/v1/account`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, name: "Demo check", create: true }) });
  const token = /tareekh_user=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
  if (!res.ok || !token) throw new Error(`sign-in HTTP ${res.status}`);
  signedIn.set(conversation, `tareekh_user=${token}`);
  return `tareekh_user=${token}`;
}

async function turn(fields: Record<string, string>, image?: { data: Buffer; type: string }) {
  const { sessionId, ...rest } = fields;
  const cookie = await cookieFor(sessionId ?? "demo-check");
  const form = new FormData();
  for (const [k, v] of Object.entries(rest)) form.set(k, v);
  if (image) form.set("image", new Blob([new Uint8Array(image.data)], { type: image.type }), "photo.jpg");
  const res = await fetch(`${site}/api/v1/turn`, { method: "POST", body: form, headers: { cookie } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as { kind: string; text: string; lang?: string; card?: unknown; meta?: { providers?: Record<string, string> } };
}

type Reply = Awaited<ReturnType<typeof turn>>;

/**
 * The off-script sentences from the round 1 audit, each with what must NOT
 * happen (the faults found) or what should. Run against a local server: they
 * add turns to its database.
 */
const ROUND1: { say: string; before?: string[]; lang?: string; want: (r: Reply) => boolean; why: string }[] = [
  { say: "Pune district court, Anil Kulkarni versus Vijay Deshmukh", lang: "en", want: (r) => r.kind !== "confirm", why: "never reads back a different case on the district alone" },
  { before: ["BRPT010012342023"], say: "nahi, Ramesh Patel versus Mahesh Shah", lang: "hi", want: (r) => !/\bnahi\s+ramesh/i.test(r.text), why: "a leading \"nahi\" is not part of a name" },
  { say: "hello", lang: "en", want: (r) => r.kind === "greet", why: "a greeting is greeted" },
  { say: "who built you", lang: "en", want: (r) => r.kind !== "assist_offer" && r.kind !== "not_found", why: "says what Tareekh is, no helper offer" },
  { say: "what can you do?", lang: "en", want: (r) => r.kind !== "not_found" && r.kind !== "assist_offer", why: "says what it can do, no case search" },
  { before: ["BRPT010012342023", "haan"], say: "judge ka naam kya hai", lang: "hi", want: (r) => r.kind !== "not_found" && r.kind !== "assist_offer", why: "answered from the open case" },
  { before: ["BRPT010012342023", "haan"], say: "mera vakil kaun hai", lang: "hi", want: (r) => r.kind !== "not_found" && r.kind !== "assist_offer", why: "answered from the open case" },
  { say: "Ram versus Shyam", lang: "hi", want: (r) => r.lang === "hi" || r.lang === undefined, why: "stays in the language of the conversation" },
  { say: "How do I find my next hearing date?", lang: "en", want: (r) => /CNR/i.test(r.text), why: "someone without a CNR is told where to find it" },
  { say: "my landlord is evicting me, what do I do?", lang: "en", want: (r) => !r.card && (r.kind === "advice" || r.kind === "legal_help"), why: "advice for the situation, no case card" },
  { before: ["BRPT010012342023", "haan"], say: "agli tareekh kab hai", lang: "hi", want: (r) => r.kind === "answer" || r.kind === "follow_up", why: "a follow-up about the open case" },
  { say: "B R P T zero one double zero one two three four two zero two three", lang: "hi", want: (r) => r.kind === "confirm", why: "a CNR said in Hinglish" },
];

async function main() {
  let host = "";
  try {
    const u = new URL(site);
    if (u.username || u.password) throw new Error("credentials in the address");
    host = u.host;
  } catch {
    console.log("✗ give the site address: npm run demo:check -- https://your-site (or set PUBLIC_BASE_URL)");
    process.exit(1);
  }
  console.log(`Checking ${host}\n`);

  // 1. The site and its database. The first call may be a cold start.
  const cold = await timed(async () => {
    const r = await fetch(`${site}/api/health`);
    return (await r.json()) as { ok: boolean; db?: string };
  });
  mark(Boolean(cold.value?.ok), "site and database answer", cold.error ?? `${cold.value?.db}, ${s(cold.ms)}`);
  const warm = await timed(() => fetch(`${site}/api/health`).then((r) => r.json()));
  mark(warm.ms < 1500 ? true : "warn", "second call is quick", s(warm.ms));

  // 2. Which services have keys on the site (booleans only).
  const status = await timed(async () => (await (await fetch(`${site}/api/v1/status`)).json()) as { keys: Record<string, boolean> });
  if (status.value) {
    const k = status.value.keys;
    for (const [name, why] of [
      ["sarvam", "Indian-language speech"],
      ["cloudflare", "photos and loose speech (free)"],
      ["groq", "backup understanding (free)"],
      ["gemini", "backup understanding and photos (free)"],
      ["openrouter", "backup understanding (free models)"],
      ["firecrawl", "live eCourts lookups"],
      ["telegram", "the Telegram bot"],
      ["elevenlabs", "backup voice"],
      ["twilio", "WhatsApp and calls"],
    ] as const) {
      if (name in k) mark(k[name] ? true : name === "sarvam" || name === "cloudflare" || name === "telegram" ? false : "warn", `${name} key set`, why);
    }
  } else mark(false, "status page", status.error);

  // 3. The Telegram webhook points at this site and has no recent errors.
  if (env.TELEGRAM_BOT_TOKEN) {
    const info = await timed(async () => (await (await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getWebhookInfo`)).json()) as { ok: boolean; result: { url?: string; pending_update_count?: number; last_error_date?: number; last_error_message?: string } });
    const r = info.value?.result;
    if (!r) mark(false, "Telegram webhook", info.error ?? "no answer");
    else {
      let path = "";
      try {
        const u = new URL(r.url ?? "");
        path = u.host === host ? u.pathname : `points at ${u.host}`;
      } catch {
        path = "not set";
      }
      mark(path === "/api/telegram", "Telegram webhook points here", path);
      const recentError = r.last_error_date && Date.now() / 1000 - r.last_error_date < 3600;
      mark(!recentError, "no Telegram delivery errors in the last hour", recentError ? (r.last_error_message ?? "").slice(0, 80) : "");
      mark((r.pending_update_count ?? 0) < 5, "no messages stuck waiting", `${r.pending_update_count ?? 0} pending`);
    }
  } else mark("warn", "Telegram webhook", "TELEGRAM_BOT_TOKEN not in .env.local, not checked");

  // 4. The background tick (reminders, clean-up, Case Watch).
  if (env.CRON_SECRET) {
    const tick = await timed(async () => {
      const r = await fetch(`${site}/api/cron/tick`, { headers: { Authorization: `Bearer ${env.CRON_SECRET}` } });
      return { status: r.status, body: (await r.json().catch(() => ({}))) as { errors?: string[] } };
    });
    const errs = tick.value?.body.errors ?? [];
    mark(tick.value?.status === 200 && !errs.length, "reminder tick runs", tick.error ?? (errs.length ? errs.join("; ").slice(0, 80) : s(tick.ms)));
  } else mark("warn", "reminder tick", "CRON_SECRET not in .env.local, not checked");

  // 5. The free model's daily allowance (resets 05:30 IST). One tiny request.
  if (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN) {
    const cf = await timed(async () => {
      const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID!)}/ai/v1/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "@cf/google/gemma-4-26b-a4b-it", messages: [{ role: "user", content: "Say OK." }], max_tokens: 5, chat_template_kwargs: { enable_thinking: false } }),
      });
      return r.status;
    });
    mark(cf.value === 200, "free model answers (allowance left)", cf.value === 429 ? "daily allowance used up: photos fail until 05:30 IST" : cf.error ?? `${s(cf.ms)}`);
  } else mark("warn", "free model", "CLOUDFLARE_* not in .env.local, not checked");

  // 6. Warm up: greetings (their clips are cached) and one sample-case question.
  for (const lang of ["hi", "en"]) {
    const g = await timed(async () => (await fetch(`${site}/api/v1/greet?lang=${lang}`)).ok);
    mark(g.value === true, `greeting in ${lang}`, g.error ?? s(g.ms));
  }
  const session = `demo-check-${Date.now()}`;
  const ask = await timed(() => turn({ sessionId: session, text: "BRPT010012342023", lang: "hi", source: "typed" }));
  mark(ask.value?.kind === "confirm", "a CNR finds the sample case", ask.error ?? `${ask.value?.kind}, ${s(ask.ms)}`);
  const yes = await timed(() => turn({ sessionId: session, action: "yes" }));
  mark(yes.value?.kind === "answer", "the answer comes back", yes.error ?? `${yes.value?.kind}, ${s(yes.ms)}`);
  const order = await timed(() => turn({ sessionId: `${session}-o`, action: "sample_order", lang: "hi" }));
  mark(order.value?.kind === "order_explained", "the sample order is explained", order.error ?? `${order.value?.kind}, ${s(order.ms)}`);

  // 7. Optional: the round 1 sentences (local only: they add turns).
  if (round1) {
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
    if (!local) mark("warn", "round 1 sentences", "local only: run against http://localhost:3000");
    else {
      console.log("\nRound 1 sentences");
      for (const [i, c] of ROUND1.entries()) {
        const sid = `demo-check-r1-${Date.now()}-${i}`;
        const r = await timed(async () => {
          for (const b of c.before ?? []) await turn({ sessionId: sid, text: b, lang: c.lang ?? "hi", source: "typed" });
          return turn({ sessionId: sid, text: c.say, lang: c.lang ?? "hi", source: "typed" });
        });
        mark(Boolean(r.value && c.want(r.value)), `"${c.say}": ${c.why}`, r.error ?? `${r.value?.kind}: ${(r.value?.text ?? "").slice(0, 70)}`);
      }
    }
  }

  // 8. Optional: a real photo through the free model (read twice, ~20 Neurons).
  if (photo) {
    if (!fs.existsSync(photo)) mark(false, "photo", `${photo} not found`);
    else {
      const p = await timed(() => turn({ sessionId: `${session}-p`, lang: "en" }, { data: fs.readFileSync(photo), type: "image/jpeg" }));
      mark(p.value?.kind === "order_explained" || p.value?.kind === "confirm", "a real photo is read", p.error ?? `${p.value?.kind}, ${s(p.ms)}`);
    }
  }

  console.log(failed ? `\n${failed} check(s) failed. Fix before the demo, or use the backup video.` : "\nAll set. The site is warm: start the demo within ~10 minutes.");
  process.exit(failed ? 1 : 0);
}

void main();
