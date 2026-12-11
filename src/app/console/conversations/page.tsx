import { turns, type TurnLog } from "@/platform/repositories/turns";
import { LANGS, isLang } from "@/core/i18n/languages";
import { Empty, fmtClock, fmtTime, PageTitle, Panel, Pill, td, th, tr } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const STEPS = [
  { key: "stt", label: "Listen", provider: "stt" },
  { key: "understand", label: "Understand", provider: "understand" },
  { key: "lookup", label: "Look up", provider: "cases" },
  { key: "compose", label: "Compose", provider: "compose" },
  { key: "tts", label: "Speak", provider: "tts" },
] as const;

/** Reply kinds that answered the person, that need a retry, or that sent them elsewhere. */
const ANSWERED = new Set(["answer", "order_explained", "hearing_day", "meaning", "follow_up"]);
const STUCK = new Set(["retry", "not_found", "partial_cnr", "blurry", "photo_unavailable"]);
const REFERRED = new Set(["advice", "legal_help"]);

function replyLabel(kind: string): string {
  if (kind === "answer") return "Answer";
  const words = kind.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function ReplyBadge({ kind }: { kind: string }) {
  const tone = ANSWERED.has(kind) ? "resolved" : STUCK.has(kind) ? "open" : REFERRED.has(kind) ? "pending" : "closed";
  return <Pill value={tone} label={replyLabel(kind)} className="normal-case" />;
}

const ms = (n?: number) => (n === undefined ? "—" : n < 1000 ? `${n} ms` : `${(n / 1000).toFixed(1)} s`);
const langName = (l: string) => (isLang(l) ? LANGS[l].english : l);
const CHANNEL: Record<string, string> = { web: "Web", whatsapp: "WhatsApp", voice: "Phone call", telegram: "Telegram" };

/** Consecutive turns of one session, newest first, so each conversation reads as a block. */
function bySession(log: TurnLog[]): { sessionId: string; items: TurnLog[] }[] {
  const out: { sessionId: string; items: TurnLog[] }[] = [];
  for (const t of log) {
    const last = out[out.length - 1];
    if (last && last.sessionId === t.sessionId) last.items.push(t);
    else out.push({ sessionId: t.sessionId, items: [t] });
  }
  return out;
}

function SessionHeading({ items }: { items: TurnLog[] }) {
  const first = items[items.length - 1];
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
      <span className="font-semibold text-ink">{CHANNEL[first.channel] ?? first.channel}</span>
      <span className="text-muted-foreground">·</span>
      <span className="text-muted-foreground">{langName(first.lang)}</span>
      <span className="text-muted-foreground">·</span>
      <span className="tnum text-muted-foreground">
        {items.length} {items.length === 1 ? "turn" : "turns"} from {fmtTime(first.createdAt)}
      </span>
      <span className="tnum ml-auto text-[0.8125rem] text-muted-foreground">#{first.sessionId}</span>
    </span>
  );
}

function Said({ t }: { t: TurnLog }) {
  return (
    <>
      <p className="font-medium" lang={t.lang}>
        {t.transcript ?? <span className="font-normal text-muted-foreground">({t.inputKind === "image" ? "a photo" : t.inputKind === "action" ? "a button" : "nothing heard"})</span>}
      </p>
      <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
        {t.inputKind} · understood as <span className="font-medium text-ink/80">{t.intent ?? "—"}</span>
        {t.understoodBy ? ` by ${t.understoodBy}` : ""}
      </p>
    </>
  );
}

function Replied({ t }: { t: TurnLog }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <ReplyBadge kind={t.replyKind} />
        {t.cnr && <span className="tnum text-[0.8125rem] text-muted-foreground">{t.cnr}</span>}
      </div>
      <p className="mt-1.5" lang={t.lang}>
        {t.replyText}
      </p>
    </>
  );
}

function Timings({ t }: { t: TurnLog }) {
  const shown = STEPS.filter((s) => t.timings[s.key] !== undefined || t.providers[s.provider]);
  return (
    <dl className="tnum grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[0.8125rem]">
      {shown.map((s) => (
        <div key={s.key} className="contents">
          <dt className="text-muted-foreground">{s.label}</dt>
          <dd className="min-w-0 truncate">
            {t.timings[s.key] !== undefined ? ms(t.timings[s.key]) : ""} <span className="text-muted-foreground">{t.providers[s.provider] ?? ""}</span>
          </dd>
        </div>
      ))}
      <dt className="font-semibold">Total</dt>
      <dd className="font-semibold">{ms(t.timings.total)}</dd>
      {t.groundedBy && (
        <>
          <dt className="text-muted-foreground">Grounded</dt>
          <dd>{t.groundedBy}</dd>
        </>
      )}
    </dl>
  );
}

export default async function ConsoleConversations() {
  if (!(await consoleAllowed())) return null;
  const log = await turns.list({ limit: 150 });
  const sessions = bySession(log);
  return (
    <>
      <PageTitle
        title="Conversations"
        description="Every turn, grouped by conversation: what the person said, how Tareekh understood it, what it answered, and how long each step took. Session ids are hashed."
      />
      <Panel>
        {log.length === 0 ? (
          <Empty>No conversations yet.</Empty>
        ) : (
          <>
            {/* Tablet and up */}
            <table className="hidden w-full md:table">
              <thead>
                <tr>
                  <th className={cn(th, "w-28")}>Time</th>
                  <th className={th}>They said</th>
                  <th className={th}>Tareekh replied</th>
                  <th className={cn(th, "hidden w-56 xl:table-cell")}>Steps</th>
                </tr>
              </thead>
              {sessions.map((s, i) => (
                <tbody key={`${s.sessionId}-${i}`} className="border-b-4 border-muted last:border-b-0">
                  <tr>
                    <td colSpan={4} className="bg-stamp-soft/50 px-5 py-2">
                      <SessionHeading items={s.items} />
                    </td>
                  </tr>
                  {s.items.map((t) => (
                    <tr key={t.id} className={tr}>
                      <td className={cn(td, "whitespace-nowrap")}>
                        <span className="tnum font-medium">{fmtClock(t.createdAt)}</span>
                        <div className="tnum text-[0.8125rem] text-muted-foreground xl:hidden">{ms(t.timings.total)}</div>
                      </td>
                      <td className={cn(td, "max-w-80")}>
                        <Said t={t} />
                      </td>
                      <td className={td}>
                        <Replied t={t} />
                      </td>
                      <td className={cn(td, "hidden xl:table-cell")}>
                        <Timings t={t} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>

            {/* Phones */}
            <div className="md:hidden">
              {sessions.map((s, i) => (
                <section key={`${s.sessionId}-${i}`} className="border-b-4 border-muted last:border-b-0">
                  <div className="bg-stamp-soft/50 px-4 py-2">
                    <SessionHeading items={s.items} />
                  </div>
                  <ul className="divide-y">
                    {s.items.map((t) => (
                      <li key={t.id} className="space-y-2.5 px-4 py-3.5">
                        <p className="tnum text-[0.8125rem] text-muted-foreground">
                          {fmtClock(t.createdAt)} · {ms(t.timings.total)}
                        </p>
                        <div>
                          <Said t={t} />
                        </div>
                        <div className="border-l-2 border-stamp/30 pl-3">
                          <Replied t={t} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
