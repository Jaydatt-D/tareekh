import Link from "next/link";
import { cases } from "@/platform/repositories/cases";
import { subscriptions } from "@/platform/repositories/outbox";
import { journeyPosition } from "@/core/lexicon/journeys";
import { stageText } from "@/core/lexicon/stages";
import { Empty, fmtDate, fmtTime, PageTitle, Panel, Pill, td, th } from "@/components/console/ui";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

export default async function ConsoleCases() {
  if (!(await consoleAllowed())) return null;
  const list = await cases.list({ limit: 300 });
  const subs = await subscriptions.all();
  const subCount = (cnr: string) => subs.filter((s) => s.cnr === cnr && s.active).length;

  return (
    <>
      <PageTitle title="Cases" description="Every case Tareekh has looked up. Tracked cases are refreshed by Case Watch and their subscribers get reminders." />
      <Panel>
        {list.length === 0 ? (
          <Empty>No cases yet. Ask about a case in the voice app and it will appear here.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-sm">
              <thead>
                <tr className="border-b">
                  <th className={th}>Case</th>
                  <th className={th}>Court</th>
                  <th className={th}>Stage</th>
                  <th className={th}>Next date</th>
                  <th className={th}>Subscribers</th>
                  <th className={th}>Source</th>
                  <th className={th}>Last checked</th>
                </tr>
              </thead>
              <tbody>
                {list.map(({ record: r, tracked }) => {
                  const pos = journeyPosition(r);
                  return (
                    <tr key={r.cnr} className="border-b last:border-0 hover:bg-paper/60">
                      <td className={td}>
                        <Link href={`/case/${r.cnr}?lang=en`} className="font-medium hover:text-stamp">
                          {r.petitioners[0]?.name} vs {r.respondents[0]?.name}
                        </Link>
                        <div className="tnum text-xs text-muted-foreground">
                          {r.cnr} · {r.caseType.label}
                        </div>
                      </td>
                      <td className={`${td} text-muted-foreground`}>{r.court.name}</td>
                      <td className={td}>
                        {pos.done ? "Disposed" : stageText(pos.steps[pos.index].stage, "en").name}
                        <div className="tnum text-xs text-muted-foreground">
                          step {pos.index + 1} of {pos.steps.length}
                        </div>
                      </td>
                      <td className={`${td} tnum font-semibold whitespace-nowrap`}>{r.status.disposed ? "—" : fmtDate(r.nextHearing?.date)}</td>
                      <td className={`${td} tnum`}>{tracked ? subCount(r.cnr) : <span className="text-muted-foreground">not tracked</span>}</td>
                      <td className={td}>
                        <Pill value={r.source.kind} />
                        <div className="text-xs text-muted-foreground">{r.source.provider}</div>
                      </td>
                      <td className={`${td} tnum text-xs whitespace-nowrap text-muted-foreground`}>{fmtTime(r.source.observedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
