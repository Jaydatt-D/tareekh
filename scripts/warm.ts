// Warm the site before judging: GET the pages and APIs a mentor will open, so
// none of them is a cold start. GET only, nothing is submitted; the greetings'
// voice clips are made once and kept.
//
//   npm run demo:warm                          (the site in PUBLIC_BASE_URL)
//   npm run demo:warm -- https://your-site     (another address)
//   npm run demo:warm -- https://your-site --rounds 3
//
// Run it 10 minutes before judging, and again if the site sat idle for long.
// Not /lawyer: opening it the first time lays down the lawyer's cases.

const args = process.argv.slice(2);
const site = (args.find((a) => /^https?:\/\//.test(a)) ?? process.env.PUBLIC_BASE_URL ?? "").replace(/\/+$/, "");
const roundsAt = args.indexOf("--rounds");
const rounds = Math.max(1, Math.min(5, Number(roundsAt >= 0 ? args[roundsAt + 1] : 2) || 2));

const LANGS = ["hi", "en", "bn", "ta", "mr", "te", "gu", "kn", "ml", "pa"];
const PATHS = [
  "/api/health",
  "/",
  "/?lang=en",
  "/case/BRPT010012342023?lang=hi",
  "/case/KABN010038772023?lang=kn",
  "/cases",
  "/cases/add",
  "/help",
  "/how-it-works",
  "/lawyer-join",
  "/api/v1/status",
  ...LANGS.map((l) => `/api/v1/greet?lang=${l}`),
  "/api/v1/offline-pack?lang=hi",
  "/api/v1/offline-pack?lang=en",
];

async function hit(path: string): Promise<{ path: string; status: number; ms: number }> {
  const t = Date.now();
  try {
    const res = await fetch(`${site}${path}`, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
    await res.arrayBuffer();
    return { path, status: res.status, ms: Date.now() - t };
  } catch {
    return { path, status: 0, ms: Date.now() - t };
  }
}

async function main() {
  try {
    const u = new URL(site);
    if (u.username || u.password) throw new Error("credentials in the address");
  } catch {
    console.log("Give the site address: npm run demo:warm -- https://your-site (or set PUBLIC_BASE_URL)");
    process.exitCode = 1;
    return;
  }
  let bad = 0;
  for (let r = 1; r <= rounds; r++) {
    console.log(`\nRound ${r} of ${rounds}: ${site}`);
    // A few at a time: enough to wake several servers, not a flood.
    for (let i = 0; i < PATHS.length; i += 4) {
      const done = await Promise.all(PATHS.slice(i, i + 4).map(hit));
      for (const d of done) {
        const ok = d.status >= 200 && d.status < 400;
        if (!ok && r === rounds) bad += 1;
        console.log(`${ok ? "✓" : "✗"} ${String(d.status || "—").padEnd(3)} ${`${(d.ms / 1000).toFixed(1)} s`.padStart(7)}  ${d.path}`);
      }
    }
  }
  console.log(bad ? `\n${bad} address(es) failed on the last round.` : "\nWarm. Start within ~10 minutes, or run this again.");
  process.exitCode = bad ? 1 : 0;
}

void main();
