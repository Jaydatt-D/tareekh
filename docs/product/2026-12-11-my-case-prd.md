# My case, in my hands: PRD

Status: building · Written 11 Dec 2026 · Demo 13 Dec 2026

## Problem statement

A litigant who uses Tareekh to follow their case cannot make Tareekh reflect what they know. The court record (eCourts or our sample data) is treated as the only truth: when they say "the judge gave the judgment, we won", or "my date moved to 5 January", Tareekh saves a note and keeps reading out the old court date, keeps the reminder on it, and never closes the case. A person whose case is not in the records we can reach cannot add it at all: it becomes a line in "My cases" that cannot be opened, updated or explained. eCourts lags the courtroom by days or weeks, so the person usually knows first. A tracker that overrules its own user is worse than the government app it is meant to improve on.

## Goals

1. A person can make their case show what they know, in one message or one form, and every surface agrees: the chat, the case page, the spoken summary, My cases and the reminders.
2. A person can move their case freely: the next date earlier or later, the stage forward or back, "no next date yet", "the case is decided" (and reopen it).
3. A person can add any case to Tareekh, from a photo of a court paper or by typing it, and use everything Tareekh offers on it.
4. Advice stays honest without cluttering replies: the general-advice note sits under the reply as a small footnote.

## Non-goals

- **Verifying what the person says.** No checks against the court; there is no benefit in lying to your own tracker. We show the court record beside it when it differs.
- **Sharing a person's own case with others.** A case added by a person is private to them (their device and linked Telegram). Others looking up the same CNR get the court record.
- **Editing the court's own entries.** The person adds their own entries for any day (which take effect), but the court's words stay as the court wrote them.
- **Multi-page PDFs and document storage.** One photo of one paper is read into the form; the photo itself is not kept.
- **An undo history.** Delete or edit an update instead.

## Principle

**Newest information wins, whoever it comes from, and both are shown.** The person's latest update counts unless the court record has a hearing dated after it (the court has caught up). When the two differ, a quiet line says what the court record shows. Nothing is blocked.

## User stories

Litigant (the person whose case it is):
- As a litigant, I want to tell Tareekh "the judgment came, we won" so that my case shows as decided and reminders stop.
- As a litigant, I want to say "my date moved to 5 January" (earlier or later than before) so that Tareekh tells me and my family the right date.
- As a litigant, I want to set the stage my case is really at, even if it went back a step, so that the explanation and advice fit.
- As a litigant, I want to say "there is no next date yet" so that Tareekh stops showing an old one.
- As a litigant whose case Tareekh cannot find, I want to photograph my court paper (or type the details) so that I can track and ask about my case like any other.
- As a litigant, I want to fix or delete an update I got wrong.
- As a litigant, I want advice that takes my updates into account, with the "general advice" note kept small.

Family member: as a son reminding his father, I want the reminder on the date my father told Tareekh, not on an out-of-date court date.

## Requirements

### P0: must have

1. **One view of the case for each person.** Answers, explanations, the language model's facts, the case card, the case page summary, My cases and reminders all use the case as the person knows it: the court record (or their own case) with their updates applied.
   - Given the court record says 3 Jan and the person told us (today) "decided, we won", when they ask "what is my next date", then Tareekh says the case was decided on that day, as they told us, and shows no next date or reminder.
2. **Free movement.** An update can set: what happened (any stage), the next date (any date after the day it was given), "no next date", or "decided" with how (won, lost, settled, withdrawn, dismissed, other). A later update with a next date or an open stage reopens a decided case.
   - Moving the next date earlier than the court's is accepted and shown.
   - Setting a stage before the current one moves the progress back.
3. **Chat updates understand outcomes.** "Judge passed the judgement in our favour" is read as decided, won; "there is no next date" as no next date; details given over two messages are merged into one update before it is read back.
4. **Edit and delete updates** on the case page; any change re-plans that person's reminders.
5. **Set the stage from the progress bar.** Tapping a step offers "This is where my case is now".
6. **Add my case.** A page and a chat path: photo of a court paper (fields read into the form) or typed. A valid CNR the court records have links to that case (the paper's date becomes the person's update); otherwise a private case is created. It opens, explains, updates and reminds like any other.
7. **Reminders follow the person's date.** Reminders know whose they are; a send-time check does not cancel a reminder that matches the person's date.
8. **Advice footnote.** The general-advice note is taken out of the reply text and shown below the reply as small text with an asterisk. WhatsApp and Telegram get it on its own line; a phone call still speaks it.

### P1: nice to have

- "Undo my last update" in chat.
- My cases shows "Decided" for cases the person closed.

### P2: future

- Sharing a person-added case with a family member's number.
- Several papers per case, kept as documents.
- Flagging to a volunteer when the person and the court disagree for long.

## Success metrics

Leading (first week after the demo):
- Update completion: at least 80% of chats that start an update end with it saved (today: updates are saved but appear not to work).
- Dead ends: under 10% of update chats ask "tell me what happened" twice in a row.
- Cases added by people: at least one in three people whose case was not found add it.

Lagging (first month):
- Reminders sent on a person-set date, and how many people still use the app after their next hearing.

## Open questions

- Legal (non-blocking): wording of the line when the person and the court differ, in all ten languages, for a native-speaker check.
- Data (non-blocking): this adds a `my_cases` table and new columns on `case_diary` and `subscriptions`. They are created automatically when the new version starts, including on the live database.

## Timeline

Build and test on 11 to 12 Dec, demo on 13 Dec. Everything above P0 can follow after the demo.
