# Demo video script (3 minutes)

Record in Chrome at 1366×768, sound on. Use Wispr Flow on screen for 5 seconds in the intro to show "built by voice". Speak the user's lines; Tareekh's lines are spoken by the app.

| Time | On screen | Say / do |
|---|---|---|
| 0:00–0:20 | The court-paper quote from slide 2 of the deck, then the home screen | "Five crore cases are pending in India. The date that decides each one is written in English shorthand most litigants can't read. Tareekh lets them just ask, in their own language." |
| 0:20–0:55 | Home → tap the mic | Say: **"Mera Patna civil court mein zameen ka case hai, umm, Ram Prasad versus Shyam Lal."** Tareekh reads it back: "आपने कहा: राम प्रसाद बनाम श्याम लाल, पटना सिविल कोर्ट। सही है?" Say **"haan"** (the mic re-opens by itself). |
| 0:55–1:25 | Answer + case file | Let the answer play. Point at the calendar leaf (two days away), "last time / next time", the journey (step 3 of 8), and the "Sample data" stamp. "Every sentence is built from the court record; a fact guard rejects any invented date." |
| 1:25–1:45 | Follow-ups | Say **"order ka matlab kya hai?"** (the last order in plain words), then **"kya lekar jaana hai?"** (courtroom, rough slot, what to bring). |
| 1:45–2:00 | Advice | Say **"mujhe kya karna chahiye?"** → practical advice for the case's stage, plus a free lawyer on 15100 to check it. Then **"kya main case jeet jaunga?"** → it won't predict. "Real advice, never a guess." |
| 2:00–2:20 | Other languages | Pick தமிழ் or తెలుగు, tap its sample, confirm. Show the answer. "Ten languages, each with all 26 court stages written by hand." |
| 2:20–2:40 | Reminders + console | Say **"yaad dilao, mere bete ko bhi"** and a phone number (the family reminder names the case). Open /console/outbox: the reminder is queued for two days before the hearing. Show /console/conversations with per-step timings. |
| 2:40–3:00 | /how-it-works | "Every service — Wispr Flow, Sarvam, Bhashini, ElevenLabs, Claude, eCourts, Twilio — has a fallback and a free floor. With no keys at all, it still works end to end. One command: docker compose up." |

Tip: if the room is noisy, tap the sample sentences instead of speaking; the flow is identical.

## Demo day (round 1, 13 Dec)

Mentors use it themselves, off script, in a noisy hall. The aim: nothing is cold, nothing waits on one service, and the fallbacks can be shown on purpose.

**Keys to add in Vercel (production) before judging.** Each is free; each takes several keys (`_2` … `_20`), tried one after another.

| Variable | What it adds | Where to get it |
|---|---|---|
| `GROQ_API_KEY` | A fast backup model behind Cloudflare | https://console.groq.com/keys |
| `GEMINI_API_KEY` | A second backup model, also reads photos | https://aistudio.google.com/apikey |
| `OPENROUTER_API_KEY` | Already set: free models only, now used | https://openrouter.ai/keys |
| `FIRECRAWL_API_KEY` | Live eCourts lookups by CNR (not set in production today) | https://www.firecrawl.dev/app/api-keys |

After adding keys, redeploy (`vercel deploy --prod`) and open the console's System page: each new rung should say Standby or Serving, not "Key not set".

**Region: stays in Tokyo (hnd1).** The database is Supabase in Tokyo (ap-northeast-1). Moving the app to Mumbai would put a Mumbai–Tokyo round trip (about 120 ms) on every database query, several per turn, which is slower than the one Bengaluru–Tokyo hop we have now. Move both together after the event, not one.

**The morning of judging**

1. `npm run demo:check -- https://tareekh-eight.vercel.app`: every line ✓ (keys, database, Telegram, tick, free model allowance).
2. Locally, `npm run demo:check -- http://localhost:3000 --round1`: the off-script sentences from the audit (wrong-case match, "hello", "what can you do", judge and lawyer questions, no CNR, eviction). Fix or avoid any ✗.
3. 10 minutes before the slot: `npm run demo:warm -- https://tareekh-eight.vercel.app`. Run it again if the site sat idle for 15 minutes.
4. Print `docs/img/tareekh-qr.png` (or show it on a second screen): it opens the site on a mentor's phone.

**In the hall**

- Use a headset with a mic, and hold-to-talk. Hands-free only in a quiet corner.
- Keep a phone hotspot ready. The venue Wi-Fi is the most likely thing to fail.
- Keep the backup video on the laptop (not on the live site).

**Showing a fallback on purpose (build depth)**

1. Console → System → "Show a fallback": switch off Workers AI (every server picks it up within 5 seconds).
2. Ask anything loose ("mera zameen ka case hai Patna mein"). The answer still comes, and a small line under it says "Answered by a backup: Groq".
3. Switch it back on. The live ladder on the same page shows which rung served.

## Live court data on judging day

Three real public cases from different states, for a live lookup in front of mentors (from ecourtsindia.com's public case pages; not yet looked up from the app, to save credits):

| CNR | Court | State |
|---|---|---|
| `MHPU020050242021` | Pune district court | Maharashtra |
| `TSKA000000032014` | Karimnagar (original suit) | Telangana |
| `UPHR010001062022` | Hardoi (civil appeal) | Uttar Pradesh |

The morning of judging (each check uses one paid lookup):

1. Open `/console/system`. Under **Configuration**, `ECOURTSINDIA_API_KEY` or `FIRECRAWL_API_KEY` must say **Set** (production had neither on 12 Dec).
2. In **Live court check**, look up each CNR above. It should say **Answered by ecourtsindia** (or **firecrawl**), with the time taken and the hearings and orders found. Drop any CNR that comes back "not found".
3. Each case is now saved: for the next 6 hours, saying its CNR in the app answers at once from the saved copy, and **Recent court lookups** shows which rung answered each time.
4. To show the ladder: with eCourtsIndia set, a CNR it doesn't have falls through to Firecrawl; **Tried** shows `ecourtsindia → firecrawl`.
5. To show search by name (eCourtsIndia only): say a case's two party names, e.g. **"<petitioner> versus <respondent>, <district>"**, using names from step 2. Tareekh reads back the best matches; say "pehla" (or tap one) and confirm.

