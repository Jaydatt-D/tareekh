# Tareekh (तारीख़)

**Your court case, explained in your own language.** Tareekh is a voice-first companion for Indian litigants. A farmer or daily-wage worker *speaks* about their case in Hindi, Hinglish, Marathi, Bengali, Tamil or another Indian language, or sends a photo of a court notice. Tareekh finds the case, reads it back to confirm, then answers aloud in the same language: the next hearing date, what happened last time and what happens next. It reminds them two days before every hearing. It never gives legal advice: anyone who asks for advice is pointed to free government legal aid.

Built for the **India Runs on Voice** hackathon (Scaler × Wispr Flow). Theme: **Public infrastructure and civic services**.

## Why voice

More than five crore cases are pending in Indian courts, most of them in district courts. Case status is on eCourts, but in English legal language behind a search form. The people who need it most can't read English, and many have never typed in their own script. They *can* talk, and they already send WhatsApp voice notes. With Tareekh, a voice note replaces a middleman's fee or a wasted day's travel to court.

## The core flow

```
"Mera Patna civil court mein zameen ka case hai, umm, Ram Prasad versus Shyam Lal"
        │  Wispr Flow (speech-to-text: removes fillers, keeps self-corrections, handles Hinglish)
        ▼
Understand: Claude (or built-in rules without a key) → CNR, parties, court, intent
        ▼
Read back: "आपने कहा: राम प्रसाद बनाम श्याम लाल, पटना सिविल कोर्ट। सही है?"   ← user says "haan" or taps ✓
        ▼
Look up: eCourts adapter (live) or stored sample record
        ▼
Explain: 3–4 plain sentences in the user's language, explain-only
        ▼
Speak: ElevenLabs voice → played in the app / sent as a WhatsApp voice note
        ▼
Remind: voice reminder 2 days before the hearing (WhatsApp or phone call via Twilio)
```

Three channels share one conversation engine (`src/server/conversation/conversation.ts`):

| Channel | How people use it |
| --- | --- |
| **Web app** (`/`) | One big mic button. It stops by itself when you stop talking and listens again when Tareekh asks a question. Plus a camera button for court notices. No text boxes. |
| **WhatsApp** (Twilio) | Send a voice note (or a photo, or a typed message). The reply comes back as text plus a voice note. Reminders arrive automatically. |
| **Phone call** (Twilio Voice) | Call the number and talk. Works on any basic phone. |

`/dashboard` lists tracked cases, upcoming dates and reminder status (Scheduled / Sent / Failed), with a **Send now** button for demos.

### When things go wrong

| Situation | What Tareekh does |
| --- | --- |
| Background noise, silence | Browser noise suppression and voice-activity detection; an empty or garbled transcript gets "आवाज़ साफ़ नहीं आई, दोबारा बोलिए". After 2 failures it suggests a photo instead. |
| Fillers and self-corrections | Wispr Flow cleans "umm" and "matlab"; "Patna… nahi nahi, Purnia" keeps Purnia. A "no" reply that carries a correction is used directly. |
| Mixed languages | Hinglish stays as spoken; the reply is in the dominant language, keeping words like "date" and "court". The script is detected, and so is Latin-script Hinglish. |
| Accents, misheard names | Fuzzy matching across scripts (राम प्रसाद ≈ Ram Prasad ≈ Ram Prashad); with two close matches it asks "पटना या पूर्णिया?" |
| Partial CNR | It keeps what it heard and asks for the rest; spoken digits ("ek", "double zero", "B for Bombay") are normalised. |
| Advice requests ("kya karun?", "case jeetunga?") | "मैं क़ानूनी सलाह नहीं दे सकता…" plus the legal services helpline 15100 and Tele-Law. |
| Wispr fails on a regional language | The same audio is retried with ElevenLabs Scribe. |
| eCourts down | The stored copy is shown, with a spoken note that it may be out of date. |

## Run it

```bash
docker compose up --build
# open http://localhost:3000
```

No `.env` file or keys are needed to start. **Without keys** the whole flow still works on the five sample cases:

- **Listening:** the browser's own speech recognition (Chrome/Edge). You can also tap a demo line under the mic.
- **Replies:** the browser's own voice.
- **Understanding:** built-in rules.
- **Status:** the footer shows which services say "key not set".

To turn on the real services, copy `.env.example` to `.env` and fill in what you have:

| Variable | Service | What it unlocks |
| --- | --- | --- |
| `WISPR_API_KEY` | [Wispr Flow API](https://api-docs.wisprflow.ai) | Primary speech-to-text (web mic, WhatsApp voice notes, calls) |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | ElevenLabs | Natural Indian-language voice replies; Scribe as backup speech-to-text |
| `ANTHROPIC_API_KEY` | Claude | Understanding messy speech in any Indian language, reading notice photos, plain-language summaries |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `TWILIO_VOICE_FROM` | Twilio | WhatsApp bot, phone line, reminder messages and calls |
| `PUBLIC_BASE_URL` | Your public URL | Twilio needs it to fetch reply audio and to check webhook signatures |
| `ECOURTS_API_URL` | eCourts adapter | Live case data instead of sample records |

### Twilio setup

1. Expose the app publicly (deploy it, or `ngrok http 3000`) and set `PUBLIC_BASE_URL` to that URL.
2. **WhatsApp:** in the Twilio console (Messaging → WhatsApp sandbox, or your sender), set *When a message comes in* to `POST {PUBLIC_BASE_URL}/api/twilio/whatsapp`.
3. **Voice:** on your Twilio number, set *A call comes in* to `POST {PUBLIC_BASE_URL}/api/twilio/voice`.
4. Webhook signatures are verified with `TWILIO_AUTH_TOKEN`. For local testing only, `TWILIO_VALIDATE_SIGNATURE=false` turns this off.

Without a speech key, calls fall back to Twilio's own speech recognition (`<Gather input="speech">`), so the phone line still works.

### Local development

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # conversation, CNR parsing, language detection, reminder timing
npm run typecheck
```

## How it is built

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 and [shadcn/ui](https://ui.shadcn.com).

```
src/
├── app/                      Routes only
│   ├── page.tsx              Voice screen
│   ├── dashboard/            Tracked cases and reminders
│   └── api/                  turn, greet, status, audio, cases, reminders, twilio/*
├── components/
│   ├── ui/                   shadcn/ui components
│   ├── layout/               Site header
│   ├── voice/                Voice screen, mic recorder, service status
│   └── dashboard/            Dashboard pieces
├── lib/                      Safe for browser and server
│   ├── config.ts             Env vars and "key not set" status
│   ├── i18n/languages.ts     Phrases and labels in 5 languages
│   └── utils.ts
├── server/                   Server-only logic
│   ├── conversation/         State machine, matching, summaries, spoken replies
│   ├── data/                 JSON store, eCourts adapter, sample cases
│   ├── speech/               Wispr Flow / ElevenLabs STT, ElevenLabs TTS, ffmpeg
│   ├── channels/             Twilio WhatsApp + voice, phone TwiML
│   ├── llm.ts                Claude: understanding, notice photos, explanations
│   └── reminders.ts          Reminder timing and delivery loop
└── instrumentation.ts        Starts the reminder loop
tests/                        Vitest
```

| Piece | File |
| --- | --- |
| Conversation state machine (describe → confirm → answer → remind; advice → legal aid) | `src/server/conversation/conversation.ts` |
| Rule-based understanding: spoken CNR / phone parsing, yes/no/advice, cross-script fuzzy matching | `src/server/conversation/match.ts` |
| Wispr Flow + ElevenLabs Scribe speech-to-text | `src/server/speech/stt.ts` |
| ElevenLabs text-to-speech (cached, served at `/api/audio/…`) | `src/server/speech/tts.ts` |
| Claude: understanding, notice photos, explanations | `src/server/llm.ts`, `src/server/conversation/explain.ts` |
| eCourts lookup + 5 sample cases | `src/server/data/ecourts.ts`, `src/server/data/sample-cases.ts` |
| Twilio WhatsApp / voice / reminders | `src/server/channels/`, `src/server/reminders.ts`, `src/app/api/twilio/*` |
| On-device recording, noise handling, 16 kHz WAV | `src/components/voice/recorder.ts` |

Data (sessions, tracked cases, reminders, cached audio) is kept in a JSON file under `DATA_DIR`, stored in a Docker volume.

## Honest limits

- **eCourts access.** eCourts has no open public API, and its case status pages use a captcha. The prototype uses an adapter (`ECOURTS_API_URL`) plus five **fictional** sample cases, labelled "Sample data" everywhere. Scaling up needs a data partnership with the eCourts project or NJDG.
- **Explain only.** Tareekh never advises or predicts outcomes. Every answer ends with "check your court notice or the court office if anything looks different".
- **Languages.** Hand-written phrases cover Hindi, English, Bengali, Tamil and Marathi. With a Claude key, other Indian languages are understood and explained too, but fixed prompts in those languages fall back to Hindi.
