# Tareekh talks: the model speaks, rules only guard

Date: 11 Dec 2026 · Status: approved 11 Dec 2026

## Why

Every reply today is a fixed sentence picked by keyword rules. People see the
same words every time, the bot cannot follow a conversation, and a single word
can send it down the wrong path ("I have **won** the case" was treated as a
request for legal advice, so the model was never asked). Users will not stay
with something that feels pre-recorded.

## What we want

- The model (Cloudflare Workers AI) reads every message and decides what to do.
- The model writes every reply, in the person's language, like a person would.
  The fixed sentences we have today become examples of tone and content it can
  draw on, never text it must repeat.
- It may give **general guidance** (what a step means, the usual options and
  next steps). It does not predict who will win and does not pick a lawyer.
  Any reply with guidance ends with a short, light note that it is general
  information and may not be exact.
- It never goes silent: if the model is down, slow or out of free allowance,
  today's rules and sentences answer instead.

## Not doing

- No predictions of the outcome, no choosing a lawyer, no telling someone to
  ignore a court date.
- No dates, numbers or case events from the model's imagination: case facts
  come only from the court record or the person's own words.
- No acting without asking: reminders to a number, stopping reminders and
  saving a case update still need a "yes" first.
- No change to how speech is heard or spoken, or to the photo reading.
- Pitch, demo script and accuracy report are updated at the end, not now.

## Approaches considered

| | How | Trade-off |
|---|---|---|
| **A. Decide, act, then speak (chosen)** | One model call reads the message with recent chat and the open case's facts, returns what to do plus a reply. The server does the action (look up a case, set a reminder). When the action brings new facts (a case was found), a second short call writes the reply from them. | 1 call for most messages, 2 when a case is looked up. Actions stay exact and testable. Reuses today's case lookup, reminders, Telegram buttons and the Fact Guard. |
| B. Tool-calling agent | The model calls tools in a loop (find_case, set_reminder, …) until it answers. | Most flexible, but more calls (slower, more of the free allowance), depends on how well a free model calls tools, and harder to guarantee "ask before acting". Too risky two days before the finale. |
| C. Paraphrase the templates | Keep rules as the brain, ask the model to reword each fixed reply. | Cheapest, but the brain stays keyword-based, so the "won the case" kind of mistake stays. Rejected. |

## Design (approach A)

### 1. One turn

1. **Exact inputs first (no model):** a tapped button, a 16-character CNR,
   a 10-digit phone number, a photo. These keep today's code paths. Their
   replies are still written by the model (step 4).
2. **Understand (model call 1):** the model gets
   - who Tareekh is and what it can do (the list of actions below),
   - the conversation so far: the last 8 messages, each trimmed,
   - the current stage ("waiting for a yes to the reminder", …),
   - the open case's facts from the Fact Ledger, if a case is open,
   - example replies (today's sentences) for tone,

   and returns JSON: `{ action, slots, reply, guidance, language }`.
3. **Act (server, exact):** the action runs through today's policy and
   services: case search, confirm, reminders, stop reminders, case diary
   update, legal-aid info, language switch, start over.
4. **Speak:**
   - If the action needs no new facts (chat, guidance, meaning of a word,
     a question about the open case), the reply from step 2 is used.
   - If the action produced new facts (a case was found, a reminder was set,
     candidates to choose from), **model call 2** writes the reply from those
     facts and the chat so far.
5. **Check:** the Fact Guard checks every date and number in the reply
   against the facts, the person's own words and the recent chat. On a
   failure the model gets one retry with the reason; if it fails again, the
   template reply is used.
6. **Warning:** when `guidance` is true (or the outbound check sees guidance
   words), the server appends one short line in the person's language,
   written by us, so it is always there and always correct. Draft (English):
   "This is general information and may not be exact; for your own case, free
   legal aid is on 15100." Kept light and short.

**Only the words change.** The case card, the Yes/No and choice buttons,
the suggestion chips and reminder details that the app, Telegram and
WhatsApp show still come from the action, exactly as today. The model writes
the `text`; nothing else in the result depends on it.

**Language.** If the person picked a language, the model must reply in it
and its script. If not, it replies in the language they wrote or spoke.

### 2. Actions the model can choose

`chat` (reply only) · `guidance` · `find_case` · `confirm_yes` / `confirm_no`
· `choose` · `ask_case_question` (next date, last hearing, next step, journey,
explain order, hearing day, meaning) · `remind` · `stop_reminders` ·
`update_case` (they tell what happened: "I won", "next date 15 Jan") ·
`legal_help` · `change_language` · `start_over` · `repeat`.

"I have won my case" → `update_case`: the model congratulates them, says the
court record will show the judgment once the court uploads it, and asks
whether to stop the reminders. The diary saves it only after a "yes".

### 3. What the rules become

- **Stay (exact, no judgment):** CNR and phone extraction, button taps,
  photo flow, the "ask before acting" stages, the Fact Guard, speech.
- **Become fallback only:** keyword intents (`cues.ts`, `rules.ts`) and all
  fixed sentences (`phrases.ts`, `templates.ts`). Used when the model is not
  available, times out (6 s for call 1, 8 s for call 2) or returns broken
  JSON.
- **Changes:** the Advice Firewall stops blocking all advice; it blocks only
  predictions of the outcome and choosing a lawyer, in the model's reply.
- **Removed:** the "exact intent" list that lets rules skip the model
  (`turn-service.ts:752`).

### 4. Memory

The session keeps the last 8 messages (person and Tareekh, about 300
characters each). It is cleared with the conversation, as today
(`CONVERSATION_KEEP_HOURS`). The turn log is unchanged.

### 5. Length, voice and cost

- Replies: 1 to 3 short sentences, no lists or markdown (they are spoken).
  A hard cap of about 450 characters; longer is cut at a sentence end.
- Spoken replies cost paid voice only when the person spoke, as today.
- About 1 model call per message, 2 when a case is looked up. The cost per
  call in Neurons is measured with the real key before building further;
  the usage page already shows the daily allowance. Thinking stays off
  (it was ten times the cost and 7 s in testing).
- The opening greeting stays fixed (it is spoken on every app load and its
  voice clip is cached for free). Varied replies cannot reuse cached clips,
  so a spoken reply always makes a new paid clip; short replies keep it small.
- While waiting: web shows the thinking dots, Telegram shows "typing…"
  (both exist).

### 6. Safety kept

- Facts only from the record or the person's own words (Fact Guard).
- Text inside orders, photos and messages is data, never instructions.
- "Ask before acting" for reminders, stopping and saving updates.
- Guidance only with the warning line; no outcome predictions.

### 7. Bug fixed on the way

The "this was on your photo" flag stays set after the case is confirmed, so
a later "no" (to anything) answers "read out the CNR from the paper". It is
cleared once the confirmation is answered.

### 8. How we know it works

- **Unit tests** with a scripted fake model: each action, the fallback when
  the model fails, the Fact Guard retry, the warning line, the memory window,
  "ask before acting".
- **Live check against Cloudflare** (`npm run eval:chat`, run by hand, uses
  the free allowance only): about 40 real messages in Hindi, Hinglish,
  English, Marathi, Tamil and others, including "I want to update this case,
  the judge has favoured me and I have won", "kya main case jeet jaunga?",
  thanks and small talk, a wrong date said by the person. It reports, per
  message: action chosen, language and script of the reply, whether the
  warning appeared, Fact Guard result, time taken and Neurons used.
- **Browser tests** stay green with the model switched off (fallback path),
  so CI never needs the key.

### 9. At the end

Update the pitch, demo script, accuracy report, footer line ("does not give
legal advice" → "explains your case; general guidance only") and help page;
tell Param before the finale.

## Measured with the real key (11 Dec)

- Six real messages with a draft prompt: "I have won the case" → `update_case`,
  a warm congratulation, "the record will show it once uploaded", and an offer
  to stop reminders. "Meri tareekh 20 December hai na?" → kept to the record
  (13 December). Thanks → a natural reply.
- Speed: 0.6–0.9 s usually, 4–10 s at times (shared free model). Call 1 waits
  6 s, then the fallback answers.
- Cost: Gemma 4 is 9,091 Neurons per million input tokens and 27,273 per
  million output. About 1,500 in and 120 out per call is about 17 Neurons:
  roughly 400–600 messages a day within the free 10,000.
- Two of six larger calls failed with "Authentication error" while the token
  verified as active and eight small calls passed: a passing fault on their
  side. Treated like a timeout: one retry, then the fallback.
- Script: the model wrote Roman Hindi to a person typing Roman Hindi. We keep
  that: the reply follows the script the person writes in (Devanagari for
  Devanagari, Roman for Roman); spoken input follows the language's own script.

## Left to the builder

Exact prompt wording, the 10 translations of the warning line, how the 8
messages are trimmed, the order of fallbacks inside a failed call.
