import Link from "next/link";
import { todayIst } from "@/core/speech/format";
import { BellRing, FolderOpen, MessagesSquare, ShieldCheck, Sparkles, Timer } from "lucide-react";
import { cases } from "@/platform/repositories/cases";
import { overview } from "@/services/console-service";
import { ActionButton } from "@/components/console/actions";
import { Empty, fmtDate, fmtTime, PageTitle, Panel, Pill, Stat, td, th } from "@/components/console/ui";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const EVENT_LABEL: Record<string, string> = {
  first_seen: "First looked up",
  next_date_changed: "Next date changed",
  new_hearing: "New hearing recorded",
  new_order: "New order",
  disposed: "Case disposed",
  stage_changed: "Stage changed",
};

export default async function ConsoleOverview() {
  if (!(await consoleAllowed())) return null;
  const o = await overview();
  const today = todayIst();
  const upcoming = (await cases.list({ trackedOnly: true, limit: 50 }))
    .filter((c) => c.record.nextHearing && c.record.nextHearing.date >= today)
    .slice(0, 8);
  const ms = (n?: number) => (n === undefined ? "—" : n < 1000 ? `${n} ms` : `${(n / 1000).toFixed(1)} s`);

  return (
    <>
      <PageTitle
        title="Overview"
        description="How people are using Tareekh, which hearings are coming up, and whether reminders are going out."
        actions={<ActionButton url="/api/v1/console/watch" label="Run Case Watch now" />}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat icon={<MessagesSquare />} label="Conversations" value={o.turns.sessions} hint={`${o.turns.turns} turns`} />
        <Stat icon={<Sparkles />} label="Answers given" value={o.turns.answered} hint={`${Math.round(o.turns.llmShare * 100)}% used a language model`} />
        <Stat icon={<ShieldCheck />} label="Advice redirected" value={o.turns.adviceDeflected} hint="sent to free legal aid" />
        <Stat icon={<FolderOpen />} label="Cases tracked" value={o.cases.tracked} hint={`${o.cases.upcoming7d} hearings in 7 days`} />
        <Stat icon={<BellRing />} label="Reminders" value={o.outbox.sent + o.outbox.simulated} hint={`${o.outbox.pending} pending · ${o.outbox.failed} failed`} tone={o.outbox.failed ? "warn" : undefined} />
        <Stat icon={<Timer />} label="Median reply time" value={ms(o.turns.p50)} hint={`p95 ${ms(o.turns.p95)}`} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Upcoming hearings" action={<Link href="/console/cases" className="text-sm font-medium text-stamp hover:underline">All cases</Link>}>
          {upcoming.length === 0 ? (
            <Empty>No tracked case has a hearing coming up. Cases are tracked once someone asks for a reminder or confirms their case.</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className={th}>Date</th>
                  <th className={th}>Case</th>
                  <th className={th}>Court</th>
                  <th className={th}>Source</th>
                </tr>
              </thead>
              <tbody>
                {upcoming.map(({ record: r }) => (
                  <tr key={r.cnr} className="border-b last:border-0">
                    <td className={`${td} tnum font-semibold text-stamp whitespace-nowrap`}>{fmtDate(r.nextHearing?.date)}</td>
                    <td className={td}>
                      <Link href={`/case/${r.cnr}?lang=en`} className="font-medium hover:text-stamp">
                        {r.petitioners[0]?.name} vs {r.respondents[0]?.name}
                      </Link>
                      <div className="tnum text-xs text-muted-foreground">{r.cnr}</div>
                    </td>
                    <td className={`${td} text-muted-foreground`}>{r.court.name}</td>
                    <td className={td}>
                      <Pill value={r.source.kind} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <div className="min-w-0 space-y-6">
          <Panel title="What is serving each step">
            <dl className="divide-y text-sm">
              {Object.entries(o.activeProvider).map(([cap, label]) => (
                <div key={cap} className="flex justify-between gap-3 px-4 py-2.5">
                  <dt className="text-muted-foreground capitalize">{cap === "llm" ? "Understanding" : cap === "stt" ? "Listening" : cap === "tts" ? "Speaking" : cap === "courts" ? "Case records" : "Reminders"}</dt>
                  <dd className="text-right font-medium">{label}</dd>
                </div>
              ))}
            </dl>
            <div className="border-t px-4 py-2.5 text-sm">
              <Link href="/console/system" className="font-medium text-stamp hover:underline">
                See the full ladder and logs
              </Link>
              {o.errors24h > 0 && <span className="ml-2 text-tareekh">{o.errors24h} errors in 24 h</span>}
            </div>
          </Panel>

          <Panel title="Recent case changes">
            {o.recentEvents.length === 0 ? (
              <Empty>Changes found by Case Watch will appear here.</Empty>
            ) : (
              <ul className="divide-y text-sm">
                {o.recentEvents.map((e) => (
                  <li key={e.id} className="flex justify-between gap-3 px-4 py-2.5">
                    <span>
                      <span className="font-medium">{EVENT_LABEL[e.type] ?? e.type}</span>
                      <span className="tnum block text-xs text-muted-foreground">{e.cnr}</span>
                    </span>
                    <span className="tnum text-xs whitespace-nowrap text-muted-foreground">{fmtTime(e.detectedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {o.assistOpen > 0 && (
            <Link href="/console/assist" className="block rounded-2xl border border-amber/30 bg-amber-soft px-5 py-4 font-medium text-amber shadow-soft hover:border-amber/50">
              {o.assistOpen} {o.assistOpen === 1 ? "person needs" : "people need"} a volunteer to find their case
            </Link>
          )}
        </div>
      </div>
    </>
  );
}
