# Tareekh — Architecture

> **Tareekh (तारीख़)**: your court case, explained in your own language.
> A voice-first case companion for Indian litigants, on the web and on Telegram.

This document is the source of truth for how Tareekh is built and why. Section 9 records the review pass and the refinements it produced.

---

## 1. Requirements

### 1.1 Functional

| # | Requirement | Channel |
|---|---|---|
| F1 | A litigant describes their case by **voice** in their own language (Hindi, Hinglish, Bhojpuri-flavoured Hindi, Marathi, Bengali, Tamil, English; other Indian languages through the LLM) | Web, Telegram, phone |
| F2 | Tareekh **finds the case** from whatever the person can give: a spoken CNR, a photo of a court paper, or party names and a court | All |
| F3 | Tareekh **reads back** what it understood and waits for a "yes" before answering (never answers about the wrong case) | All |
| F4 | Tareekh **explains** the case aloud in plain words: next date, what happened last time, what happens next, where the case is in its journey | All |
| F5 | Follow-up questions work by voice: "agli tareekh kab hai?", "iska matlab kya hai?", "pichhli baar kya hua?" | All |
| F6 | **Reminders** 2 days before every hearing (on Telegram, as a message or voice note) and **updates** when the case changes | Telegram |
| F7 | Advice questions are **never answered**; the person is routed to free legal aid (NALSA 15100, DLSA, Tele-Law) | All |
| F8 | An **operator console** for the team and legal-aid volunteers: cases, reminders, conversations, assist queue, system health, logs | Web |
| F9 | Works with **zero API keys** (hackathon rule): main screen, full voice flow on sample data, "key not set" states | All |

### 1.2 Non-functional

| Concern | Target |
|---|---|
| Turn latency (web, keys set) | p50 ≤ 4 s from end of speech to start of reply audio |
| Turn latency (web, no keys) | p50 ≤ 1 s (browser speech, rules, templates) |
| Correctness | 0 invented dates / names in spoken replies (enforced by the Fact Guard, §4.3) |
| Safety | 0 outcome predictions or named lawyers (enforced by the Advice Firewall, §4.3); advice always carries the note that a free lawyer on 15100 can check it |
| Availability | No single provider outage silences the app (Resilience Ladder, §4.5) |
| Privacy | Phone numbers masked in logs, consent recorded, data deletable on request |
| Deployability | `docker compose up` → app on `:3000`, no `.env` required |
| Cost | Rules + templates answer most turns at ₹0; paid providers are enhancements |

### 1.3 Constraints

- Hackathon timeline (prototype by 30 Nov), team of 3, judged by starting our Docker image without keys.
- eCourts has no open API; party-name search is CAPTCHA-protected. CNR lookups only, through a partner adapter.
- Target users often have low literacy, basic Android phones, patchy data, and use voice notes daily.

---

## 2. What makes Tareekh hard to copy (the moat)

A competitor can wrap an LLM around eCourts in a weekend. What they cannot copy quickly is the combination below, because each piece encodes domain work, and three of them **compound with usage**.

| # | Component | What it does | Why it is defensible |
|---|---|---|---|
| M1 | **Case Resolver** (voice → case) | Turns messy speech or a photo into exactly one case: spoken-CNR decoding across languages ("B for Bombay", "double zero", "ek do teen", Tamil/Bengali numerals), CNR prefix decoding through a **court gazetteer** (BRPT01 → "Patna Civil Court"), cross-script **phonetic name matching** (राम प्रसाद ≈ Ram Prashad ≈ রাম প্রসাদ), slot confidence and **clarify-the-weakest-slot** dialogue | Litigants rarely know their CNR. Every resolved conversation teaches the gazetteer and alias tables how people actually name courts and parties. **Compounds.** |
| M2 | **Legal Lexicon + Case Journey** | Maps the clerical shorthand courts actually write ("P.E.", "Def. Ev.", "WS", "For Orders", "313 Cr.P.C") to canonical stages, plain explanations in each language, and a **journey** per case family (civil suit, criminal trial, cheque bounce, family, motor accident) so a person hears "your case is at step 5 of 8: evidence" | Hundreds of district-specific abbreviations; written and reviewed once, reused forever. **Compounds** as new aliases are seen. |
| M3 | **Grounded Speech** | Every spoken sentence is built from a typed **Fact Ledger** extracted from the record. A **Fact Guard** rejects any reply whose dates, numbers or names are not in the ledger; an **Advice Firewall** blocks advice in both directions. Replies carry **provenance** ("from eCourts, checked 28 Nov, 6:40 pm") | Makes Tareekh deployable by institutions (DLSAs, courts, NGOs) that cannot risk an LLM inventing a hearing date. Trust is the distribution channel. |
| M4 | **Case Watch** | Snapshots every tracked case, diffs each refresh into events (date changed, new order, disposed) and pushes voice updates; reminders D-2 and on the morning | Turns a one-off lookup into a relationship. Retention plus event history (process timing per court) **compounds.** |
| M5 | **Resilience Ladder** | Every capability (speech-to-text, text-to-speech, understanding, case data, messaging) is a port with an ordered chain of adapters, circuit breakers and a free floor (browser speech, rules, templates, cache, outbox) | Runs at ~₹0 marginal cost in rules mode and survives any vendor going down or getting expensive. Directly answers "what if a provider stops working". |
| M6 | **Saathi Console** (human in the loop) | Legal-aid volunteers resolve what the machine cannot (find a CNR, take an advice request) from a queue | Embeds Tareekh in legal-aid workflows: a distribution moat with DLSAs and law-school clinics. |

---

## 3. High-level design

### 3.1 Component diagram

![Tareekh system architecture](architecture.svg)

The diagram above is the current system ([PNG](img/architecture.png); regenerate with `python scripts/architecture-diagram.py docs/architecture.svg`). Amber marks what the latest release added (accounts, page commands, name search, the lawyer console, the meaning match and the free model ladder); green marks the free floor of each ladder. The text sketch below is the original plan, kept for reference: Telegram, the per-minute cron and case updates came later.

```
                 ┌──────────────────────────── Channels ─────────────────────────────┐
                 │  Web app (PWA, mic + camera)   Telegram (voice notes)             │
                 └───────────────┬───────────────────────┬───────────────────────────┘
                                 │ HTTPS /api/v1/turn     │ Telegram webhook
                 ┌───────────────▼────────────────────────▼───────────────────────────┐
                 │                         Turn Service (application)                 │
                 │   normalize input → STT → understand → dialogue policy →          │
                 │   resolve case → build Fact Ledger → compose → Fact Guard →       │
                 │   Advice Firewall → speech format → TTS → persist turn            │
                 └──────┬───────────────┬───────────────┬───────────────┬────────────┘
                        │               │               │               │
          ┌─────────────▼───┐ ┌─────────▼────────┐ ┌────▼─────────┐ ┌───▼──────────────┐
          │  Core domain    │ │ Case Service     │ │ Watch Service│ │ Outbox Dispatcher│
          │  (pure, tested) │ │ lookup, cache,   │ │ refresh,diff,│ │ reminders,updates│
          │  Resolver       │ │ snapshot         │ │ events       │ │ send / simulate  │
          │  Lexicon+Journey│ └─────────┬────────┘ └────┬─────────┘ └───┬──────────────┘
          │  Grounding      │           │               │               │
          │  Dialogue policy│ ┌─────────▼───────────────▼───────────────▼──────────────┐
          └─────────────────┘ │            Ports (interfaces) + Provider Registry      │
                              │   SttPort  TtsPort  LlmPort  CourtDataPort  Messaging  │
                              │   circuit breakers · health · "key not set" status     │
                              └──┬──────────┬──────────┬──────────────┬──────────┬────┘
                                 │          │          │              │          │
                     Wispr Flow  │ ElevenLabs│ Anthropic│  eCourts HTTP │ Telegram │
                     ElevenLabs  │ Sarvam    │ (Claude) │  Firecrawl    │ Telegram │
                     Sarvam      │ browser   │ rules    │  cache        │ Voice    │
                     browser     │           │ floor    │  sample floor │ outbox   │
                                                                          floor
                              ┌──────────────────────────────────────────────────────┐
                              │ Platform: config (zod) · logger (JSON, request id,   │
                              │ PII redaction, ring buffer) · errors (typed codes) · │
                              │ rate limiter · SQLite store (migrations) · audio     │
                              └──────────────────────────────────────────────────────┘
```

### 3.2 One turn, end to end

```
Person speaks: "Mera Patna civil court mein zameen ka case hai, umm, Ram Prasad versus Shyam Lal"
 1. Channel adapter     web: browser STT text or recorded audio · Telegram: voice note file · phone: recording
 2. STT (ladder)        Wispr Flow → ElevenLabs Scribe → Sarvam → (web) browser transcript
 3. Understand          rules (CNR, yes/no, digits, advice, follow-ups) first; a language model
                        only when the rules can't tell (one provider; the next only if it fails)
                        → merged Intent + Slots{cnr, petitioner, respondent, court, district} with confidence
 4. Dialogue policy     stage=idle + case_query → Resolver
 5. Resolver            gazetteer + phonetic match over known cases → 1 match (score .92)
                        → reply kind "confirm": "आपने कहा: राम प्रसाद बनाम श्याम लाल, पटना सिविल कोर्ट। सही है?"
Person: "haan"
 6. Case Service        live adapter → cache → sample; snapshot stored; source + observedAt kept
 7. Fact Ledger         nextDate=2026-11-30, lastHearing=2026-11-16 (stage REPLY), stage=REPLY (step 3/7) …
 8. Compose             Claude (if set) writes 3–4 sentences citing fact ids, else language templates
 9. Fact Guard          every date/number/name in text ∈ ledger? advice phrases? length? → pass or fall back to template
10. Speech              date speech ("30 नवंबर, सोमवार"), TTS ladder → audio URL (or browser voice)
11. Persist             turn row: transcript, intent, providers used, per-stage timings, case cnr
12. Side effects        subscribe for reminders if a phone is known; Case Watch takes over
```

---

## 4. Deep dive

### 4.1 Codebase layout (hexagonal: ports and adapters)

```
src/
├── app/                         Next.js routes only (thin): pages + API handlers
│   ├── (litigant)/              /, /cases, /case/[cnr], /help, /how-it-works
│   ├── console/                 operator console: overview, cases, outbox, assist, conversations, system
│   └── api/v1/…                 turn, greet, status, cases, subscribe, outbox, watch, assist, console/*
├── core/                        PURE domain logic. No I/O, no env. 100% unit-testable.
│   ├── domain/                  types: CaseRecord, Hearing, Party, Stage, Lang, Intent, Turn…
│   ├── lexicon/                 stages, aliases, plain explanations (5 languages), journeys
│   ├── gazetteer/               state + establishment codes, spoken court names
│   ├── cnr/                     parse, validate, decode prefix, spoken-CNR normalizer
│   ├── resolve/                 phonetic keys, transliteration-insensitive matcher, slot confidence
│   ├── nlu/                     rule-based intents in 5 languages, merge with LLM output
│   ├── dialogue/                state machine + policy (pure: state, input → state, actions)
│   ├── grounding/               fact ledger, templates, fact guard, advice firewall
│   └── speech/                  date / number / CNR speech formatting per language
├── services/                    APPLICATION layer: orchestrates core + ports
│   ├── turn-service.ts          one turn end to end, timings, persistence
│   ├── case-service.ts          lookup with cache + snapshots
│   ├── watch-service.ts         refresh, diff, events
│   ├── outbox-service.ts        reminders + updates, dispatch or simulate
│   └── assist-service.ts        volunteer queue
├── ports/                       interfaces: SttPort, TtsPort, LlmPort, CourtDataPort, MessagingPort
├── adapters/                    INFRASTRUCTURE: one folder per vendor, each key-optional
│   ├── stt/ wispr · elevenlabs · sarvam
│   ├── tts/ elevenlabs · sarvam
│   ├── llm/ cloudflare (Workers AI), anthropic
│   ├── courts/ ecourts-http · firecrawl · sample
│   ├── messaging/ telegram
│   └── audio/ ffmpeg
├── platform/                    cross-cutting
│   ├── config.ts                zod-validated env, "key not set" status
│   ├── logger.ts                structured JSON logs, levels, request id, redaction, ring buffer
│   ├── errors.ts                AppError codes → HTTP status + localized user message
│   ├── registry.ts              provider ladders, circuit breakers, health
│   ├── rate-limit.ts            token bucket per session / IP
│   ├── db.ts                    node:sqlite connection + migrations
│   └── repositories/            sessions, cases, snapshots, events, turns, outbox, subscriptions, assist
├── components/                  UI: design system (ui/), litigant/, console/
└── instrumentation.ts           boots migrations + background loops (watch, outbox)
```

Rule: `core/` imports nothing from `services/`, `adapters/`, `platform/` or Next.js. Services depend on ports, never on adapters directly; the registry wires adapters in. This is what makes every vendor swappable and every piece of domain logic testable without network.

### 4.2 Data model (Supabase Postgres in production; the same schema on SQLite, `DATA_DIR/tareekh.db`, when no `DATABASE_URL` is set)

| Table | Key columns | Purpose |
|---|---|---|
| `sessions` | id, channel, phone_hash, lang, stage, state_json, updated_at | Dialogue state per conversation |
| `cases` | cnr (PK), record_json, source, provider, observed_at, next_date, stage_code, disposed | Latest normalized record |
| `case_snapshots` | id, cnr, record_json, observed_at | History for diffing |
| `case_events` | id, cnr, type, payload_json, detected_at | date_changed, new_hearing, new_order, disposed |
| `subscriptions` | id, cnr, contact (E.164), channel, lang, consent_at, active | Who gets reminders/updates |
| `outbox` | id, kind, cnr, contact, channel, lang, text, audio_id, status, scheduled_for, sent_at, attempts, provider, error | Reminders and updates: pending → sent / simulated / failed |
| `turns` | id, session_id, channel, input_kind, transcript, lang, intent, understood_by, reply_kind, reply_text, cnr, providers_json, timings_json, request_id, created_at | Conversation log + latency analytics |
| `assist_requests` | id, session_id, kind (find_cnr, legal_aid), details_json, status, resolved_cnr, created_at | Volunteer queue |
| `people`, `session_links`, `link_codes` | person id, linked web/Telegram conversations, one-time codes | One case file across the web and Telegram |
| `case_file` | owner_id, cnr, label, added_at | "My cases": the cases a person follows |
| `case_diary` | id, owner_id, cnr, happened_on, stage, next_date, next_stage, note, by_kind (typed/said/paper), created_at | **What the person tells us** about their case (§4.10). Never mixed into the court record |
| `photo_readings` | hash, reading_json | A court paper read once is not read (or paid for) again |
| `audio_cache` | key, audio | Text-to-speech clips, reused |
| `leases` | name, holder, expires_at | One Case Watch worker; one turn per conversation at a time |
| `usage_daily` | day, provider, units | Free-quota meter per provider |
| `schema_migrations` | version, applied_at | Versioned migrations at boot (v9 adds `case_diary`) |

Phone numbers are stored only where needed for delivery (`subscriptions.contact`, `outbox.contact`); elsewhere a salted hash. Logs mask them (`+91XXXXXX4321`).

### 4.3 Grounded Speech pipeline

1. **Fact Ledger** (`core/grounding/ledger.ts`): from a `CaseRecord` build typed facts, each with an id, a value, a source field and `observedAt`:
   `next_date`, `next_purpose`, `last_date`, `last_purpose`, `stage`, `journey_step`, `court`, `parties`, `disposed`, `decision_date`, `latest_order`, `days_pending`, `hearings_count`.
2. **Compose**: two paths that produce the same shape `{ sentences: [{ text, factIds }] }`:
   - **Template path** (always available): per-language sentence templates over facts. Deterministic.
   - **LLM path** (Claude, when configured): receives the ledger only (not the raw record), must cite fact ids, ≤ 4 sentences, explain-only.
3. **Fact Guard** (`core/grounding/guard.ts`): normalizes digits across scripts (Devanagari, Bengali, Tamil numerals) and month names in all supported languages, then checks that every date and number in the text exists in the ledger and every cited fact id exists. Any failure → template path, and the failure is logged with the reason.
4. **Advice Firewall** (`core/grounding/firewall.ts`):
   - Inbound: advice-seeking intents ("kya karun", "case jeetunga", "which lawyer", "should I") in 5 languages + LLM intent → legal-aid route.
   - Outbound: prescriptive or predictive phrasing ("you should", "you will win", "आपको … करना चाहिए", "जीत जाएंगे") → reject the LLM text, use templates.
5. **Provenance**: every answer card shows source (live eCourts / cached copy / sample data) and when it was checked.

### 4.4 Case Resolver

- **Spoken CNR normalizer**: tokens → characters with multilingual digit words (ek/do/teen…, one/two…, এক/দুই…, ஒன்று/இரண்டு…, एक/दोन…), "double/triple X", NATO-style and Indian letter phrases ("B for Bombay", "P for Patna"), native-script numerals. Validates `^[A-Z]{4}\d{12}$` and the year range; partial CNRs are kept and the rest is asked for.
- **CNR decoder**: first 2 letters = state, next 2 = district/establishment, next 2 = court number, then serial and year. The gazetteer turns `BRPT01` into "Patna Civil Court, Bihar" so Tareekh can read back a CNR as a court name before any lookup.
- **Phonetic matcher**: transliterates Indic scripts to Latin, then applies an Indic-aware phonetic key (aspirates folded, sh/s, v/w, z/j, double letters, vowel length) and token-set similarity. Party names, district and court are scored separately; confidence = weighted sum.
- **Clarify-the-weakest-slot**: one clear match → confirm; two close matches → ask only about the slot that differs ("पटना या पूर्णिया?"); nothing → ask for a photo or CNR, offer a volunteer (assist queue).

### 4.5 Resilience Ladder (provider registry)

Each row is a list of **fallbacks, not a pipeline**: one provider does the job; the next is tried only if the one before it fails (no key, an error, a timeout or a paused breaker). They never run together. Several keys for one service (`GROQ_API_KEY_2` … `_20`) work the same way: the next key is used only when one is refused.

| Capability | Fallbacks, in the order tried (the first configured and healthy one serves) | Free floor |
|---|---|---|
| Speech-to-text | Wispr Flow → Sarvam → Bhashini → ElevenLabs (`STT_ORDER`), hedged: the next one is asked after a quiet spell | Browser Web Speech (web); typing / sample chips |
| Text-to-speech | Audio cache → Sarvam → Bhashini → ElevenLabs (`TTS_ORDER`) | Browser speechSynthesis (web); text |
| Understanding | Gemma 4 on Cloudflare Workers AI; if it fails, Groq; if that fails, Gemini; then OpenRouter; then Claude (structured output) | Rule-based NLU (runs first; the model is asked only when the rules can't tell, and the rules' yes/no, CNR, advice and update reading win) |
| Explanation | Off by default; when on, the models allowed to explain (`*_AI_USE`, Claude by default), one at a time, guarded | Language templates |
| Notice photo | Gemma 4 on Cloudflare Workers AI (read twice); if it fails, Gemini; then Claude | Ask for spoken CNR |
| Case data | eCourts partner HTTP → Firecrawl (eCourts CNR) | Saved copy in the database → sample dataset |
| Messaging | Telegram Bot API | Outbox marks "simulated", visible in console |

Each adapter reports `configured` (key present) and `healthy` (circuit breaker: opens after 3 consecutive failures, retries after 60 s). `/api/v1/status` and the console's System page show which one is serving and which are standing by as backups. Every turn records which provider served each step.

### 4.6 Dialogue policy

States: `idle → confirm → answered`, plus `choose`, `await_cnr_rest`, `await_phone`, `advice_offer`, `remind_offer`, `stop_offer`, `diary_offer` (an update read back, waiting for "yes"). A question left open is closed the moment the person says something that does not answer it, so a later "haan" never confirms a stale offer. Intents: `case_query, provide_cnr, yes, no, choose, advice, remind, ask_next_date, ask_last, ask_next_step, ask_meaning, ask_journey, legal_help, repeat, change_lang, greet, help, other`, plus `update_case` (the person tells what happened at a hearing) and `ask_rule` (a general question: adjournments, a missed date, free legal aid, order copies, Lok Adalat, appeals). Rules run first (deterministic, free); the LLM fills slots for messy speech; the merge prefers rule results for yes/no/CNR/advice and LLM results for names. After an answer, follow-up questions are answered **from the ledger of the last case**, never by a new lookup.

### 4.7 API (v1)

| Method | Path | Body / query | Returns |
|---|---|---|---|
| POST | `/api/v1/turn` | account cookie; multipart: `text` \| `audio` \| `image` \| `action`, `lang?`, `source?` | `{ turn: { kind, lang, text, speech, card?, options?, followUps?, expectsReply }, meta: { requestId, understoodBy, providers, timings } }` |
| GET | `/api/v1/greet?lang=` | | greeting text + speech |
| GET | `/api/v1/status` | | capability ladder, keys set, version |
| GET | `/api/health` | | liveness for Docker healthcheck |
| GET | `/api/v1/cases/[cnr]` | | case card + journey + ledger + provenance |
| POST | `/api/v1/cases/[cnr]/subscribe` | `{ phone, channel, lang }` | subscription + scheduled reminders |
| GET | `/api/v1/cases/[cnr]/diary?lang=` | account cookie | the case card with this person's updates laid over it |
| POST | `/api/v1/cases/[cnr]/diary?lang=` | `{ words }` → a draft read from free words (nothing saved) · `{ entry }` → saved | `{ draft, problem }` · `{ card }` |
| DELETE | `/api/v1/cases/[cnr]/diary?lang=` | `{ id }` (own entries only) | `{ card }` |
| GET/POST/DELETE | `/api/v1/cases/mine` | account cookie | "My cases" (removing a case also removes its updates) |
| POST | `/api/telegram` | Telegram update (secret-token header) | replies through the Bot API |
| POST | `/api/cron/tick` | `Authorization: Bearer CRON_SECRET` | sends due messages, runs Case Watch |
| GET | `/api/audio/[id]` | | cached TTS audio |
| GET | `/api/v1/console/*` | overview, cases, outbox, turns, assist, logs | console data (password-protected when `CONSOLE_PASSWORD` is set) |
| POST | `/api/v1/console/outbox/[id]/send`, `/watch/run`, `/assist/[id]/resolve` | | console actions |

Errors use one envelope: `{ "error": { "code": "CASE_NOT_FOUND", "message": "…", "requestId": "…" } }`. Every response carries `x-request-id`.

### 4.8 Errors and logging

- `AppError(code, status, userKey, cause)` with codes: `INVALID_INPUT, PAYLOAD_TOO_LARGE, RATE_LIMITED, STT_FAILED, AUDIO_DECODE_FAILED, CASE_NOT_FOUND, CASE_SOURCE_UNAVAILABLE, PROVIDER_UNAVAILABLE, UNAUTHORIZED, INTERNAL`. Each maps to an HTTP status and a localized, speakable message ("आवाज़ साफ़ नहीं आई…").
- Logger: JSON lines in production, readable lines in development; fields `ts, level, msg, requestId, sessionId (hashed), component, durationMs, provider, err`. Redacts phone numbers, API keys and bearer tokens. Last 500 entries kept in memory for the console's Logs tab.
- UI: friendly error boundary pages (`error.tsx`, `not-found.tsx`), toast-style inline errors that are also spoken, offline banner.

### 4.9 Background work

On Vercel, Supabase `pg_cron` calls `POST /api/cron/tick` every minute (a Vercel daily cron is the backup); each tick sends due messages and cleans up. In Docker, `instrumentation.ts` runs the same work as loops in the Node runtime (guarded so they start once):
- **Outbox dispatcher** every 60 s: sends due reminders/updates through the messaging ladder, or marks them `simulated` when no provider is configured.
- **Case Watch** only from the console's "Run Case Watch now" button, never on a timer: a refresh can change a case's dates, so a person starts it. It refreshes tracked cases, diffs snapshots, writes events and enqueues voice updates.

### 4.10 Case updates (the person's own diary)

Court records lag: a hearing happens today and the site shows it days later. So a person can tell Tareekh what happened, by voice ("aaj gawahi hui, agli tareekh 15 January mili") or in the "Update my case" form, and see it on the same progress bar and timeline.

- **Kept apart.** Updates live in `case_diary`, per person, never in `cases`. The ledger the Fact Guard checks against is built from the court record only, so a spoken answer never states a person's own update as the court's.
- **Read back first.** By voice, `core/diary/parse.ts` turns the words into a draft (day, what happened, next date, what the next date is for) and Tareekh reads it back; nothing is saved until "yes". In the form, "Fill in from my words" fills the fields and the person checks them.
- **Laid over, marked.** `core/diary/overlay.ts` lays the entries over the record: a day the court also has keeps the court's words and gets the note; a day only the person told us about is added, marked "you told us". The progress bar moves forward only, never back, and shows both the court record's step and the person's. A decided case stays decided.
- **The court wins when it is newer.** If the court record already shows a later date than the update, the court's date stands; if the two disagree on the next date, both are shown and said, and the person is asked to check the cause list.
- **Checks.** A day in the future, a next date before the day, or nothing to save is refused with a plain reason. At most 40 entries per case per person. Entries move with the person when the web and Telegram are linked, and go when the case is removed from "My cases".

### 4.11 General rules

Six questions litigants ask most (how many adjournments, what if I miss a date, free legal aid, getting an order copy, Lok Adalat, appeals) are answered from `core/rules/topics.ts`: answers written by hand in all 10 languages, general and never about the person's own case. The model only picks which topic was asked (`rule` slot); it never writes the answer. The case page shows the same answers as a list.

---

## 5. Scale and reliability

- **Load**: 1 turn ≈ 1 STT call + ≤ 2 LLM calls + 1 TTS call. A single container comfortably serves a pilot district (hundreds of concurrent users). SQLite with WAL handles thousands of writes/s on one node.
- **Scaling path**: move SQLite → Postgres (repositories already isolate SQL), loops → a queue + worker, audio → object storage, put the turn API behind a load balancer. The domain core does not change.
- **Failure handling**: per-provider timeouts (STT 15 s, LLM 20 s, TTS 15 s, case data 10 s), circuit breakers, and a free floor for every capability. Case data falls back to the last snapshot with a spoken "may be out of date" note.
- **Monitoring**: per-stage timings on every turn (p50/p95 in the console), provider failure counts, outbox failure counts, health endpoint for the container.

## 6. Security and privacy

- Accounts: a person signs in with an ID and their name (no password). The server keeps only a hash of the session token, which lives in an HttpOnly cookie for 30 days. Every personal route (cases, updates, chats, reminders, the lawyer panel, the Telegram link) works out the owner from that cookie and never from an id the browser sends. Court records are public by CNR. The console opens case pages as a read-only court record (`?view=record`), with nobody's updates on it.
- Telegram: a chat is linked to an account after a Yes in the chat and a Yes in the app. One chat may be linked to more than one account. It then speaks as the account linked last, and reminders for each account go to that chat. On its first link, what the chat kept before moves into the account.
- Sign-in limits: tries that miss (an unknown ID, a wrong name) and new accounts are limited per address; a right ID and name always goes through, so a room on one Wi-Fi can sign in.
- Input validation with zod on every route; payload caps (audio 3 MB, image 8 MB, text 1 000 chars).
- Rate limiting: 30 turns/minute per session, 120/minute per IP.
- The Telegram webhook is verified with its secret token.
- Secrets only from env; never sent to the browser; `/api/v1/status` exposes only booleans.
- Console protected by `CONSOLE_PASSWORD` (open in demo mode when unset, with a visible banner).
- Consent asked before saving a phone number; "delete my data" removes session, subscriptions and outbox rows.

## 7. Cost model (per answered case, approximate)

| Mode | STT | Understanding + explanation | TTS | Total |
|---|---|---|---|---|
| Free floor (browser + rules + templates) | ₹0 | ₹0 | ₹0 | **₹0** |
| Full (Wispr/Sarvam + Claude + ElevenLabs/Sarvam) | ~₹0.3 | ~₹1–2 | ~₹0.3 | **~₹2–3** |

If a provider gets costly: switch the model through `ANTHROPIC_MODEL`, route TTS to Sarvam, or run rules-only. Templates already answer the common questions with no LLM call.

## 8. Trade-offs

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Deployable | One Next.js process | Web + worker + queue | One-command Docker for judges; loops guarded; worker split is a known step later |
| Store | node:sqlite (built in) | Postgres, JSON file | Zero native deps, real SQL + migrations; repositories make Postgres a swap |
| NLU | Rules first, LLM second | LLM only | Deterministic, free, offline; LLM handles the long tail |
| Explanation | Templates + guarded LLM | LLM only | A wrong hearing date costs a person a day's wages; templates guarantee the facts |
| Voice floor | Browser speech | Require a paid STT | The app must work without keys; quality is lower but nobody is locked out |
| Case data | CNR adapters + sample floor | Scrape eCourts search | CAPTCHA scraping is not acceptable; partner/API path is the honest route |

---

## 9. Review pass and refinements

The first draft was reviewed against the hackathon rules, the 2.5-day timeline, and the people who will use it.

| Finding | Risk | Refinement |
|---|---|---|
| Scope is large for the deadline | Half-built features look worse than fewer finished ones | Priority tiers: **P0** web voice flow, resolver, grounded answer, journey, console (overview, cases, outbox, system), Docker, docs. **P1** Sarvam, Firecrawl adapters (code complete, run when keys exist). **P2** assist queue resolution, family subscriptions |
| Judges may have no mic or use Firefox/Safari (no Web Speech) | Main flow looks broken | Sample "try saying" chips and a small "type instead" toggle; capability check before showing the mic |
| Browser Hindi voice missing on some machines | Silent reply | Text is always shown large; a "voice not available" hint; server TTS when keys exist |
| `node:sqlite` prints an experimental warning | Noisy logs | `NODE_NO_WARNINGS=1` in Docker; warning filtered in dev |
| LLM could still paraphrase a date in words ("next Monday") | Fact Guard misses it | The LLM receives only spoken-form dates from the ledger and is told to copy them; relative words are checked against the ledger's relative form |
| Sample data could be mistaken for real cases | Trust | "Sample data" badge on every card, provenance line, fictional names only |
| Console exposes conversations | Privacy | Phone numbers masked; password via `CONSOLE_PASSWORD`; demo banner when open |
| Reminder loop in the web process could double-send after a restart | Duplicate messages | Outbox rows are claimed with a status transition in one SQL statement before sending |
| A follow-up like "iska matlab kya hai?" needs context | Generic answers | Session keeps `lastCnr` and `lastStage`; follow-ups answer from the ledger and lexicon |

## 10. What we would revisit as it grows

- Postgres + a job queue once more than one container runs.
- A data partnership with eCourts/NJDG (or a state legal services authority) instead of third-party CNR lookups.
- Expand lexicon translations to all 22 scheduled languages with reviewed legal glossaries.
- On-device speech for offline villages.
- Process-timing insights per court ("cases at this stage here usually take ~3 months") from Case Watch history, framed as process information, never outcome prediction.
