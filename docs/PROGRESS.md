# Tareekh rebuild — progress log

Source of truth for the phased rebuild. Each loop iteration reads this file, continues from the first unchecked item, and appends to the log at the bottom.

Architecture: see `docs/ARCHITECTURE.md`. Hackathon rules: public repo, `docker compose up` → app on :3000 with **no keys and no .env**, `.env.example`, ≥300 lines own code; demo video ≤3 min; pitch deck PDF (problem/solution, users, dependencies + what if they get costly/stop, launch plan); live link optional. Deadline 30 Nov 2026, 11:59 pm.

## Phases

### Phase 0 — Plan
- [x] Read existing prototype, restore missing `src/server/data` files locally
- [x] Architecture + moat + review pass (`docs/ARCHITECTURE.md`)

### Phase 1 — Platform foundation
- [x] Fix `.gitignore` (`/data/` only at root)
- [x] `platform/config.ts` (zod env, key status), `logger.ts` (JSON, request id, redaction, ring buffer), `errors.ts` (codes, localized messages), `rate-limit.ts`
- [x] `platform/db.ts` (node:sqlite, WAL, migrations) + repositories
- [x] `platform/registry.ts` (ladders, circuit breakers, health)

### Phase 2 — Core domain (pure, tested)
- [x] domain types, languages + phrases (hi, en, bn, ta, mr)
- [x] lexicon (stages, aliases, explanations) + journeys
- [x] gazetteer + CNR parse/decode + spoken-CNR normalizer
- [x] phonetic resolver + slot confidence
- [x] rule NLU (intents in 5 languages) + merge
- [x] dialogue policy (pure state machine)
- [x] grounding: ledger, templates, fact guard, advice firewall; speech formatting
- [x] sample dataset (8 fictional cases, relative dates, local-script names)
- [x] unit tests for all of the above

### Phase 3 — Adapters (key-optional)
- [x] STT: wispr, elevenlabs, sarvam
- [x] TTS: elevenlabs, sarvam (+ cache)
- [x] LLM: anthropic (understand, read notice, compose with fact ids)
- [x] Courts: ecourts-http, firecrawl (Alexandria CNR), sample
- [x] Messaging: twilio WhatsApp + voice; audio ffmpeg

### Phase 4 — Services + API
- [x] turn-service, case-service, watch-service, outbox-service, assist-service
- [x] API v1 routes with validation, envelope, request id, rate limit
- [x] Twilio webhooks rewired to the turn service
- [x] instrumentation loops (outbox, watch) with claim-before-send

### Phase 5 — UI (frontend-design)
- [x] design system (tokens, type, components)
- [x] litigant app: talk screen, confirm card, answer card + journey, follow-ups, my cases, case page, legal help
- [x] how-it-works page (moat + live ladder)
- [x] console: overview, cases, case detail, outbox, assist, conversations, system (health + logs)
- [x] error / not-found / loading states, offline banner

### Phase 6 — Ship
- [x] typecheck, tests, `next build`
- [x] Docker build + run with no .env, healthcheck
- [x] README, `.env.example`

### Phase 7 — Docs
- [x] architecture diagram (SVG) + architecture PDF
- [x] pitch deck draft (PDF)

### Phase 8 — QA polish
- [x] Playwright walkthrough desktop + mobile, fix issues

## Log
- 2026-11-28: Phase 0 done. Cloned repo, found `src/server/data` missing (gitignored), restored from first commit, app runs. Wrote ARCHITECTURE.md with moat (Resolver, Lexicon+Journey, Grounded Speech, Case Watch, Resilience Ladder, Saathi Console) and review pass. Verified node:sqlite works inside Next 16 routes.
- 2026-11-28: Phases 1–3 done and most of 4. Platform (config, logger w/ redaction + ring buffer, errors, rate limit, node:sqlite + migrations, repositories, provider registry with circuit breakers). Core (types, 5-language phrases + UI labels, Legal Lexicon with 26 stages x 5 languages, 6 journeys, gazetteer, spoken-CNR decoder, phonetic cross-script resolver, rule NLU + merge, pure dialogue policy, ledger/templates/fact guard/advice firewall). Adapters (Wispr, Sarvam, ElevenLabs STT/TTS; Claude; ecourts-http, Firecrawl eCourts CNR, sample; Twilio). Services (turn, case, outbox, watch, case-card). 33 tests passing (tests/core.test.ts, tests/turn.test.ts). Next: API v1 routes, instrumentation, Twilio webhooks, delete old src/server + src/lib + old components, then UI.
- 2026-11-28: Phases 4–5 done, 6–7 mostly. API v1 (turn, greet, status, cases, subscribe, health, audio, console/*, twilio/*), instrumentation-node boot (db + outbox + Case Watch loops). UI redesigned (frontend-design): Anek multi-script type, court-paper palette (paper/ink/stamp blue/tareekh red/docket khaki/seal green), calendar-leaf date hero, journey stepper, docket strip for court words, provenance stamp; pages: /, /case/[cnr] (with "Why Tareekh says this" fact table), /cases, /help, /how-it-works (live ladder), /console (overview, cases, outbox, conversations, assist, system+logs), error/not-found. README + .env.example rewritten. docs/architecture.svg + docs/Tareekh-Architecture.pdf (from docs/pdf/architecture.html via headless Chrome). Docker build in progress. Remaining: verify Docker run with no .env, pitch deck PDF, Playwright mobile QA, polish.
- 2026-11-28: Docker image built (node 24, ffmpeg, HEALTHCHECK) and run with NO .env on :3100 — health/home/console/how-it-works/case pages 200, full Hindi/English conversation works, JSON logs. Pitch deck PDF (docs/Tareekh-Pitch-Deck.pdf, 8 slides: problem, solution, moat, users, dependencies + if costly/stops, launch plan, what works). Mobile QA: fixed header overflow, grid overflow, inline case file on phones, scrolling language chips. 33 tests pass, typecheck clean.
  NEXT (iteration 2): code review pass on services/turn-service + adapters; API route tests (turn route validation + error envelope); WhatsApp webhook simulated test (TWILIO_VALIDATE_SIGNATURE=false); keyboard/focus/a11y check; README screenshots in docs/img; final Docker rebuild; summary for the user (push needs `gh auth login`).
- Security review fix: console write actions require CONSOLE_PASSWORD once Twilio delivery is configured (read-only demo mode stays open for judges).
- 2026-11-28 (iteration 2): tests/api.test.ts added (turn validation + error envelope + request id, status hides keys, case 404 envelope, WhatsApp webhook signature rejection + simulated turn). 40/40 tests pass. Docker image rebuilt; all pages 200 with no .env. All phases complete.
  Left for the team: push to GitHub (`gh auth login`), add real keys to .env to try live services, record the demo video, optionally deploy for a live link.
- 2026-11-28 (iteration 3): hands-free mic re-opens after read-back questions too (yes/no by voice), taps supersede an open mic; README screenshots (docs/img); docs/DEMO-SCRIPT.md for the 3-minute video.
- 2026-11-29: Committed the rebuild on branch `rebuild` and pushed to GitHub (main untouched). Fresh clone verified to contain everything Docker needs; only build artifacts are ignored. To submit: merge `rebuild` into `main`.
- 2026-11-29: Security review fixes: trusted client IP (rightmost X-Forwarded-For) + global login cap; per-phone and per-case limits on reminder sign-up; public status/how-it-works hide provider errors and counters (errors also redacted); Secure console cookie on https. Known open item: confirm reminder numbers by OTP before sending (needs Twilio).
