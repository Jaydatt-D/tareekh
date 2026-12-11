import { LADDER_ORDER } from "@/adapters";
import { hasFfmpeg } from "@/adapters/audio/ffmpeg";
import { config, keyStatus } from "@/platform/config";
import { ladderStatus } from "@/platform/registry";
import { LadderView } from "@/components/ladder-view";
import { LogViewer } from "@/components/console/log-viewer";
import { Dot, PageTitle, Panel } from "@/components/console/ui";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const KEYS: { key: keyof ReturnType<typeof keyStatus>; env: string; what: string }[] = [
  { key: "wispr", env: "WISPR_API_KEY", what: "Speech to text (primary)" },
  { key: "sarvam", env: "SARVAM_API_KEY", what: "Indian-language speech to text and voices" },
  { key: "bhashini", env: "BHASHINI_USER_ID + BHASHINI_API_KEY", what: "Free government speech to text and voices" },
  { key: "elevenlabs", env: "ELEVENLABS_API_KEY", what: "Voices; backup speech to text" },
  { key: "cloudflare", env: "CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN", what: "Photos of court papers (free models on Workers AI)" },
  { key: "anthropic", env: "ANTHROPIC_API_KEY", what: "Understanding, notice photos, explanations" },
  { key: "firecrawl", env: "FIRECRAWL_API_KEY", what: "Live eCourts case records by CNR" },
  { key: "ecourts", env: "ECOURTS_API_URL", what: "eCourts partner API" },
  { key: "twilioWhatsapp", env: "TWILIO_* + TWILIO_WHATSAPP_FROM", what: "WhatsApp bot and reminders" },
  { key: "twilioVoice", env: "TWILIO_* + TWILIO_VOICE_FROM", what: "Phone line and reminder calls" },
  { key: "consolePassword", env: "CONSOLE_PASSWORD", what: "Protects this console" },
];

export default async function ConsoleSystem() {
  if (!(await consoleAllowed())) return null;
  const keys = keyStatus();
  const ladder = ladderStatus({ stt: LADDER_ORDER.stt, tts: LADDER_ORDER.tts, llm: LADDER_ORDER.llm, courts: LADDER_ORDER.courts, messaging: LADDER_ORDER.messaging });
  return (
    <>
      <PageTitle title="System" description="The Resilience Ladder for each capability, which keys are set, and recent logs. Key values are never shown." />
      <LadderView ladder={ladder} compact />

      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_3fr]">
        <Panel title="Configuration">
          <ul className="divide-y">
            {KEYS.map((k) => (
              <li key={k.key} className="flex items-center justify-between gap-3 px-5 py-3">
                <span className="min-w-0">
                  <span className="block font-medium">{k.what}</span>
                  <code className="block text-[0.8125rem] break-all text-muted-foreground">{k.env}</code>
                </span>
                <Dot tone={keys[k.key] ? "good" : "idle"} className="shrink-0 text-sm">
                  <span className={keys[k.key] ? "font-semibold text-seal" : "text-muted-foreground"}>{keys[k.key] ? "Set" : "Key not set"}</span>
                </Dot>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium">ffmpeg (phone audio)</span>
              <Dot tone={hasFfmpeg() ? "good" : "warn"} className="shrink-0 text-sm">
                <span className={hasFfmpeg() ? "font-semibold text-seal" : "text-amber"}>{hasFfmpeg() ? "Installed" : "Not found"}</span>
              </Dot>
            </li>
            <li className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium">Public URL</span>
              <code className="min-w-0 text-sm break-all">{config.publicBaseUrl}</code>
            </li>
            <li className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium">Reminders</span>
              <span className="tnum text-sm">
                {config.schedule.reminderDaysBefore} days before, {config.schedule.reminderHourIst}:00 IST
              </span>
            </li>
          </ul>
        </Panel>
        <Panel title="Logs">
          <LogViewer />
        </Panel>
      </div>
    </>
  );
}
