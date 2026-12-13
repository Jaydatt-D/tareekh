// Scores real recordings against a running Tareekh (local or live).
//
//   node eval/audio.mjs recordings/manifest.json https://tareekh-eight.vercel.app
//
// manifest.json: [{ "file": "01.wav", "lang": "hi", "open": "Ram Prasad vs Shyam Lal, Patna", "want": "hearing_day" }, …]
//   file  16 kHz mono WAV, beside the manifest (ffmpeg -i in.m4a -ar 16000 -ac 1 out.wav)
//   open  optional: the case to open first, as typed text
//   want  the reply kind expected: confirm, answer, follow_up, order_explained, hearing_day,
//         advice, ask_phone, legal_help, meaning… ("follow_up" covers date, last time, next step, how long)
//   cnr   optional, with want "confirm": the case that must be found
//
// Only use recordings people agreed to; they are sent to the speech service.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const [manifestPath, base = "http://localhost:3000"] = process.argv.slice(2);
if (!manifestPath) {
  console.error("usage: node eval/audio.mjs manifest.json [url]");
  process.exit(2);
}
const items = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Each conversation is its own account (the app needs one), made on its first turn.
const signedIn = new Map();
async function cookieFor(conversation) {
  if (signedIn.has(conversation)) return signedIn.get(conversation);
  const id = `eval-${createHash("sha256").update(conversation).digest("hex").slice(0, 20)}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${base}/api/v1/account`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, name: "Audio eval", create: true }) });
    if (res.status === 429 && attempt < 5) {
      await wait(10_000);
      continue;
    }
    const token = /tareekh_user=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
    if (!res.ok || !token) throw new Error(`sign-in HTTP ${res.status}`);
    signedIn.set(conversation, `tareekh_user=${token}`);
    return `tareekh_user=${token}`;
  }
}

async function turn({ sessionId, ...fields }) {
  const cookie = await cookieFor(sessionId);
  for (let attempt = 0; ; attempt++) {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v !== undefined) form.set(k, v, ...(v instanceof Blob ? ["speech.wav"] : []));
    const res = await fetch(`${base}/api/v1/turn`, { method: "POST", body: form, headers: { cookie }, signal: AbortSignal.timeout(60_000) });
    if (res.status === 429 && attempt < 5) {
      await wait(10_000);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
}

const rows = [];
for (const it of items) {
  const sessionId = `audio-${crypto.randomUUID()}`;
  const row = { file: it.file, want: it.want };
  try {
    if (it.open) {
      await turn({ sessionId, lang: it.lang, text: it.open, source: "typed" });
      await turn({ sessionId, action: "yes" });
    }
    const audio = new Blob([fs.readFileSync(path.join(path.dirname(manifestPath), it.file))], { type: "audio/wav" });
    const t0 = Date.now();
    const r = await turn({ sessionId, lang: it.open ? it.lang : undefined, audio });
    Object.assign(row, { ms: Date.now() - t0, got: r.kind, heard: r.transcript, stt: r.meta.providers.stt, sttMs: r.meta.timings.stt, ttsMs: r.meta.timings.tts, tts: r.speech.provider ?? "browser" });
    row.ok = r.kind === it.want && (!it.cnr || r.confirm?.cnr === it.cnr);
  } catch (err) {
    Object.assign(row, { ok: false, got: String(err.message ?? err) });
  }
  rows.push(row);
  console.log(`${row.ok ? "ok  " : "MISS"} ${it.file} want=${it.want} got=${row.got} ${row.ms ?? "-"} ms (listen ${row.sttMs ?? "-"} ${row.stt ?? ""}, speak ${row.ttsMs ?? "-"} ${row.tts ?? ""}) "${row.heard ?? ""}"`);
}
const ms = rows.map((r) => r.ms).filter(Boolean).sort((a, b) => a - b);
const at = (q) => ms[Math.min(ms.length - 1, Math.floor(q * ms.length))];
console.log(`\n${rows.filter((r) => r.ok).length}/${rows.length} right; reply time median ${at(0.5)} ms, slowest ${ms.at(-1)} ms`);
