# Telegram + web app as one Tareekh: design

Status: for approval · 10 Dec 2026 · finale demo 13 Dec 2026

## Why

The web app and the Telegram bot should be equal ways in. A litigant uses
whichever works for them: the web app on a phone browser, or the bot by typing
or sending voice notes. Both answer from the same backend and save to the same
Supabase database. Someone who starts on one should be able to continue on the
other. They should also be able to ask either one about their older cases.

The live site (Vercel + Supabase) already answers Telegram messages. Testing it
on 10 Dec found these gaps:

1. **No reminders go out.** Vercel runs only the web part, so nothing sends due
   messages, refreshes tracked cases or deletes old voice clips. A reminder due
   at 17:39 UTC was still pending 45 minutes later.
2. **One "Yes" tap was answered twice.** Already fixed on main by 6f18bcd
   (paramthakkar123): each tap claims its message in the `leases` table and
   the buttons are removed. 6f18bcd also sends a reminder that is already due
   right after the reply. Typed messages and voice notes are still guarded
   against repeats only in one server's memory.
3. **No voice note has been tried live.** Vercel has no ffmpeg, so Telegram's
   OGG/Opus audio goes to Sarvam as it is. This is untested.
4. **The web app never mentions the bot,** and the two cannot share anything.
5. **Every bot reply makes a paid Sarvam voice clip,** even when the person
   typed. Telegram has no voice of its own for bots.
6. **Storage.** Voice clips (~125 kB each) are what grows. The database is 12 MB
   of the 500 MB free plan.

## Goals

- **G1. Background jobs run on the live site.** Due reminders are sent within
  about a minute. Tracked cases are refreshed. Cleanup runs.
- **G2. Automatic cleanup, with times set by settings, not code:**
  - `CLEANUP_AFTER_MINUTES` (default **15**) deletes leftovers: one-off voice
    clips, photo readings, sent and failed outbox messages, and Telegram
    update ids.
  - `CONVERSATION_KEEP_HOURS` (default **24**) deletes conversation turns, and
    chat memory (sessions) that have been silent that long.
  - It always keeps reminder sign-ups, messages not yet sent, case data, the
    case file and links.
- **G3. Speak only when spoken to.** On Telegram, a voice reply goes only to a
  voice note. Typed messages and button taps get text. A reminder is spoken
  only if that person's last message was a voice note. Setting:
  `TELEGRAM_VOICE_REPLIES=when_spoken|always|never` (default `when_spoken`).
  - **The web app follows the same rule** *(user's choice, 10 Dec)*. A mic
    turn gets a spoken reply.
  - A typed message, a tap or a sample chip gets text with a 🔊 **Listen**
    button. The clip is made only when it's tapped, through
    `GET /api/v1/speak?text-id=...`, which synthesizes and caches as now.
  - Fixed phrases such as the greeting are still spoken when a clip is
    already cached, since that's free.
  - Setting: `WEB_VOICE_REPLIES=when_spoken|always` (default `when_spoken`).
- **G4. Each update is handled once,** across servers. Taps already are
  (6f18bcd). Messages get the same database claim, reusing `leases` with the
  prefix `tg-update:` and `leases.sweep` from 6f18bcd, so no new table is
  needed.
- **G5. Link the web app and Telegram (option A, with a code as backup):**
  - The case screen and the home screen show **"Continue on Telegram"**. On a
    wide screen it also shows a QR code. It opens
    `t.me/<bot>?start=<one-time token>`.
  - The bot links that browser to the chat.
  - `/link` in the bot replies with a web link that opens the app already
    linked.
  - Backup: the app shows a **6-digit code**, and the person sends it to the
    bot (`/link 123456` or just the digits).
  - `/unlink` in the bot and "Disconnect Telegram" in the app undo it.
- **G6. Once linked, one conversation.** Web and Telegram read and write the
  same chat memory. You can start confirming a case in the bot and tap "Yes"
  in the app. The web app shows the whole history, Telegram turns included.
  Reminders set on either side reach the Telegram chat.
- **G7. A case file that outlasts cleanup.** Each person keeps a small record
  of every case they looked up: CNR, parties, court, last next date, the last
  explanation, and when. It is kept until cleanup settings say otherwise
  (no expiry for now).
  - "My cases" in the web app reads it from the server when the browser is
    linked. Otherwise it reads the browser's own list, as today.
- **G8. "Look up older chats."** Asking either side ("my old cases", "what did
  you tell me last time", "pichli baar kya bataya", `/history`, `/mycases`)
  lists the case file with tap buttons, newest first. Picking one answers for
  that case, as a normal lookup does.
- **G9. Proven live.** A smoke script sends signed test updates to a
  deployment, using a chat id from a setting, and checks Supabase for each
  turn. A short manual checklist covers what only a phone can do: one real
  voice note, a button tap, opening the link.

- **G10. A private API usage page** *(added by the user, 10 Dec)*. It's
  `/console/usage`, behind the console password, and shows for each service
  how much is used and how much is left, so a key can be topped up or
  replaced in time.
  - **Live balance where the provider offers one** (each checked 10 Dec):
    - OpenRouter: `GET /api/v1/key`, giving usage and `limit_remaining`.
    - ElevenLabs: `GET /v1/user/subscription`, giving characters used and the
      limit. This needs the key's "User: read" permission; without it, the
      page says which permission to turn on.
    - Twilio: `Accounts/{sid}/Balance.json`.
    - Firecrawl: `GET /v1/team/credit-usage`.
    - Telegram: free; it shows webhook health (pending updates, last error).
    - Supabase: database size against the 500 MB free plan, plus the largest
      tables.
  - **Our own count for every provider,** kept in a small `usage_daily`
    table (calls, failures and characters spoken, per day), for 90 days.
    - It's the only source for **Sarvam**, which has no balance API and
      points to its dashboard. The same goes for Wispr, Bhashini and
      Anthropic.
    - It's fed from the one place every provider call is recorded
      (`recordSuccess`/`recordFailure` in the registry).
  - **Warnings:**
    - "Running low" below 10% left, or under 1 unit of Twilio balance.
    - "Out of credit?" when the last error looks like a quota error
      (402, "insufficient", "quota", "credit", "exceeded").
  - Each card links to the provider's dashboard. Key values are never shown.
    Live checks are cached for 60 seconds, and a Refresh link fetches them
    again.

- **G11. Add a case by photo or description** *(added by the user, 10 Dec,
  while unavailable to answer questions, so these are builder's calls)*.
  - A newcomer on Telegram or the web sends a photo of any court paper, or
    says or types what the case is: names, court, CNR, the next date. The
    case is processed and stored, and the conversation carries on as normal.
  - **Found in court records:** exactly as today. It's confirmed, answered,
    and added to the person's case file (G7).
  - **Not found:** if the paper or the words give enough to know the case
    again (a valid CNR, or both parties' names), it's **saved to the case
    file as "from your paper"** (or "from what you said"). The reply says
    plainly that it isn't checked with the court yet. It repeats what was
    understood (parties, court, next date), and offers a reminder if a future
    next date was given.
  - Then: "my cases" lists it, labelled. Picking it repeats what is known.
    "Remind me" works from the saved date. With a valid CNR, the next lookup
    tries the court records again, and a found record replaces the entry.
  - Not enough to go on (no CNR and not both names): ask for what's missing
    ("Tell me both names, or send a photo of a court paper"), never save a
    guess.
  - `case_file` gains `source` (`court` | `paper` | `said`) and `purpose`.
    Migration 6 isn't released yet, so it's changed in place.

## Non-goals

- Accounts, passwords or phone-number login. The web app stays anonymous.
- Showing what someone typed in the web app inside the Telegram chat. A bot
  can't post as the user. Telegram shows its own chat, and `/history` covers
  the rest.
- Linking WhatsApp or phone calls (later, the same way).
- Group chats (still ignored).

## Anti-goals (a failure even if it works)

- Anyone can read another person's cases or chats by guessing or typing
  something: a phone number, a chat id or a short code that never expires.
- Cleanup deletes a reminder sign-up, or a message not yet sent.
- A demo action spends paid voice credit when the person only typed.
- A secret (bot token, cron secret, database URL) appears in a link, log,
  QR code or page.

## Approaches considered

**Linking.**
- **A. One-tap link with a one-time token (chosen),** with a 6-digit code as
  the backup.
- **B. Phone number.** Rejected: the web app can't verify a number without
  paid SMS codes, so anyone could type a stranger's number.
- **C. Typed code only.** Kept as the backup inside A.

**Running background jobs on Vercel** (builder's call is the first; the user
asked to have everything connected):
- **Supabase pg_cron + pg_net (chosen).** Every minute, Supabase calls a
  protected `/api/cron/tick` on the site. It's free, it's in the stack
  already, and it runs every minute.
- **Vercel Cron.** Rejected as the main trigger: on the free Hobby plan it runs
  at most once a day. Kept as a daily safety net in `vercel.json`.
- **External pinger (cron-job.org).** Works, but it's one more account and one
  more place the secret lives.

**Cleanup.** The user chose C: leftovers after 15 minutes, conversations on a
longer timer (24 hours for the demo, to be extended later), and a case file
that stays.

## Design

### Data (migration 6)

- A person is identified by their **conversation id**: the session id of
  their first channel (`tg-<chatId>`, or the browser's `tareekh.session`
  id). *(Plan-time simplification: an unlinked session is its own
  conversation and behaves exactly as today.)*
  - `people (id TEXT PK /* conversation id */, prefers_voice INTEGER NOT NULL DEFAULT 0, updated_at)`.
  - `session_links (session_id TEXT PK, conversation_id TEXT NOT NULL, channel TEXT NOT NULL, linked_at)`
    points a linked browser at the Telegram conversation.
- `link_codes (code_hash TEXT PK, kind TEXT NOT NULL /* token|digits */, owner_id TEXT NOT NULL, cnr TEXT, expires_at TEXT NOT NULL)`.
  - Tokens are 24 random bytes, base64url; digits are 6 random digits.
  - Only a SHA-256 hash is stored.
  - Each code lasts 10 minutes and works once.
  - Digit attempts are rate-limited per chat (5 per 10 minutes).
- `case_file (owner_id TEXT, cnr TEXT, title TEXT, court TEXT, next_date TEXT, last_explanation TEXT, looked_up_at TEXT, PRIMARY KEY (owner_id, cnr))`.
  - Written whenever a turn answers about a case.
- RLS stays on for the new tables, applied as for every table.

**Merging on link** *(builder's call, in answer to the review)*. When web
person W links to Telegram person T:
- W's case file rows move to T. Both browser and chat now point at T.
- **The conversation continues from the web side:** W's chat memory becomes
  T's (stage, the case being viewed, a pending "is this your case?"). The
  Telegram contact is kept on it (`phone = tg:<chat>`), so reminders still
  reach the chat.
  - The exception is a Telegram conversation that was used more recently than
    the web one; then it is kept instead.
- The token remembers the case on screen (`cnr`, optional). After `/start
  <token>` the bot replies: "Linked to the app ✓", then the normal answer for
  that case. Tapping "Continue on Telegram" on a case therefore lands on that
  case's next date in the chat.
- `/link` from the bot works the same way in the other direction. The web app
  opens on the bot's current case.
- W's turns stay in the history, which is read across all of a person's
  session ids.

### Background jobs

- `GET /api/cron/tick`, `maxDuration` 60. It needs
  `Authorization: Bearer <CRON_SECRET>`, and returns 404 if `CRON_SECRET` is
  unset. It runs, each step guarded so one failure doesn't stop the rest:
  1. `outboxService.dispatchDue()`
  2. cleanup
  3. Case Watch, if its lease is free and its interval has passed
- `npm run supabase:cron` (or a README SQL block) sets up `pg_cron` + `pg_net`:
  - a `cron.schedule('tareekh-tick', '* * * * *', ...)` that calls the URL;
  - the secret is read from Supabase Vault and is never in the SQL file.
  - Supabase's docs note that pg_net keeps the decrypted header in
    `net.http_request_queue` until it is sent, where any login role can read
    it. That's acceptable here: only the owner logs in (API access is off).
    The secret also can only trigger the tick, which sends what is already
    due and cleans up, so it should not be reused for anything else.
- `vercel.json` adds a daily cron to the same path as a backup. Vercel's Hobby
  plan allows only daily cron, at a time within the hour (checked in Vercel's
  docs, 10 Dec 2026). Vercel sends `CRON_SECRET` itself.
- The in-process loops stay for `npm start` and Docker (role `all` or
  `worker`).

### Cleanup (`services/cleanup.ts`)

`cleanup(now)` returns counts per table, and logs counts only.

| Deleted | When |
|---|---|
| One-off voice clips | Older than `CLEANUP_AFTER_MINUTES`. This replaces the fixed 24 h; fixed phrases are still kept. |
| `photo_readings` | Older than `CLEANUP_AFTER_MINUTES` |
| `outbox` rows that are `failed`, `cancelled` or `simulated`, and sent rows that are not reminders | Older than `CLEANUP_AFTER_MINUTES` |
| Sent `reminder` and `dayof` rows | Kept until the hearing date they are for has passed, then deleted. Their `dedupe_key` is what stops a repeat lookup from sending the same reminder again. Their text is blanked after `CLEANUP_AFTER_MINUTES`. *(Builder's call, in answer to the review.)* |
| Expired `link_codes`, expired `leases` named `tg-` | Older than `CLEANUP_AFTER_MINUTES` |
| `turns` | Older than `CONVERSATION_KEEP_HOURS` |
| `sessions` (chat memory) | Not updated for `CONVERSATION_KEEP_HOURS`. People, links and case file stay. |

Never deleted: pending outbox rows, active subscriptions, cases and their
snapshots and events, people, links, the case file.

### Telegram changes

- Each message's update id is claimed in `leases` (`tg-update:<id>`, expiry
  `CLEANUP_AFTER_MINUTES`) before anything else is done. Taps keep 6f18bcd's
  claim.
- Voice replies follow `TELEGRAM_VOICE_REPLIES`. `people.prefers_voice` is set
  from the last message: true after a voice note, false after typed text.
  Outbox delivery to Telegram reads it.
- The webhook route sets `maxDuration` 60.
- Commands:
  - `/start <token>` links.
  - `/link`, `/unlink`, `/history`, `/mycases`.
  - A message of exactly 6 digits, when a digit code is live for anyone, is
    tried as a code before being treated as a case number. CNRs are 16
    characters, so they don't clash.
  - These are added to the command menu script.
- `TELEGRAM_BOT_USERNAME` is optional. If it's unset, `getMe` is called once
  and cached.

### Web app changes

- `POST /api/v1/link` (body `sessionId`) returns `{ token, digits, botUrl, expiresAt }`.
- `GET /api/v1/link?sessionId=` returns `{ linked: boolean, channel?: "telegram" }`.
- `DELETE /api/v1/link` unlinks.
- `?link=<token>` on any app URL links this browser to the person who asked
  for it via `/link`, then removes the parameter from the address bar.
- A **"Continue on Telegram"** control in the case-screen actions and on home.
  When linked it reads "Linked to Telegram · Disconnect".
  - The QR code is an inline SVG made in the browser. This is the one new
    dependency, a small QR library.
  - The 6-digit code is shown under it: "Or send this code to @<bot>".
- When linked, the chat view loads recent history (`GET /api/v1/history`) on
  open and when the tab regains focus. History is the person's turns within
  the retention window, both channels, each marked with its channel.
- "My cases" uses `GET /api/v1/cases/mine?sessionId=` when linked.
- **Reminders when linked** *(builder's call)*:
  - In the web chat, the offer becomes "Remind you on Telegram?", and Yes sets
    it on the chat. It still asks; nothing is set silently.
  - On the case screen, the Remind form gets a one-tap "Remind me on Telegram"
    above the phone-number form, which stays for WhatsApp, calls and family.
  - The subscribe route accepts an optional `sessionId` to resolve the
    Telegram contact.
- New strings in all ten languages, following the existing i18n pattern.

### Understanding "older chats"

- New intent `history`. Rules for the common phrasings in all ten languages,
  plus the LLM fallback.
- Reply: up to 5 cases from the case file, newest first, as options. Choosing
  one runs the normal case answer.
- An empty case file gets a clear line: "No earlier cases yet. Tell me the
  names or the case number."

### Settings added (`.env.example`, README, Vercel list)

`CLEANUP_AFTER_MINUTES=15`, `CONVERSATION_KEEP_HOURS=24`,
`TELEGRAM_VOICE_REPLIES=when_spoken`, `WEB_VOICE_REPLIES=when_spoken`, `CRON_SECRET=`,
`TELEGRAM_BOT_USERNAME=`, `SMOKE_TELEGRAM_CHAT_ID=` (smoke script only).

Invalid values fall back to the defaults with a warning, as config does
today.

## Delivery order

All goals ship for the 13 Dec finale *(user's choice)*. They're built in this
order, so that what is essential is live first:
1. Background jobs, cleanup settings, the voice rules and the live voice-note
   test (G1–G4, G9 partly).
2. Linking and the shared conversation (G5, G6).
3. The case file, "older chats" and the web history (G7, G8, the rest of G9).

## Testing

- Unit tests (SQLite and PGlite):
  - cleanup keeps and deletes exactly the rows in the table above;
  - the settings are read;
  - an update id is handled once across two "servers" sharing the database;
  - voice-reply rules;
  - link token and digits: single use, expiry, rate limit, merge behaviour;
  - the history intent in Hindi, English and one more language;
  - the cron route's auth.
- Playwright:
  - the Continue-on-Telegram control appears;
  - the code is shown;
  - linked state and disconnect;
  - no overflow at 320 px.
- `npm run smoke:live -- <base-url>`:
  - sends signed `/start`, a typed CNR, a tap and `/history` to the
    deployment;
  - reads Supabase until each turn appears;
  - calls the cron tick and checks the pending demo reminder was sent;
  - uses no paid voice, because everything it sends is typed.
- Manual on a phone:
  - one voice note in Hindi (one Sarvam STT and one TTS call);
  - link from the web app by QR and by code;
  - ask "my old cases" on the other side.
  - If Sarvam rejects Telegram's OGG on Vercel, add `ffmpeg-static` so the
    existing conversion runs there. This is decided by that one test.

## Left to the builder

File layout inside `services/` and `platform/repositories/`, exact copy in
the ten languages (following the existing tone), the QR library choice (small,
no network calls), batch sizes and logging detail.
