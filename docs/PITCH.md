# Finale pitch: 3 minutes live, then questions

India Runs on Voice, Civic track. Bengaluru, Sunday 13 December 2026.
The recorded video follows [DEMO-SCRIPT.md](DEMO-SCRIPT.md); this is for the live stage.

## Morning of the finale

1. **Before 09:00** (the free model allowance reset at 05:30 IST): run `npm run demo:check -- --photo path/to/order.jpg`. Every line should be ✓.
2. Don't test heavily after that. Each photo uses ~20 of the 10,000 free Neurons a day; a spoken message uses 2–3.
3. **10 minutes before going on**, run `npm run demo:check` again. It also warms the site up.
4. Phone: charged, Do Not Disturb on, volume up, Telegram open on the @tareekh_bot chat, `tareekh-eight.vercel.app` open in Chrome, the printed sample order on the table.
5. Have a hotspot ready if the venue Wi-Fi is slow, and the recorded video on the laptop as a backup.
6. If the room is loud, type or tap the sample sentences instead of speaking. The flow is the same.

## The 3 minutes

| Time | Show | Say |
|---|---|---|
| 0:00–0:25 | Nothing: just talk | "Think of someone like Ramesh, who drives an auto in Patna, with a land case six years old. Miss one date, because it was written on an English notice you can't read, and the court can go ahead without you. Five crore cases are pending in India, and for most of the people in them, the date that decides everything is written in a language they don't read." |
| 0:25–0:35 | Home screen | "Tareekh means 'date'. You just ask, by voice, in your language." |
| 0:35–1:10 | Tap the mic | Say: **"Mera Patna civil court mein zameen ka case hai, Ram Prasad versus Shyam Lal."** It reads back the case, and you say **"haan"**. Let the answer play: the next date, what happened last time, what comes next. |
| 1:10–1:40 | Photo | "Most people only have a paper." Photograph the printed order. It reads it in your language: who pays whom, and what not to touch. "It reads every photo twice; if the two readings don't match, it asks for a clearer photo instead of guessing." |
| 1:40–2:00 | Follow-up | Say **"mujhe kya karna chahiye?"** Practical advice for this stage, with 15100 to have a free lawyer check it. "Real advice, never a guess." |
| 2:00–2:25 | Telegram on the phone | Send a voice note in Hindi to @tareekh_bot and show the answer and the reminder button. "No app to install: Telegram, WhatsApp, or a phone call." |
| 2:25–3:00 | Back to the audience | "Every fact comes from the court record. Every action is confirmed: a phone number is read back before we use it. On 240 real-format court orders, it made zero wrong statements. Ten languages, answers in about two seconds, running on free infrastructure. Tareekh: so no one loses their case because they couldn't read the date." |

Only claim "zero wrong statements on 240 orders" once the accuracy work (PR #11) is live. Until then, the figure is 5 wrong on each set of 80.

## Questions the judges may ask

**How do you know it's not wrong?** Facts come straight from the court record; the language model never writes a date or a name. Order explanations come from fixed templates, written by hand for each kind of order, and are tested on 240 labelled orders, with CI blocking any change that makes one wrong. Photos are read twice and compared. Anything that changes data (a reminder, a phone number, stopping reminders) is read back first. When it isn't sure, it says so.

**What about dialects and noisy speech?** Sarvam's speech recognition is built for Indian languages and mixed Hinglish. A strict rule handles exact things like CNRs, phone numbers and yes/no; a free language model on Cloudflare understands loose phrasing ("Tamil mein samjhao na"). If speech fails twice, it offers to read a photo of the paper instead.

**Court websites are days behind. Then what?** The person can tell Tareekh what happened: "aaj gawahi ho gayi, agli tareekh 20 January mili". It reads it back, saves it only after a yes, and the progress bar and timeline move on, marked "from your update". It never changes the court record: if the court record is newer, the court's date stands, and if the two disagree, both dates are shown and said. Spoken facts are still checked against the court record only.

**Can it answer general questions about court?** Six that litigants ask most: why dates keep changing, what happens after a missed date, free legal aid, getting an order copy, Lok Adalat, and appeals. The answers are written by hand in all ten languages; the model only recognises which question was asked. Whether *they* should appeal is advice, so that goes to legal aid.

**Why voice?** Many litigants can't read the English on their own court papers, but everyone can ask a question out loud. Voice also works on a basic phone call, with no smartphone.

**Where does the data come from?** eCourts, the courts' own public system: a CNR is a 16-character number on every court paper. In the demo we use sample cases so the answers are predictable on stage; live lookups go through the same steps.

**What do you store? Privacy?** Conversations are deleted after 24 hours. A phone number is kept only for reminders someone asked for, and "delete my data" removes everything. The database uses encrypted connections with row-level security.

**What does it cost to run?** Understanding and photo reading run on Cloudflare's free tier (10,000 units a day; a photo uses about 20, a spoken message 2–3). Speech recognition and voice are the paid parts (Sarvam, ElevenLabs), and repeated phrases are cached so they are paid for once.

**Who would pay for it, and how does it reach people?** Legal services authorities (NALSA, State LSAs and the 15100 helpline), court help desks, and NGOs that already help litigants, through a number they can hand out. No app download.

**What's next?** Live eCourts for all districts, WhatsApp at scale, and testing with real litigants and legal-aid volunteers.

**What if the internet or an API goes down?** Each service has a fallback, down to working with no keys at all. The app runs end to end from `docker compose up`.

## Before quoting other numbers

- **Understanding:** 91.4% on a blind set of 290 lines in ten languages, rules only (see [ACCURACY.md](ACCURACY.md)).
- **Speed:** a typed CNR answers in under half a second. A Hindi voice note takes ~2 s. A photo takes 5–7 s.
- **Languages:** 10, with all 26 court stages written in each.
