import { Check, Minus } from "lucide-react";
import { courtData, LADDER_ORDER } from "@/adapters";
import { CourtCheck } from "@/components/console/court-check";
import { hasFfmpeg } from "@/adapters/audio/ffmpeg";
import { config, keyStatus } from "@/platform/config";
import { ladderStatus, type Capability, type ProviderStatus } from "@/platform/registry";
import { lastCaseWatch } from "@/services/watch-service";
import { resetSwitchSync, syncSwitches } from "@/platform/repositories/provider-switches";
import { LogViewer } from "@/components/console/log-viewer";
import { ActionButton } from "@/components/console/actions";
import { Card, Tag } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { fmtTime } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const KEYS: { key: keyof ReturnType<typeof keyStatus>; env: string; what: string }[] = [
  { key: "wispr", env: "WISPR_API_KEY", what: "Speech to text (primary)" },
  { key: "sarvam", env: "SARVAM_API_KEY", what: "Indian-language speech to text and voices" },
  { key: "bhashini", env: "BHASHINI_USER_ID + BHASHINI_API_KEY", what: "Free government speech to text and voices" },
  { key: "elevenlabs", env: "ELEVENLABS_API_KEY", what: "Voices; backup speech to text" },
  { key: "cloudflare", env: "CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN", what: "Understanding and photos (free models on Workers AI)" },
  { key: "groq", env: "GROQ_API_KEY", what: "Understanding, backup (fast free open models)" },
  { key: "gemini", env: "GEMINI_API_KEY", what: "Understanding and photos, backup (Google AI Studio)" },
  { key: "openrouter", env: "OPENROUTER_API_KEY", what: "Understanding, backup (OpenRouter's free models)" },
  { key: "anthropic", env: "ANTHROPIC_API_KEY", what: "Understanding, notice photos, explanations" },
  { key: "ecourtsIndia", env: "ECOURTSINDIA_API_KEY", what: "Live case records, search by party name, order text" },
  { key: "firecrawl", env: "FIRECRAWL_API_KEY", what: "Live eCourts case records by CNR" },
  { key: "ecourts", env: "ECOURTS_API_URL", what: "eCourts partner API" },
  { key: "telegram", env: "TELEGRAM_BOT_TOKEN", what: "Telegram bot and reminders" },
  { key: "twilioWhatsapp", env: "TWILIO_* + TWILIO_WHATSAPP_FROM", what: "WhatsApp bot and reminders" },
  { key: "twilioVoice", env: "TWILIO_* + TWILIO_VOICE_FROM", what: "Phone line and reminder calls" },
  { key: "consolePassword", env: "CONSOLE_PASSWORD", what: "Protects this console" },
];

/** A real public case (Pune), for the live court check. docs/DEMO-SCRIPT.md lists more. */
const DEMO_CNR = "MHPU020050242021";

/** The five steps, left to right, as the ladder diagram draws them. */
const COLUMNS: { cap: Capability; label: string }[] = [
  { cap: "stt", label: "Listen" },
  { cap: "llm", label: "Understand" },
  { cap: "courts", label: "Look up" },
  { cap: "tts", label: "Speak" },
  { cap: "messaging", label: "Remind" },
];
/** Providers that keep Tareekh working but stand in for the real thing. */
const STAND_IN = new Set(["sample", "outbox", "rules", "browser"]);

function activeIndex(cap: Capability, list: ProviderStatus[]): number {
  const paid = list.findIndex((p) => !p.free && (p.state === "ready" || p.state === "degraded"));
  if (paid >= 0) return paid;
  return cap === "courts" ? list.findIndex((p) => p.id === "sample") : list.findIndex((p) => p.free);
}

const ms = (n?: number) => (n === undefined ? "" : n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(1)} s`);

function uptime(sec: number): string {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
}

function Node({ p, serving, simulated }: { p: ProviderStatus; serving: boolean; simulated: boolean }) {
  const off = p.state === "key_not_set";
  const tripped = p.state === "circuit_open";
  const switched = p.state === "switched_off";
  return (
    <li
      className={cn(
        "relative rounded-lg px-2.5 py-2 text-[0.8125rem] leading-tight transition-colors duration-300",
        serving && !simulated && "bg-forest text-on-forest",
        serving && simulated && "border-2 border-marigold bg-marigold-soft text-ink",
        !serving && "border border-dashed border-rule bg-sheet text-ink2",
        (off || switched) && "opacity-60",
        switched && "line-through decoration-ink2/60",
        tripped && "border-verm/60 text-verm",
      )}
      title={serving ? (simulated ? "Serving, simulated" : "Serving now") : off ? "Key not set" : switched ? "Switched off here" : tripped ? "Paused after errors" : "Standby"}
    >
      <span className="flex items-center gap-1.5">
        {serving && <span className="live-dot size-1.5 shrink-0 rounded-full bg-marigold text-marigold" aria-hidden />}
        <span className="min-w-0 truncate font-medium">{p.label}</span>
      </span>
      <span className={cn("mt-0.5 block font-mono text-[0.625rem] tracking-[0.04em] uppercase", serving && !simulated ? "text-on-forest/75" : "text-ink2")}>
        {serving ? (simulated ? "Simulated" : ms(p.lastLatencyMs) || "Serving") : off ? "Key not set" : switched ? "Switched off" : tripped ? "Paused" : p.free ? "Free floor" : "Standby"}
      </span>
      <span className="sr-only">{serving ? " (serving now)" : ""}</span>
    </li>
  );
}

export default async function ConsoleSystem() {
  if (!(await consoleAllowed())) return null;
  // Fresh from the database: a switch flipped on another server shows here.
  resetSwitchSync();
  await syncSwitches();
  const keys = keyStatus();
  const ladder = ladderStatus({ stt: LADDER_ORDER.stt, tts: LADDER_ORDER.tts, llm: LADDER_ORDER.llm, courts: LADDER_ORDER.courts, messaging: LADDER_ORDER.messaging });
  const ffmpeg = hasFfmpeg();
  const watch = lastCaseWatch();
  const build = (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GIT_SHA ?? process.env.npm_package_version ?? "local").slice(0, 7);
  const sandbox = (config.twilio.whatsappFrom ?? "").includes("14155238886");
  const set = KEYS.filter((k) => keys[k.key]).length;
  const recent = courtData.recent().slice(0, 8);

  return (
    <>
      <TopActions>
        <span className="label tnum text-ink2">
          Build {build} · up {uptime(process.uptime())}
        </span>
      </TopActions>
      <header className="enter mb-6">
        <p className="label text-ink2">Resilience ladder</p>
        <h1 className="display mt-1 text-[2.5rem] leading-none">System</h1>
        <p className="mt-2 max-w-2xl text-[0.9375rem] text-ink2">Each step has a ladder of fallbacks. If one fails or has no key, the next takes over, and the free floor at the bottom always answers. Key values are never shown.</p>
      </header>

      <Card
        title="Live ladder"
        className="enter"
        aside={
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.75rem] text-ink2" aria-label="Legend">
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] bg-forest" aria-hidden /> Serving
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] border-2 border-marigold bg-marigold-soft" aria-hidden /> Simulated
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] border border-dashed border-ink2" aria-hidden /> Standby
            </li>
          </ul>
        }
      >
        <div className="-mx-5 overflow-x-auto px-5">
          <ol className="grid min-w-[46rem] grid-cols-5 gap-3">
            {COLUMNS.map(({ cap, label }, ci) => {
              const list = ladder[cap] ?? [];
              const at = activeIndex(cap, list);
              return (
                <li key={cap} className="reveal relative" style={{ animationDelay: `${ci * 60}ms` }}>
                  <h3 className="label mb-2.5 flex items-center gap-2 text-ink2">
                    <span className="tnum grid size-5 place-items-center rounded-full bg-ledger font-mono text-[0.625rem] text-ink">{ci + 1}</span>
                    {label}
                  </h3>
                  {ci < COLUMNS.length - 1 && <span className="absolute top-2.5 right-[-0.75rem] h-px w-3 bg-rule" aria-hidden />}
                  <ol className="relative space-y-2 before:absolute before:top-2 before:bottom-2 before:left-3 before:border-l before:border-dashed before:border-rule" aria-label={`${label}, in the order tried`}>
                    {list.map((p, i) => (
                      <Node key={p.id} p={p} serving={i === at} simulated={i === at && STAND_IN.has(p.id) && cap === "messaging"} />
                    ))}
                  </ol>
                </li>
              );
            })}
          </ol>
        </div>
      </Card>

      <Card title="Show a fallback" className="enter mt-5" aside={<span className="label text-ink2">Every server, within 5 s</span>}>
        <p className="max-w-2xl text-[0.875rem] text-ink2">Switch a rung off and ask Tareekh something: the next rung answers, and the reply says a backup was used. Switch it back on when done. The free floor can&apos;t be switched off.</p>
        <ul className="-mx-5 mt-3 divide-y divide-rule border-t border-rule">
          {COLUMNS.flatMap(({ cap, label }) =>
            (ladder[cap] ?? [])
              .filter((p) => p.switchable && p.configured)
              .map((p) => (
                <li key={`${cap}:${p.id}`} className="flex flex-wrap items-center gap-3 px-5 py-2.5 transition-colors hover:bg-ledger/40">
                  <span className="label w-20 shrink-0 text-ink2">{label}</span>
                  <span className="min-w-0 flex-1 text-[0.875rem]">{p.label}</span>
                  {p.state === "switched_off" ? <Tag tone="marigold">Switched off</Tag> : <Tag tone="soft">On</Tag>}
                  <ActionButton
                    url="/api/v1/console/providers"
                    body={{ capability: cap, id: p.id, on: p.state === "switched_off" }}
                    label={p.state === "switched_off" ? "Switch on" : "Switch off"}
                    variant={p.state === "switched_off" ? "signal" : "outline"}
                    done={p.state === "switched_off" ? `${p.label} is back on` : `${p.label} switched off`}
                  />
                </li>
              )),
          )}
          {COLUMNS.every(({ cap }) => !(ladder[cap] ?? []).some((p) => p.switchable && p.configured)) && <li className="px-5 py-3 text-[0.875rem] text-ink2">No paid rung has a key set here.</li>}
        </ul>
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="Live court check" className="enter" id="court-check-h" aside={<span className="label text-ink2">{courtData.liveConfigured() ? "Live sources set" : "No live source set"}</span>}>
          <CourtCheck defaultCnr={DEMO_CNR} />
        </Card>
        <Card title="Recent court lookups" className="enter" id="court-recent-h" aside={<span className="label text-ink2">This server</span>}>
          {recent.length ? (
            <ul className="-mx-5 divide-y divide-rule border-t border-rule text-[0.8125rem]">
              {recent.map((r, i) => (
                <li key={`${r.at}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2 transition-colors hover:bg-ledger/40">
                  <span className="tnum font-mono">{r.cnr}</span>
                  {r.provider ? <Tag tone={r.provider === "sample" ? "outline" : "soft"}>{r.provider}</Tag> : <Tag tone="marigold">{r.unreachable ? "unreachable" : "not found"}</Tag>}
                  <span className="tnum text-ink2">{ms(r.ms)}</span>
                  <span className="ml-auto text-ink2">{fmtTime(r.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.875rem] text-ink2">No lookups since this server started. Saved copies (less than {Math.round(config.courts.cacheMs / 3_600_000)} h old) are not counted.</p>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="Configuration" aside={<span className="label tnum text-ink2">{set} of {KEYS.length} set</span>} className="enter" id="config-h">
          <ul className="-mx-5 divide-y divide-rule border-t border-rule">
            {KEYS.map((k) => {
              const on = keys[k.key];
              const sb = on && sandbox && k.key === "twilioWhatsapp";
              return (
                <li key={k.key} className="flex items-center gap-3 px-5 py-3">
                  <span className={cn("grid size-5 shrink-0 place-items-center rounded-[5px]", on ? "bg-forest text-on-forest" : "border border-rule text-ink2")} aria-hidden>
                    {on ? <Check className="size-3.5" /> : <Minus className="size-3" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <code className="block font-mono text-[0.8125rem] break-all text-ink">{k.env}</code>
                    <span className="block text-[0.8125rem] text-ink2">{k.what}</span>
                  </span>
                  {sb ? <Tag tone="marigold">Sandbox</Tag> : on ? <Tag tone="soft">Set</Tag> : <Tag tone="outline">Key not set</Tag>}
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="space-y-5">
          <Card title="Environment" className="enter" id="env-h">
            <dl className="-mx-5 divide-y divide-rule border-t border-rule text-[0.875rem]">
              <div className="flex items-center justify-between gap-3 px-5 py-2.5">
                <dt className="text-ink2">ffmpeg (phone audio)</dt>
                <dd>{ffmpeg ? <Tag tone="soft">Installed</Tag> : <Tag tone="marigold">Not found</Tag>}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-2.5">
                <dt className="shrink-0 text-ink2">Public URL</dt>
                <dd className="min-w-0 truncate font-mono text-[0.8125rem]">{config.publicBaseUrl}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-2.5">
                <dt className="text-ink2">Reminders</dt>
                <dd className="tnum text-right">
                  {config.schedule.reminderDaysBefore} days before, {config.schedule.reminderHourIst}:00 IST
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-2.5">
                <dt className="text-ink2">Case Watch</dt>
                <dd className="tnum text-right">
                  {config.schedule.watchAuto ? `every ${config.schedule.watchIntervalMinutes} min` : "When you run it"}
                  <span className="block text-[0.75rem] text-ink2">{watch ? `last run ${fmtTime(watch.at)} · ${watch.report.checked} checked, ${watch.report.changed} changed` : "not run since this server started"}</span>
                </dd>
              </div>
            </dl>
            <div className="mt-4">
              <ActionButton url="/api/v1/console/watch" label="Run Case Watch now" variant="outline" />
            </div>
          </Card>
          <section aria-label="Logs" className="enter">
            <LogViewer />
          </section>
        </div>
      </div>
    </>
  );
}
