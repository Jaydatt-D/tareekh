# Web app + Telegram as one Tareekh: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Background jobs and cleanup on the live site, speak only when spoken to, web ↔ Telegram linking with one shared conversation and case file, "older chats", and a private API-usage page.

**Architecture:**
- A protected `/api/cron/tick`, called every minute by Supabase pg_cron, runs the outbox, cleanup and Case Watch.
- Linking adds an indirection from a session id to a conversation id, so an unlinked session behaves exactly as today.
- Usage is counted at the registry's single success/failure hook into a `usage_daily` table, and is shown with live provider balances on `/console/usage`.

**Tech Stack:** Next.js 16 App Router (read `node_modules/next/dist/docs/` before route or page code), React 19, TypeScript, node:sqlite / node-postgres / PGlite, Vitest, Playwright, Telegram Bot API.

**Spec:** `docs/superpowers/specs/2026-12-10-telegram-web-sync-design.md`

## Global Constraints

- **Settings (zod in `src/platform/config.ts`; invalid values fall back to the default with a warning, as today):**
  - `CLEANUP_AFTER_MINUTES` default 15 (1–10080)
  - `CONVERSATION_KEEP_HOURS` default 24 (1–8760)
  - `TELEGRAM_VOICE_REPLIES` `when_spoken|always|never`, default `when_spoken`
  - `WEB_VOICE_REPLIES` `when_spoken|always`, default `when_spoken`
  - `CRON_SECRET` (optional)
  - `TELEGRAM_BOT_USERNAME` (optional)
  - `SMOKE_TELEGRAM_CHAT_ID` (smoke script only)
- **Never deleted by cleanup:** pending outbox rows, active subscriptions, cases, case_snapshots, case_events, people, session_links, case_file.
- **Link codes:**
  - token = 24 random bytes, base64url; digits = 6 random digits;
  - only `sha256(code)` is stored;
  - they live 10 minutes and work once;
  - digit tries are limited to 5 per chat per 10 minutes.
- **Secrets never appear** in links, logs, QR codes, pages or test output. The console shows no key values.
- **Paid voice is never spent on a typed message or a tap** on the web or Telegram, under the default settings.
- **Tests never touch Supabase or paid voice:** blank `DATABASE_URL`, plus `TTS_ORDER=browser STT_ORDER=browser SARVAM_API_KEY= ELEVENLABS_API_KEY=`.
- **All ten languages** (hi en bn ta mr te gu kn ml pa) get every new phrase or UI string, in the existing short spoken style.
- **No Claude attribution** in commits or the PR.
- **Each task ends green:** `npx tsc --noEmit`, `npx eslint . --quiet`, `npm test`.

## Review Focus

1. A Telegram chat used both before and after linking, with cleanup deleting its session row in between. The link and the case file must survive, and the next message must still reach the linked conversation.
2. A web browser that was linked and then unlinked must start a fresh conversation. It must not keep reading the Telegram chat's history.
3. A 6-digit message that is a real case-number fragment, sent when no code is live, must be handled exactly as today.
4. A reminder already sent, after its text was blanked, followed by the same case being looked up again within the hearing window: no second reminder.
5. The usage page when every provider check times out or errors: the page still renders within about 6 seconds, and each card says why.

Each of these gets a test in the task that owns the code (marked **RF1–RF5**).

---

### Task 1: Settings and migration 6

**Files:**
- Modify: `src/platform/config.ts` (schema plus `config.cleanup`, `config.voiceReplies`, `config.cron`, `config.telegram.botUsername`)
- Modify: `src/platform/db.ts` (migration 6, `TABLES`)
- Test: `tests/config.test.ts`, `tests/storage.test.ts`

**Interfaces:**
- Produces:
  - `config.cleanup.afterMinutes: number`, `config.cleanup.conversationHours: number`
  - `config.voiceReplies.telegram: "when_spoken"|"always"|"never"`, `config.voiceReplies.web: "when_spoken"|"always"`
  - `config.cron.secret?: string`, `config.telegram.botUsername?: string`
- Migration 6, "one Tareekh across web and Telegram":
  ```sql
  CREATE TABLE people (id TEXT PRIMARY KEY, prefers_voice INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
  CREATE TABLE session_links (session_id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, channel TEXT NOT NULL, linked_at TEXT NOT NULL);
  CREATE INDEX session_links_conv ON session_links (conversation_id);
  CREATE TABLE link_codes (code_hash TEXT PRIMARY KEY, kind TEXT NOT NULL, owner_id TEXT NOT NULL, cnr TEXT, expires_at TEXT NOT NULL);
  CREATE TABLE case_file (owner_id TEXT NOT NULL, cnr TEXT NOT NULL, title TEXT NOT NULL, court TEXT, next_date TEXT, last_explanation TEXT, looked_up_at TEXT NOT NULL, PRIMARY KEY (owner_id, cnr));
  CREATE TABLE usage_daily (day TEXT NOT NULL, provider TEXT NOT NULL, capability TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0, units INTEGER NOT NULL DEFAULT 0, last_error TEXT, last_error_at TEXT, PRIMARY KEY (day, provider, capability));
  ```
- `TABLES` gains `people`, `session_links`, `link_codes`, `case_file` and `usage_daily`.

- [ ] **Step 1:** Write the tests.
  - `config.test.ts` "cleanup and voice settings": defaults are `15`, `24`, `when_spoken`, `when_spoken`. `CLEANUP_AFTER_MINUTES=abc` gives 15. `TELEGRAM_VOICE_REPLIES=never` gives `never`.
  - `storage.test.ts`: the migrations list becomes `[1,2,3,4,5,6]`. New test "migration 6 tables exist": select from each of the 5 tables (SQLite and PGlite).
- [ ] **Step 2:** Run `npx vitest run tests/config.test.ts tests/storage.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement as in the Interfaces block.
- [ ] **Step 4:** Run the same command, then `npm run test:pg -- tests/storage.test.ts`. Expected: PASS on both.
- [ ] **Step 5:** Commit "Settings for cleanup and voice replies; tables for linking, case file and usage".

### Task 2: Cleanup

**Files:**
- Create: `src/services/cleanup.ts`
- Modify:
  - `src/core/speech/fixed-phrases.ts`: `clipExpiry` uses `config.cleanup.afterMinutes`, and `AUDIO_KEEP_MS` is removed.
  - `src/services/audio-cleanup.ts`: deleted; its callers use `cleanup`.
  - `src/instrumentation-node.ts`: the sweep runs every 5 minutes.
  - `src/platform/repositories/*`: a purge helper per table where needed.
- Test: `tests/cleanup.test.ts` (replaces `tests/audio-retention.test.ts`, keeping its still-valid cases)

**Interfaces:**
- Produces `cleanup(now?: Date): Promise<Record<string, number>>`. Its keys are `audio`, `photo_readings`, `outbox_deleted`, `outbox_blanked`, `link_codes`, `leases`, `turns`, `sessions` and `usage_daily`.
- Rules (cutoff A = now − `afterMinutes`, cutoff C = now − `conversationHours`):
  - `audio_cache`: `expires_at <= now` (`clipExpiry` = now + afterMinutes for one-off clips; `null` for fixed phrases).
  - `photo_readings`: `created_at < A`.
  - `outbox`:
    - delete rows with status in (`failed`,`cancelled`,`simulated`) and `created_at < A`;
    - delete `sent` rows whose `dedupe_key` doesn't start with `reminder:` or `dayof:`, with `COALESCE(sent_at, created_at) < A`;
    - delete `sent` `reminder:`/`dayof:` rows whose date (the last `:`-separated part of `dedupe_key`, `YYYY-MM-DD`) is before today in IST;
    - blank `text` (set it to `''`) on the remaining `sent` rows with `sent_at < A`.
  - `link_codes`: `expires_at < now`.
  - `leases`: `name LIKE 'tg-%' AND expires_at < now` (use `leases.sweep("tg-")`).
  - `turns`: `created_at < C`. `sessions`: `updated_at < C`.
  - `usage_daily`: `day` older than 90 days.
- Logs counts only.

- [ ] **Step 1:** Write `tests/cleanup.test.ts`.
  - "deletes leftovers after CLEANUP_AFTER_MINUTES and keeps what matters": seed one row of each kind on both sides of each cutoff, with `now = 2026-12-10T10:00:00Z` and the default settings. Assert the exact rows remaining. Pending outbox, active subscription, case, people, session_links and case_file are untouched.
  - **RF4** "a sent reminder survives until its hearing date and still blocks a repeat": a sent `reminder:CNR:tg:1:2026-12-12` row 1 hour old is kept with blank text. `outboxService.subscribe` for the same CNR, contact and date queues nothing new. With `now = 2026-12-13T00:00:00+05:30` the row is deleted.
  - "the clip lifetime follows the setting": `clipExpiry(text, "en", now)` is now + 15 minutes; with the setting at 60, it's now + 60.
  - Carry over the migration-5 test and the fixed-phrase test from `audio-retention.test.ts`.
- [ ] **Step 2:** Run `npx vitest run tests/cleanup.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `cleanup` and the helpers, then delete `audio-retention.test.ts` and `audio-cleanup.ts`.
- [ ] **Step 4:** Run `npx vitest run tests/cleanup.test.ts && npm run test:pg -- tests/cleanup.test.ts`. Expected: PASS.
- [ ] **Step 5:** Commit "Clean up leftovers after 15 minutes and conversations after a day, both settable".

### Task 3: The scheduled tick (cron)

**Files:**
- Create:
  - `src/app/api/cron/tick/route.ts` (GET, `maxDuration = 60`, `dynamic = "force-dynamic"`)
  - `src/services/tick.ts`
  - `scripts/supabase-cron.ts` (`npm run supabase:cron`)
  - `vercel.json`
- Test: `tests/cron-tick.test.ts`

**Interfaces:**
- Produces `tick(now?: Date): Promise<{ sent: number; cleaned: Record<string, number>; watched: boolean; errors: string[] }>`.
  - Runs `outboxService.dispatchDue()`, then `cleanup(now)`, then Case Watch.
  - Case Watch runs only if `leases.acquire("case-watch-tick", "tick-" + crypto.randomUUID(), watchMs)` succeeds, so at most once per `WATCH_INTERVAL_MINUTES`.
  - Each step is in its own try/catch; `errors` holds the step names only.
- Route:
  - 404 `"Not set up"` when `CRON_SECRET` is unset.
  - 401 unless `Authorization: Bearer <CRON_SECRET>` (compared in constant time).
  - Otherwise 200 JSON from `tick`.
- `vercel.json`: `{"crons":[{"path":"/api/cron/tick","schedule":"30 0 * * *"}]}`.
- `scripts/supabase-cron.ts`:
  - Loads `.env`.
  - Needs `DATABASE_URL`, `CRON_SECRET` and an `https` `PUBLIC_BASE_URL` (or `--url`).
  - Runs `create extension if not exists pg_cron; create extension if not exists pg_net;`.
  - Upserts Vault secrets `tareekh_tick_url` and `tareekh_cron_secret` (`vault.update_secret` if one exists, otherwise `vault.create_secret`).
  - Runs `cron.unschedule('tareekh-tick')` if it exists, then `cron.schedule('tareekh-tick','* * * * *', $$ select net.http_get(url := (select decrypted_secret from vault.decrypted_secrets where name='tareekh_tick_url'), headers := jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='tareekh_cron_secret')), timeout_milliseconds := 55000) $$)`.
  - `--remove` unschedules.
  - Prints only the host and the schedule, never the secret.

- [ ] **Step 1:** Write the tests: "404 without CRON_SECRET", "401 with a wrong or missing bearer", "200 sends a due reminder and runs cleanup", "Case Watch runs at most once per interval across two ticks a minute apart" (mock `runCaseWatch`).
- [ ] **Step 2:** Run `npx vitest run tests/cron-tick.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the route, `tick`, the script, `vercel.json` and the `package.json` script.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit "Run reminders, cleanup and Case Watch from a protected tick, called by Supabase every minute".

### Task 4: Telegram messages handled once across servers

**Files:**
- Modify: `src/services/telegram-service.ts`, `src/app/api/telegram/route.ts` (`maxDuration = 60`)
- Test: `tests/telegram.test.ts`

**Interfaces:**
- `firstTime(updateId)` becomes async. It keeps the in-memory set as a fast path, then requires `leases.acquire("tg-update:" + updateId, "tg", afterMinutes * 60_000)`.
- Taps keep 6f18bcd's claim.

- [ ] **Step 1:** Write the test "the same message update reaches two servers and is answered once": clear the in-memory set between the two calls through an exported test hook `forgetSeenUpdates()`. Expect one `sendMessage`.
- [ ] **Step 2:** Run `npx vitest run tests/telegram.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement it.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5:** Commit "Answer each Telegram message once, even across servers".

### Task 5: Speak only when spoken to

**Files:**
- Modify:
  - `src/adapters/index.ts`: `speech.cached(text, lang): Promise<Spoken | null>`, which never synthesizes.
  - `src/services/turn-service.ts`: step 4.
  - `src/services/telegram-service.ts`: `reply()` and preferences.
  - `src/services/outbox-service.ts`: Telegram delivery.
  - `src/platform/repositories/people.ts` (create).
- Create: `src/app/api/v1/speak/route.ts`
- Modify: `src/components/app/voice-app.tsx` (no auto-play for `on_request`; `say()` fetches `/api/v1/speak` first)
- Test: `tests/voice-replies.test.ts`, `tests/telegram.test.ts`

**Interfaces:**
- `TurnResult["speech"]` gains the variant `{ engine: "on_request" }`.
- Rule in step 4, for channels `web` and `telegram`:
  - Speak (synthesize) when `inputKind === "audio"`, or when the channel setting is `always`.
  - Telegram `never` doesn't speak.
  - Otherwise use `speech.cached(...)`, giving `engine: "server"` with `provider: "cache"` on a hit, and `{ engine: "on_request" }` on a miss.
  - `whatsapp` and `voice` are unchanged.
- `people.get(id) / setPrefersVoice(id, boolean) / prefersVoice(id): Promise<boolean>`. Ids are conversation ids (`tg-<chat>`, or the web session id).
- `telegram-service`:
  - After a voice note, call `setPrefersVoice(conv, true)`; after typed text, `false`.
  - `reply()` sends audio only when `result.speech.url` is set. It no longer calls `synthesize`.
- `outboxService.deliver` for `telegram`: synthesize only if the setting is `always`, or it's `when_spoken` and `people.prefersVoice("tg-" + chatIdOf(contact))`.
- `POST /api/v1/speak` with body `{ sessionId, requestId }`:
  - Finds the turn with that `request_id` whose `session_id` is the hash of the session's conversation id. (Before Task 7 that's the session id itself; after Task 7 it's `conversationFor`.)
  - Synthesizes its `reply_text` and returns `{ url }`.
  - 404 when there's no turn; rate-limited per IP with `LIMITS.turnPerIp`.

- [ ] **Step 1:** Write the tests, with a stub TTS provider counting calls:
  - "a typed web message gets text and no paid clip" (`engine: "on_request"`, 0 TTS calls);
  - "a spoken web message gets a clip";
  - "a cached fixed phrase is still spoken for free" (pre-put the greeting clip, typed `/start` reset; the engine is `server` with provider `cache`);
  - "WEB_VOICE_REPLIES=always speaks typed turns";
  - Telegram: "typed text gets text only", "a voice note gets a voice note", "a reminder is spoken only to someone whose last message was a voice note";
  - "speak route makes the clip for that turn and refuses other sessions' turns".
- [ ] **Step 2:** Run `npx vitest run tests/voice-replies.test.ts tests/telegram.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement it, and update the existing tests that assumed a clip for every reply.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Commit "Speak only when spoken to, on the web and in Telegram".

### Task 6: API usage page

**Files:**
- Create:
  - `src/platform/repositories/usage.ts`
  - `src/adapters/usage-checks.ts`
  - `src/services/usage-service.ts`
  - `src/app/console/usage/page.tsx`
- Modify:
  - `src/platform/registry.ts`: `setUsageSink(fn)`, called from `recordSuccess`/`recordFailure`.
  - `src/adapters/index.ts`: registers the sink; `synthesize` adds characters as units.
  - `src/components/console/console-nav.tsx`: adds "API usage".
- Test: `tests/usage.test.ts`

**Interfaces:**
- `usage.count({ provider, capability, ok, error?, units? }, now?)` upserts today's row (UTC day).
- `usage.summary(days: number): Promise<{ provider; capability; calls; failures; units; lastError?; lastErrorAt? }[]>`.
- Each `usage-checks.ts` check takes no arguments and returns `Promise<LiveCheck>`:
  ```ts
  type LiveCheck = { status: "ok" | "low" | "not_set" | "no_api" | "error"; headline: string; lines: string[]; dashboardUrl: string };
  ```
  - `openrouterCheck()` uses `GET https://openrouter.ai/api/v1/key` and shows usage, `limit_remaining` and `is_free_tier`.
  - `elevenlabsCheck()` uses `GET /v1/user/subscription`. On 401 `missing_permissions` it returns `error` with "Turn on the key's User → Read permission to see usage".
  - `twilioCheck()` uses `Balance.json`.
  - `firecrawlCheck()` uses `GET https://api.firecrawl.dev/v1/team/credit-usage`.
  - `telegramCheck()` uses `getWebhookInfo`.
  - `databaseCheck()` uses `pg_database_size` against 500 MB plus the 5 largest tables (Postgres), or the SQLite file size.
  - Sarvam, Wispr, Bhashini and Anthropic return `no_api` with their dashboard URL.
  - Each check has a 5 s timeout.
  - "Low": below 10% left; Twilio balance under 1; database over 80%.
- `usageReport({ fresh }: { fresh?: boolean }): Promise<{ checkedAt; services: { id; name; what; live: LiveCheck; today; week; quota: boolean }[] }>`.
  - Live checks run in parallel and are cached for 60 s unless `fresh`.
  - `quota` is true when the last error matches `/402|insufficient|quota|credit|exceeded/i`.
- The page:
  - a card per service, ordered: Sarvam, ElevenLabs, OpenRouter, Twilio, Telegram, Supabase, then the rest;
  - a badge: OK, Running low, Out of credit?, Can't check, Not set;
  - the live lines, today's and 7 days' calls, failures and characters, and the dashboard link;
  - a "Refresh" link (`?fresh=1`).

- [ ] **Step 1:** Write the tests:
  - "counts each provider call by day";
  - "characters spoken are added for TTS";
  - each check parses a mocked response (`vi.stubGlobal("fetch", …)`) into the right status, including ElevenLabs `missing_permissions`;
  - **RF5** "every check failing or hanging still gives a report within 6 s" (fake timers);
  - "no key value appears anywhere in the report" (`JSON.stringify(report)` doesn't contain the test keys);
  - "quota errors are flagged".
- [ ] **Step 2:** Run `npx vitest run tests/usage.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement it. Usage counting is fire-and-forget: a failure logs and never breaks the call.
- [ ] **Step 4:** Run `npx vitest run tests/usage.test.ts`. Expected: PASS. Then `npm test`.
- [ ] **Step 5:** Commit "A private page showing how much of each API key is used and left".

### Task 7: Linking core and the shared conversation

**Files:**
- Create:
  - `src/platform/repositories/links.ts` (session links and link codes)
  - `src/platform/repositories/case-file.ts`
  - `src/services/link-service.ts`
- Modify: `src/services/turn-service.ts`:
  - resolve the conversation;
  - write to the case file on an answer;
  - on the web, offer a Telegram reminder instead of setting it.
- Modify: `src/core/i18n/phrases.ts`, `phrases-more.ts`: `remindOfferTelegram`.
- Test: `tests/linking.test.ts`

**Interfaces:**
- `links.conversationFor(sessionId): Promise<string>` returns the linked `conversation_id`, or `sessionId`.
- `links.sessionsOf(conversationId): Promise<string[]>` returns the conversation id plus every linked session id.
- `linkCodes.create(kind: "token"|"digits", ownerId, cnr?): Promise<{ code; expiresAt }>`.
- `linkCodes.consume(code, kind): Promise<{ ownerId; cnr? } | null>` is single-use; an expired code gives null.
- `linkCodes.digitsLive(): Promise<boolean>`.
- `linkService.join(webOwnerId: string, telegramConv: string): Promise<void>`, in one transaction:
  1. Move `case_file` rows from webOwnerId to telegramConv, keeping the newer of any duplicate.
  2. Point every session in `sessionsOf(webOwnerId)` at telegramConv (upsert `session_links`, channel `web`).
  3. If the web session row's `updated_at` is newer than telegramConv's, or telegramConv has none, copy the web Session JSON into telegramConv: `id` = telegramConv, `channel` = `telegram`, `phone` = `tg:<chat>`. Otherwise keep the Telegram conversation.
  4. Merge `people.prefers_voice` (true wins).
- `linkService.unlinkWeb(sessionId)` deletes that session's link.
- `linkService.unlinkTelegram(conv)` deletes every link pointing at conv.
- `caseFile.record(ownerId, { cnr, title, court?, nextDate?, explanation? })` and `caseFile.list(ownerId, limit = 5)`, newest first.
- `runTurn`:
  - `const convId = await links.conversationFor(input.sessionId)`. Use `convId` for `sessions.getOrCreate` and everything else.
  - The `answer` case records the case file (title = `"<petitioner> vs <respondent>"`, court name, next date, the explanation text).
  - When `input.channel === "web"` and `session.phone?.startsWith("tg:")`, don't auto-subscribe. Set `remind_offer` and say `p.remindOfferTelegram`. Yes then subscribes with `session.phone` (the existing `remind()` path).

- [ ] **Step 1:** Write `tests/linking.test.ts`:
  - "an unlinked session is its own conversation (no behaviour change)";
  - "a token works once and not after 10 minutes";
  - "joining moves the case file and the web conversation, keeping the Telegram contact";
  - "the newer side's conversation wins";
  - "after linking, a web 'yes' to a case can finish a confirmation started in Telegram";
  - "a linked web answer offers a Telegram reminder and sets it on yes; Telegram still sets it automatically";
  - **RF1** "cleanup deleting the Telegram session row keeps the link and case file; the next web turn reaches the same conversation";
  - **RF2** "after unlinkWeb the browser starts a fresh conversation and can't see the Telegram case file".
- [ ] **Step 2:** Run `npx vitest run tests/linking.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement it, adding `remindOfferTelegram` in all ten languages.
- [ ] **Step 4:** Run `npx vitest run tests/linking.test.ts && npm run test:pg -- tests/linking.test.ts && npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "Link a browser to a Telegram chat: one conversation, one case file".

### Task 8: Linking from both sides (routes and bot commands)

**Files:**
- Create: `src/app/api/v1/link/route.ts` (POST, GET, DELETE), `src/app/api/v1/link/claim/route.ts` (POST)
- Modify:
  - `src/services/telegram-service.ts`: `/start <token>`, `/link`, `/unlink`, 6 digits.
  - `scripts/telegram-webhook.mjs`: menu with `link`, `unlink`, `history`.
  - phrases: `linked`, `linkHere(url)`, `unlinked`, `codeBad`.
- Test: `tests/link-routes.test.ts`, `tests/telegram.test.ts`

**Interfaces:**
- `POST /api/v1/link` with `{ sessionId, cnr? }` returns `{ token, digits, botUrl: "https://t.me/<bot>?start=<token>", bot, expiresAt }`. Rate-limited by `LIMITS.turnPerSession`.
- `GET /api/v1/link?sessionId=` returns `{ linked: boolean, bot?: string }`.
- `DELETE /api/v1/link` with `{ sessionId }` returns `{ linked: false }`.
- `POST /api/v1/link/claim` with `{ sessionId, token }`:
  - token kind `token`, made by the bot's `/link` with owner = the Telegram conv;
  - calls `join(conversationFor(sessionId), owner)`;
  - returns `{ linked: true, cnr? }`; 410 on a bad or used token.
- The bot username comes from `config.telegram.botUsername`, or `telegram.getMe()` cached for the process.
- Bot behaviour:
  - `/start <token>` consumes the token and calls `join(owner, "tg-<chat>")`. It replies `p.linked`, then, if the token carried a cnr, runs a turn `{ action: "choose", choice: cnr }` and sends that reply.
  - A bad token gets `p.codeBad`.
  - Exactly `^\d{6}$` (or `/link 123456`):
    - when `linkCodes.digitsLive()` and `take("tg-digits:"+chat, {capacity:5, perMinute:0.5})` allow it, it's tried as a code;
    - on failure, `p.codeBad`;
    - **RF3**: when no digits code is live, the text goes on to `runTurn` unchanged.
  - `/link` creates a token (owner `tg-<chat>`, cnr = `session.lastCnr`) and replies `p.linkHere(PUBLIC_BASE_URL + "/?link=" + token)`.
  - `/unlink` calls `unlinkTelegram` and replies `p.unlinked`.

- [ ] **Step 1:** Write the tests for each route (status codes, single use, rate limit) and each bot command, including **RF3**. The bot reply after `/start <token>` contains the case's next date.
- [ ] **Step 2:** Run `npx vitest run tests/link-routes.test.ts tests/telegram.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement it, with the strings in ten languages.
- [ ] **Step 4:** Run the same command, then `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "Link from the app with a tap or a 6-digit code, or from the bot with /link".

### Task 9: Older chats

**Files:**
- Modify:
  - `src/core/domain/types.ts`: `Intent` gains `"history"`.
  - `src/core/nlu/rules.ts`: history phrasings in all ten languages, plus `/history` and `/mycases`.
  - `src/core/dialogue/policy.ts`: `{ do: "history" }`.
  - `src/services/turn-service.ts`: the execute case.
  - the LLM understanding prompt's intent list;
  - phrases: `historyList(n)`, `historyEmpty`.
- Create: `src/app/api/v1/history/route.ts` (GET), `src/app/api/v1/cases/mine/route.ts` (GET)
- Test: `tests/history.test.ts`

**Interfaces:**
- The `history` execute case:
  - `caseFile.list(convId, 5)`;
  - empty: say `historyEmpty`;
  - otherwise `stage = "choose"`, `candidates` = their cnrs, `options` = `{ cnr, label: "<title> · <court> · next <date>" }`, text `p.historyList(n)`.
  - Picking one goes through the existing choose path.
- `GET /api/v1/history?sessionId=` returns `{ messages: { at; channel; who: "you" | "tareekh"; text }[] }`:
  - the turns whose `session_id` is in `sessionsOf(conv)` hashed, within the retention window, oldest first, at most 60;
  - transcript first (`you`, skipping `[action]` placeholders), then the reply.
- `GET /api/v1/cases/mine?sessionId=` returns `{ cases: CaseFileEntry[] }`.
- Rules match, for example: "my old cases", "my cases", "what did you tell me last time", "previous case", "pichla case", "purane case", "मेरे केस", "पिछली बार क्या बताया", "आधीचे केस", "என் வழக்குகள்", "నా కేసులు", "મારા કેસ", "ನನ್ನ ಪ್ರಕರಣಗಳು", "എന്റെ കേസുകൾ", "ਮੇਰੇ ਕੇਸ", "আমার মামলা". They're checked after `provide_cnr` and before advice. Confidence is 0.9.

- [ ] **Step 1:** Write the tests:
  - "'my old cases' lists the case file newest first, as options";
  - "picking one answers for that case";
  - "an empty case file says so";
  - "Hindi and Tamil phrasings are understood";
  - "'my case is in Patna' is not a history request";
  - "history route returns both channels' turns for a linked browser only";
  - "cases/mine returns the case file".
- [ ] **Step 2:** Run `npx vitest run tests/history.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement it.
- [ ] **Step 4:** Run the same command, then `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "Ask for your older cases in the app or the bot".

### Task 10: Web app: Continue on Telegram, shared history, My cases

**Files:**
- Create: `src/components/app/telegram-link.tsx`
- Modify:
  - `src/components/app/voice-app.tsx`: `?link=` claim; history on open and on focus when linked; Listen for `on_request`.
  - `src/components/app/case-actions.tsx`: renders `<TelegramLink cnr=…>`; the Remind form gets "Remind me on Telegram" when linked.
  - `src/components/app/my-cases.tsx`: uses the server list when linked.
  - `src/core/i18n/ui.ts`, `ui-more.ts`: `tgContinue`, `tgLinked`, `tgDisconnect`, `tgCode(bot)`, `tgCodeHint`, `remindTelegram`.
  - `src/app/api/v1/cases/[cnr]/subscribe/route.ts`: optional `sessionId` → Telegram contact.
  - `package.json`: add `qrcode-generator`.
- Test: `e2e/telegram-link.spec.ts`, `e2e/mobile.spec.ts` (320 px pages include a linked and an unlinked case page)

**Interfaces:**
- `<TelegramLink cnr?: string lang: Lang />`:
  - unlinked: a "Continue on Telegram" link to `botUrl` (`target=_blank`, `rel=noopener`);
  - at ≥640 px, an inline SVG QR of `botUrl`;
  - the line "Or send this code to @bot: 123 456" (expires in 10 minutes; a new code each open);
  - linked: "Linked to Telegram ✓ · Disconnect".
- The QR is built in the browser with `qrcode-generator` (no network).

- [ ] **Step 1:** Write the Playwright tests, with route mocking for the `/api/v1/link*` calls where the bot isn't configured:
  - "case page shows Continue on Telegram with a 6-digit code";
  - "linked state shows Disconnect and it unlinks";
  - "`?link=` claims and the address bar is cleaned";
  - "a typed message shows a Listen button and plays nothing by itself";
  - plus 320 px no-overflow for the new control.
- [ ] **Step 2:** Run `npx playwright test e2e/telegram-link.spec.ts` (with `DATABASE_URL=` and paid voice off). Expected: FAIL.
- [ ] **Step 3:** Implement it.
- [ ] **Step 4:** Run `npx playwright test`. Expected: all pass. Save screenshots to `.playwright-mcp/telegram-sync/`: case page unlinked and linked, the code, phone 360 px, the usage page.
- [ ] **Step 5:** Commit "Continue on Telegram from the app, and see one shared history".

### Task 11: Live smoke test, docs and settings

**Files:**
- Create: `scripts/smoke-live.ts` (`npm run smoke:live -- <base-url>`)
- Modify: `README.md` (Telegram + web, cleanup, cron, usage page, Vercel settings list), `.env.example`
- Test: run against a local `next start` with the Telegram API mocked by `TELEGRAM_API_BASE`

  The script needs a test seam: `telegram.ts` reads `process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org"`.

**Interfaces:**
- The script:
  - reads `.env`;
  - computes the webhook secret exactly as `scripts/telegram-webhook.mjs` does;
  - posts updates with random large `update_id`s to `<base>/api/telegram` for `SMOKE_TELEGRAM_CHAT_ID`: `/start`, the sample CNR `BRPT010012342023`, then `my old cases`;
  - polls the `turns` table (by the hash of `tg-<chat>`) until all three appear (30 s timeout);
  - calls `<base>/api/cron/tick` with `CRON_SECRET` and expects 200;
  - prints one line per step, ✓ or ✗;
  - prints no secret or URL credentials.

- [ ] **Step 1:** Run it locally against `next start` with a mocked Telegram base. Expected: all ✓.
- [ ] **Step 2:** Update the README and `.env.example`.
- [ ] **Step 3:** Run the full gate: `npx tsc --noEmit && npx eslint . --quiet && npm test && npm run test:pg && npx next build && npx playwright test`. Expected: all green.
- [ ] **Step 4:** Commit "Live smoke test for the bot and the tick; document the new settings".

### Task 12: Add a case by photo or description (G11; build after Task 9, before Task 10)

**Files:**
- Modify:
  - `src/platform/db.ts`: migration 6's `case_file` gets `source TEXT NOT NULL DEFAULT 'court'` and `purpose TEXT`.
  - `src/platform/repositories/case-file.ts`: `record` accepts `source` and `purpose`.
  - `src/services/turn-service.ts`: the not-found paths for a photo and for a resolve or CNR lookup.
  - `src/core/nlu/parties.ts` (create): `partiesFrom(text): { petitioner; respondent } | null`, splitting on vs, v/s, versus, बनाम, विरुद्ध and the other scripts' words.
  - phrases: `savedFromPaper(title, court, date?)`, `savedFromWords(title, court?)`, `needMoreToSave`, and `savedCaseRecap(title, court, date?)` for picking a saved entry.
- Test: `tests/add-case.test.ts`

**Interfaces:**
- When a photo reading has no matching record but has a valid CNR or both parties: `caseFile.record(convId, { cnr: reading.cnr || "PAPER-" + sha1(parties+court).slice(0,10), title, court, nextDate: reading.nextDate, purpose: reading.purpose, source: "paper" })`.
  - The reply is `savedFromPaper(...)`.
  - If `nextDate` is in the future, it adds the reminder offer (stage `remind_offer` with `session.lastCnr` = that id), or, on Telegram, sets it automatically like other answers.
  - The reminder goes through `outbox.enqueue` with a text built from the entry, with dedupe key `reminder:<id>:<contact>:<date>`.
- A description that `resolve` can't match, or a valid CNR not found: if `partiesFrom(text)` or the understanding slots give both parties, or the CNR is valid, record it with `source: "said"` and say `savedFromWords`. Otherwise say `needMoreToSave` (this replaces the first plain not-found; the volunteer offer after two misses stays).
- History options label `paper`/`said` entries with "(from your paper)" or "(as you told me)". Choosing a non-court entry says `savedCaseRecap`, and with a valid CNR it first retries the court lookup.

- [ ] **Step 1:** Write the tests:
  - "a photo of a paper whose case isn't in the records is saved from the paper and listed in my cases";
  - "a typed 'A vs B, Gaya civil court' not found is saved as told";
  - "a CNR not found is saved and looked up again next time";
  - "too little to go on asks for both names or a photo, and saves nothing";
  - "a future date on the paper gets a reminder on Telegram";
  - `partiesFrom` cases in Hindi and English.
- [ ] **Step 2:** Run `npx vitest run tests/add-case.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement it.
- [ ] **Step 4:** Run `npx vitest run tests/add-case.test.ts && npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "Add a case from a photo or a description, even before the court records have it".

