// Central place for environment configuration. Every external service is
// optional: the app starts and shows its main screen without any keys, and a
// feature that needs a key reports "key not set" instead of crashing.

// Values copied unchanged from .env.example count as "not set".
const PLACEHOLDER = /^(your-|ACx{8,}|\+10000000000$)/;

function env(name: string, fallback = ""): string {
  const value = process.env[name]?.trim();
  return !value || PLACEHOLDER.test(value) ? fallback : value;
}

export const config = {
  get publicBaseUrl() {
    return env("PUBLIC_BASE_URL", "http://localhost:3000").replace(/\/+$/, "");
  },
  get dataDir() {
    return env("DATA_DIR", "./data");
  },

  wispr: {
    get apiKey() {
      return env("WISPR_API_KEY");
    },
    get baseUrl() {
      return env("WISPR_API_URL", "https://platform-api.wisprflow.ai/api/v1/dash").replace(/\/+$/, "");
    },
  },

  elevenlabs: {
    get apiKey() {
      return env("ELEVENLABS_API_KEY");
    },
    get voiceId() {
      return env("ELEVENLABS_VOICE_ID", "21m00Tcm4TlvDq8ikWAM");
    },
    get ttsModel() {
      return env("ELEVENLABS_TTS_MODEL", "eleven_multilingual_v2");
    },
    get sttModel() {
      return env("ELEVENLABS_STT_MODEL", "scribe_v1");
    },
  },

  anthropic: {
    get apiKey() {
      return env("ANTHROPIC_API_KEY");
    },
    get model() {
      return env("ANTHROPIC_MODEL", "claude-opus-5-5");
    },
  },

  twilio: {
    get accountSid() {
      return env("TWILIO_ACCOUNT_SID");
    },
    get authToken() {
      return env("TWILIO_AUTH_TOKEN");
    },
    get whatsappFrom() {
      return env("TWILIO_WHATSAPP_FROM");
    },
    get voiceFrom() {
      return env("TWILIO_VOICE_FROM");
    },
    get validateSignature() {
      return env("TWILIO_VALIDATE_SIGNATURE", "true") !== "false";
    },
  },

  ecourts: {
    get apiUrl() {
      return env("ECOURTS_API_URL").replace(/\/+$/, "");
    },
    get apiKey() {
      return env("ECOURTS_API_KEY");
    },
  },

  reminders: {
    get daysBefore() {
      return Number(env("REMINDER_DAYS_BEFORE", "2")) || 2;
    },
    get hourIst() {
      const h = Number(env("REMINDER_HOUR_IST", "8"));
      return Number.isFinite(h) && h >= 0 && h <= 23 ? h : 8;
    },
    get channel(): "whatsapp" | "call" {
      return env("REMINDER_CHANNEL", "whatsapp") === "call" ? "call" : "whatsapp";
    },
  },
};

export type KeyStatus = {
  wispr: boolean;
  elevenlabs: boolean;
  anthropic: boolean;
  twilio: boolean;
  twilioWhatsapp: boolean;
  twilioVoice: boolean;
  ecourtsLive: boolean;
};

export function keyStatus(): KeyStatus {
  const twilio = Boolean(config.twilio.accountSid && config.twilio.authToken);
  return {
    wispr: Boolean(config.wispr.apiKey),
    elevenlabs: Boolean(config.elevenlabs.apiKey),
    anthropic: Boolean(config.anthropic.apiKey),
    twilio,
    twilioWhatsapp: twilio && Boolean(config.twilio.whatsappFrom),
    twilioVoice: twilio && Boolean(config.twilio.voiceFrom),
    ecourtsLive: Boolean(config.ecourts.apiUrl),
  };
}
