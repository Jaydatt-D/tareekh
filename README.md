# Tareekh (तारीख़)

**Your court case, explained in your own language.**

Tareekh is a voice-first companion for Indian litigants. A farmer or daily-wage worker *says* their case in any of ten languages (Hindi and Hinglish, English, Marathi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Punjabi), or sends a photo of a court notice or order. Tareekh finds the case, reads it back for a "yes", then answers aloud: the next hearing date, what the last order means in plain words, what happens next, where the case is on its journey and how long that step usually takes. It reminds them (and, if they want, a son or daughter) two days before every hearing and on the morning of it, with the courtroom and what to bring; tells them when the date changes; and sends anyone who asks for advice to free legal aid.

Built for **India Runs on Voice** (Scaler × Wispr Flow), Civic services track.

**Live:** [tareekh-eight.vercel.app](https://tareekh-eight.vercel.app) · **Pitch deck:** [docs/Tareekh-Pitch-Deck.pdf](docs/Tareekh-Pitch-Deck.pdf) · **Architecture:** [docs/Tareekh-Architecture.pdf](docs/Tareekh-Architecture.pdf) · **Demo script:** [docs/DEMO-SCRIPT.md](docs/DEMO-SCRIPT.md)

```bash
docker compose up --build
# open http://localhost:3000
```

| Ask by voice | Hear and see the answer | Get reminded |
|---|---|---|
| ![Ask: the greeting, examples to try, and the mic](docs/img/home.png) | ![An answer with the case file beside it](docs/img/answer.png) | ![A reminder set by voice](docs/img/reminder.png) |
| **In your language** | **My cases** | **Light and dark** |
| ![A case page in Tamil](docs/img/case-tamil.png) | ![My cases with the hearing calendar](docs/img/my-cases.png) | ![A case page in Hindi, dark](docs/img/dark.png) |
| **For lawyers** | **A mic on every page** | **Operator console** |
| ![The lawyer console](docs/img/lawyer.png) | ![A spoken command, read back before it runs](docs/img/page-mic.png) | ![The operator console](docs/img/console.png) |

No `.env` and no keys are needed. Without keys the whole flow runs on the free floor: the browser's speech recognition and voice, rule-based understanding, and 13 fictional sample cases across 12 states and UTs. Use Chrome or Edge for voice input; in any browser you can tap a sample sentence or type.

The look is a court diary: warm paper, forest green for the one thing to do, marigold for dates, and a serif for names and dates, in light and dark. One language switch (in the sidebar, or the header on a phone) changes the whole app; the sidebar folds to icons (its button, or `Ctrl+\`); and light/dark spreads out from where you tap. More screens: [signing in](docs/img/sign-in.png), [a case on a phone](docs/img/mobile-case.png), [the whole case page](docs/img/case-page-full.png), [the folded sidebar](docs/img/sidebar-folded.png), [conversations in the console](docs/img/console-conversations.png), [reminders going out](docs/img/console-outbox.png), [free legal help](docs/img/help.png) and [how it works](docs/img/how-it-works.png).

---

## What to try

Sign in first with any ID and your name (*ramesh.patna*, *Ramesh*); a new ID makes a new account. Your cases, chats and reminders stay in that account.

1. Tap **“Mera Patna civil court mein zameen ka case hai… Ram Prasad versus Shyam Lal”** (or say it). Tareekh reads it back: *“आपने कहा: राम प्रसाद बनाम श्याम लाल, पटना सिविल कोर्ट। सही है?”*
2. Say **“haan”** or tap *हाँ, सही है*. You get the answer spoken, and the case file: a calendar leaf with the date (two days away), last time / next time, and the case journey (step 3 of 8: written reply).
3. Ask a follow-up by voice or chip: *“pichli baar kya hua?”*, *“aage kya hoga?”*, *“written statement ka matlab kya hai?”*
4. Ask for advice: *“kya main case jeetunga?”* → Tareekh does not answer; it offers free legal aid (15100).
5. Say *“yaad dilao”* → a Telegram reminder is queued for two days before the date and the morning of it (connect Telegram from the case page first). See it in **/console/outbox**.
6. Try the Tamil, Bengali and Marathi samples, or say a CNR: *“B R P T zero one double zero one two three four two zero two three”*.
7. **Update your case.** With a case open, say *“aaj gawahi ho gayi, agli tareekh 20 January mili”*, or just *“update my case”* and Tareekh asks what happened and the new date (a bare “20 January” is enough). Tareekh reads it back and saves it only after “haan”. The progress bar moves on, marked “from your update”; the court record's own step stays marked, and if the two disagree on the next date both are shown. On the case page, **Update my case** has the same as a form that can fill itself in from your words; **Timeline** shows every date, yours marked “you told us”, and lets you tap a stage to read what it means.
8. **Ask a general question:** *“tareekh pe tareekh kyon milti hai?”*, *“agar main tareekh pe nahi ja paya to?”*, *“order ki copy kaise milegi?”*. The answers are written by hand in every language; the case page lists them under **General rules**.
9. **Chats.** Every chat is kept on the phone. **Chats** lists them, **New chat** starts afresh, and each chat keeps to its own case. On a case page, **New question** opens that case's chat.
10. **Speak on any page.** The round mic at the bottom right of My cases, a case page or the lawyer console takes commands: *“open my cases”*, *“read this page”*, or on the lawyer console *“remind Murugan on Friday”*. Anything that changes data is read back and runs only after a yes.
11. **For lawyers.** **Lawyer sign in** (sidebar or menu) opens **/lawyer**: the week's hearings, clients added by a code from their case page, updates the client accepts, reminders and the volunteer queue. An operator adds a lawyer in **/console/lawyers** and gives them a one-time code to set a password at **/lawyer-join**.
12. Open **/how-it-works** for the architecture and the live provider status, and **/console** for the operator view.

## Architecture

**Who uses Tareekh, and what it talks to.** People reach one server through four doors: the web app and the Telegram bot for litigants, a portal for lawyers and a console for the operator. Every outside service is optional: without keys the server falls back to free, built-in versions.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/architecture/context-dark.png">
  <img alt="System context: the litigant, lawyer and operator; the web app, Telegram bot, lawyer portal and operator console; the Tareekh server; and the speech, language model, court record, Telegram, database and scheduler services it uses" src="docs/img/architecture/context-light.png">
</picture>

**Inside the server: six layers.** Screens and API routes are thin; services run each job; the core holds the domain logic with no network or database calls; every outside service sits behind a port.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/architecture/layers-dark.png">
  <img alt="The six layers of the codebase: screens, API routes, services, core logic, ports and adapters, and platform" src="docs/img/architecture/layers-light.png">
</picture>

**Resilience ladders: who answers when.** For each job the registry tries the first rung that has a key and is healthy, and moves right when a rung is missing, fails or is too slow. The dashed rung at the end always works, with no key.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/architecture/ladders-dark.png">
  <img alt="Provider ladders for speech to text, voices, language models, court records and reminders, each ending in a free fallback" src="docs/img/architecture/ladders-light.png">
</picture>

**One conversation turn, step by step.** Rules come first: when they know what was meant, the app answers with no model at all. Only when they don't does a model read the message, and any wording a model writes is checked against the court record before anyone hears it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/architecture/turn-dark.png">
  <img alt="One turn: check who, hold the conversation, hear, understand by rules, a model only when the rules don't know, decide, act, word the reply, then speak, save and send, with a free fallback beside each step" src="docs/img/architecture/turn-light.png">
</picture>

**Reminders and Case Watch.** How reminders are planned, queued and sent on Telegram, and how Case Watch spots a changed date.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/architecture/reminders-dark.png">
  <img alt="Reminders: a person asks, Telegram is linked, the subscription is saved and two messages are planned into the outbox; Case Watch re-checks waiting cases and re-plans on a new date; Supabase pg_cron calls the tick every minute, and the dispatcher sends due rows on Telegram" src="docs/img/architecture/reminders-light.png">
</picture>

More in the [architecture PDF](docs/Tareekh-Architecture.pdf). The original text sketch:

```
 Web app (mic, camera)      Telegram (voice notes, photos)
                  \                  /
                   └── Turn Service ─┘
   speech-to-text ladder → understand (rules ∥ model ladder → meaning match) → dialogue policy
   → Case Resolver → case data ladder → Fact Ledger → compose
   → Fact Guard + Advice Firewall → text-to-speech ladder → turn log
                               │
      Case Watch (on a button) → Outbox → Telegram / simulated

 Any page's mic → /api/v1/command → rules ∥ model, choosing only from that page's
   actions → the page runs it (changes wait for a spoken or tapped "yes")
```

Full design, moat and trade-offs: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** (also as a PDF with diagrams in `docs/`).

### What makes it hard to copy

| | |
|---|---|
| **Case Resolver** | Decodes spoken CNRs across languages ("B for Bombay, double zero, ek do teen"), reads the court from the CNR prefix, and matches party names across nine scripts. Asks only about the detail that differs when two cases are close. |
| **Legal Lexicon + Case Journeys** | Maps court shorthand ("P.E.", "For W.S.", "S/R awaited", "313 Cr.P.C.") to 26 stages explained in ten languages, and places every case on its journey (civil, criminal, cheque bounce, family, motor accident). |
| **Order Reader** | Turns an order into plain words (time granted, costs and who pays, stay, bail, warrants, decrees, dismissal), from the record or a photo of the order sheet. |
| **Grounded Speech** | Every spoken sentence is built from a typed fact ledger. The Fact Guard rejects any date or number not in the record; the Advice Firewall blocks predictions and recommendations. Answers carry provenance. |
| **Case Watch + Hearing Day** | Snapshots tracked cases, turns changes into events, and tells subscribers. On the day: courtroom, a rough slot in the list, what to bring. |
| **Step durations** | "How long this step usually takes", from finished case histories per court, said only when enough cases back it, never as a promise. |
| **Resilience Ladder** | Every outside service has alternatives, circuit breakers and a free floor, so nothing goes silent when a vendor fails or gets expensive. Understanding runs on free models first (Gemma 4 on Cloudflare, then Groq, Gemini and OpenRouter's free models), each with several keys; any rung can be switched off live from the console to show the fallback, and a reply says when a backup answered. |
| **Meaning match** | When no model answers and the rules don't recognise a sentence, a multilingual embedding (bge-m3) compares it with examples of each intent, so *“அடுத்த தேதி எப்போது”* still lands on “when is my next date”. |
| **Page commands** | A mic on every page that knows only what that page can do. Rules in ten languages answer first; the model may only pick from the page's own list; a change is read back and waits for “yes”. |
| **A mic that ignores the room** | A neural speech detector (Silero VAD, in the browser) tells a person from a crowd, a fan or a door, so a noisy court corridor isn't taken for the person speaking and the mic doesn't keep reopening. |
| **Lawyer console** | Clients join by consent with a code from their case page; a lawyer follows the case, and their updates reach the client's case file only when the client accepts them. |
| **Saathi Console** | What the machine cannot do goes to a legal-aid volunteer's queue. |

### Code layout

```
src/
├── core/          Pure domain logic, no I/O (unit-tested)
│   ├── cnr/           CNR parse, decode, spoken-CNR decoder
│   ├── gazetteer/     State and court establishment codes
│   ├── lexicon/       Legal Lexicon (stages × 10 languages) and case journeys
│   ├── resolve/       Cross-script phonetic matching
│   ├── nlu/           Rule-based understanding, the meaning match, merge with the LLM
│   ├── voice-commands/ Page commands: what was said, against what a page can do
│   ├── diary/         The person's own updates, parsed and laid over the record
│   ├── dialogue/      Dialogue policy (state machine)
│   ├── grounding/     Fact ledger, templates, Fact Guard, Advice Firewall
│   ├── i18n/          Phrases and UI labels in ten languages
│   └── speech/        Dates and numbers as they are spoken
├── ports/         Interfaces for speech, language model, court data, messaging
├── adapters/      Vendors: Wispr, Sarvam, Bhashini, ElevenLabs, Cloudflare Workers AI, Groq, Gemini, OpenRouter, Claude, eCourtsIndia, Firecrawl/eCourts, Telegram, ffmpeg
├── services/      Accounts, turn, case, name search, outbox, Case Watch, lawyers, console, Telegram
├── platform/      Config (zod), logger, errors, rate limits, SQLite + repositories, provider registry
├── app/           Next.js routes: litigant app, case pages, lawyer console, operator console, API v1, Telegram webhook
└── components/    UI (app, console, lawyer, voice: the page mic and its commands)
tests/             Vitest: core logic and whole conversations
```

## Turning on real services

Copy `.env.example` to `.env` and fill in what you have. Each one is independent. Most take several keys (`NAME_2` … `NAME_20`, or commas): a key that is refused or out of credit hands over to the next within the same request.

| Variable | Service | Unlocks |
|---|---|---|
| `WISPR_API_KEY` | [Wispr Flow](https://api-docs.wisprflow.ai) | Primary speech-to-text (web, Telegram, calls) |
| `SARVAM_API_KEY` | [Sarvam AI](https://docs.sarvam.ai) | Indian-language speech-to-text and natural voices |
| `BHASHINI_USER_ID`, `BHASHINI_API_KEY` | [Bhashini](https://bhashini.gitbook.io/bhashini-apis) (Government of India, free) | Indian-language speech-to-text and voices |
| `DATABASE_URL` | Postgres or Supabase | Shared storage for several web servers and a worker (default: SQLite, no setup). See "Use Supabase" below |
| `ELEVENLABS_API_KEY` | ElevenLabs | Voices; backup speech-to-text |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Free models on [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) | Photos of court papers and loose speech ("Tamil mein samjhao na", "reminder band karo"), Gemma 4, and the meaning match's embeddings; 10,000 free Neurons a day; `CLOUDFLARE_AI_USE` sets the jobs |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` | [Groq](https://console.groq.com/keys), [Google AI Studio](https://aistudio.google.com/apikey), [OpenRouter](https://openrouter.ai/keys) (free models) | More free rungs, tried in that order when Cloudflare is busy, slow or out of allowance; `*_MODELS` and `*_AI_USE` choose models and jobs |
| `ANTHROPIC_API_KEY` | Claude (optional) | Messy speech, notice photos, richer explanations (guarded) |
| `ECOURTSINDIA_API_KEY` | [eCourtsIndia](https://ecourtsindia.com/dashboard/settings) | Live case status by CNR, search by party name, and the text of orders; tried first |
| `FIRECRAWL_API_KEY` | [Firecrawl](https://docs.firecrawl.dev) | Live eCourts case status by CNR |
| `ECOURTS_API_URL` | Partner API | Alternative live case source |
| `TELEGRAM_BOT_TOKEN` | Telegram (free) | The Telegram bot: chat, voice notes, photos, reminders, linking with the app |
| `CRON_SECRET` | — | The background tick: reminders, case checks, cleanup (see "Background jobs") |
| `CONSOLE_PASSWORD` | — | Locks `/console` |

### Use Supabase

Supabase is plain Postgres, so Tareekh uses it through `DATABASE_URL`.

1. Create a project. "Grant API access to new tables" can stay off, because Tareekh doesn't use the Data API.
2. Click **Connect**, choose **Session pooler**, and copy the URI. The direct host is IPv6-only on the free plan. Put the URI in `.env` as `DATABASE_URL=…` with your password in place of the placeholder. Use a password of letters and numbers, or percent-encode any symbols.
3. In **Project Settings → Database → SSL Configuration**, download the certificate and save it as `certs/supabase-ca.crt`. The connection is verified against it, and is refused without it. `DATABASE_CA_CERT` overrides the path. The file is a public certificate and is already in the repo.
4. To bring your local data across, run `npm run db:copy`. It reads `data/tareekh.db` without changing it. It copies every table in one transaction and prints the row counts on both sides. It refuses a database that already has data; `-- --replace` overwrites it.

At start-up Tareekh switches on row-level security for every table in `public`. Supabase's public API roles (`anon`, `authenticated`) therefore can't read or write anything, while the app, which owns the tables, works as usual. The browser tests always use their own SQLite, never `DATABASE_URL`.

**On Vercel:**
- Use the **Transaction pooler** URI from Connect (port `6543`). Vercel's short-lived servers would use up the session pooler's few connections.
- Set `DB_POOL_SIZE=2`.
- Paste the contents of `certs/supabase-ca.crt` into `DATABASE_CA_CERT`. It accepts the certificate text as well as a path.
- Pick the Tokyo region (`hnd1`) for Functions, so the database is close.

### Telegram and the app, together

1. Create a bot with @BotFather, put its token in `TELEGRAM_BOT_TOKEN`, set `PUBLIC_BASE_URL`, and run `npm run telegram:webhook`. Run it again after updating the app: it also sets the bot's menu (`/history`, `/link`, `/unlink`).
2. A case page shows **Continue on Telegram**: a one-tap link on a phone, a QR code on a computer, or a 6-digit code to send the bot. Telegram asks before linking, then the app asks too, naming the Telegram account, so someone who only saw the code can't link. From the bot, `/link` sends a link that opens the app, which also asks first.
3. Once linked, the app and the chat share one conversation and one case file. A question can start in one and finish in the other. `/unlink` in the bot or **Disconnect** in the app undoes it.
4. "My cases" (or `/history`) lists earlier cases. A case the court records don't have yet can be added from a photo of a paper or by saying "A vs B, the court": it is kept and marked as not checked with the court.
5. Replies speak only when spoken to: a voice note gets a voice reply, typed text gets text (on the web, a **Listen** button). See `TELEGRAM_VOICE_REPLIES` and `WEB_VOICE_REPLIES`. The mic sends nothing until it hears about a fifth of a second of voice, so a cough or a fan is not a message, and sound labels such as "(background noise)" are dropped from transcripts.

### Background jobs (Vercel and Supabase)

Vercel's free plan runs its own cron once a day, so the minute-by-minute tick comes from Supabase:

1. Set `CRON_SECRET` (any long random string) in Vercel and in `.env`, and deploy.
2. Once, from a computer with `DATABASE_URL` in `.env`: `npm run supabase:cron -- --url https://your-site`. It stores the address and the secret in Supabase Vault and schedules `tareekh-tick` every minute. `-- --status` shows it, `-- --remove` stops it.
3. Check the deployed site: `npm run smoke:live -- https://your-site`. It sends three messages to the bot as your own chat (`SMOKE_TELEGRAM_CHAT_ID`), waits for the answers, and runs the tick.
4. Before a demo: `npm run demo:check` (add `-- --photo order.jpg` to read a real photo). It checks the site, database, keys, Telegram webhook, tick and the free model's daily allowance, then warms the site up. See [docs/PITCH.md](docs/PITCH.md).

Cleanup: one-off leftovers go after `CLEANUP_AFTER_MINUTES` (15), and conversations after `CONVERSATION_KEEP_HOURS` (24) of silence. Saved cases, links and reminders stay. Database changes apply themselves on start.

### API usage

`/console/usage` shows, for each service, whether a key is set, the calls and failures counted by the app today and this week, the provider's own figures where it shares them (ElevenLabs characters, Firecrawl credits, Telegram webhook, database size), and a link to each dashboard. Lock it with `CONSOLE_PASSWORD`.

## Local development

```bash
npm install
npm run dev         # http://localhost:3000
npm test            # core logic + full conversations, no keys needed
npm run typecheck
npm run eval        # understanding accuracy in ten languages, see docs/ACCURACY.md
npm run test:pg     # the same tests on Postgres (PGlite, in memory)
npm run test:e2e    # browser tests on a production build (no keys, own SQLite)
```

Requires Node 22.13+ (uses the built-in `node:sqlite`). The Docker image uses Node 24 and includes ffmpeg.

## API

| Method | Path | |
|---|---|---|
| GET / POST / DELETE | `/api/v1/account` | Sign in with `{ id, name }` (`create: true` makes a new ID), see who is signed in, sign out. Sets the `tareekh_user` session cookie (HttpOnly) |
| POST | `/api/v1/turn` | One conversation turn for the signed-in account (multipart: `text` / `audio` / `image` / `action`) |
| POST | `/api/v1/command` | A command on any page (multipart: `text` / `audio`, `lang`, `page`, the page's `actions`); returns the action to run, `confirm: true` for changes |
| GET | `/api/v1/greet?lang=hi` | Greeting text and speech |
| GET | `/api/v1/status` | Keys set (booleans) and the provider ladder |
| GET | `/api/v1/cases/{cnr}?lang=hi` | Case card, journey, provenance |
| POST | `/api/v1/cases/{cnr}/subscribe` | `{ lang }`: a Telegram reminder to the account's linked chat |
| GET / POST / DELETE | `/api/v1/cases/{cnr}/diary?lang=hi` | The signed-in person's own updates: GET the card with them laid over; POST `{ words }` for a draft, `{ entry }` to save; DELETE `{ id }` |
| GET / POST / DELETE | `/api/v1/cases/mine` | The signed-in person's "My cases" |
| POST | `/api/telegram` | Telegram webhook (secret-token header) |
| POST | `/api/cron/tick` | Due messages, then Case Watch (`Authorization: Bearer CRON_SECRET`) |
| GET | `/api/health` | Liveness (used by the Docker health check) |
| GET/POST | `/api/v1/console/*` | Console data and actions, including the live provider switch (`/providers`) and a live court check (`/courts/check`) |
| GET/POST/DELETE | `/api/v1/lawyer/*` | Lawyer sign-in, joining with a one-time code, clients and the volunteer queue |

Everything personal (cases, updates, chats, reminders, the lawyer panel, the Telegram link) belongs to the signed-in account and needs its cookie; without one these routes answer 401. Court records (`/api/v1/cases/{cnr}`) are public.

Errors use one envelope: `{ "error": { "code", "message", "requestId" } }`, and every response carries `x-request-id`, which also appears in the logs.

## Honest limits

- **eCourts access.** eCourts has no open public API, and its own searches by party name are behind a CAPTCHA. Tareekh looks cases up by CNR, and by party name only through eCourtsIndia's API when its key is set; it never scrapes CAPTCHA-protected pages. Without a key, it uses 13 fictional sample cases. They are not marked as samples on screen (the console's System page names the source), so say so when demoing. A litigant can always send a photo of the order instead.
- **Advice with limits.** Asked what to do, Tareekh gives practical advice for the case's stage (from the model, or from templates when no model is available), with a note that a free lawyer on 15100 can check it. It never predicts an outcome or names a lawyer: the Advice Firewall blocks both.
- **Languages.** Hand-written phrases and stage explanations cover Hindi, English, Marathi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam and Punjabi. Other Indian languages are understood and explained through Claude when its key is set.
