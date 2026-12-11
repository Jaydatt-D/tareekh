import Link from "next/link";
import { BellRing } from "lucide-react";
import { todayIst } from "@/core/speech/format";
import { cases } from "@/platform/repositories/cases";
import { subscriptions } from "@/platform/repositories/outbox";
import { journeyPosition } from "@/core/lexicon/journeys";
import { stageText } from "@/core/lexicon/stages";
import { daysBetween, Empty, fmtDate, fmtTime, PageTitle, Panel, Pill, relDay, td, th, tr } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

/** Where the case is on its journey: one segment per step, the current one in marigold. */
function Steps({ index, total, done }: { index: number; total: number; done: boolean }) {
  return (
    <span className="flex items-center gap-2 whitespace-nowrap" title={done ? "Disposed" : `Step ${index + 1} of ${total}`}>
      <span className="flex gap-0.5" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn("h-1.5 w-2.5 rounded-full", done ? "bg-seal" : i < index ? "bg-route" : i === index ? "bg-signal" : "bg-route-todo")} />
        ))}
      </span>
      <span className="tnum text-[0.8125rem] text-muted-foreground">
        {done ? "done" : `${index + 1} of ${total}`}
        <span className="sr-only"> steps</span>
      </span>
    </span>
  );
}

function NextDate({ date, disposed, today }: { date?: string; disposed: boolean; today: string }) {
  if (disposed) return <Pill value="disposed" label="Disposed" />;
  if (!date) return <span className="text-muted-foreground">No date yet</span>;
  const d = daysBetween(today, date);
  return (
    <span className="whitespace-nowrap">
      <span className="tnum block font-semibold">{fmtDate(date)}</span>
      <span className={cn("flex items-center gap-1.5 text-[0.8125rem]", d >= 0 && d <= 2 ? "font-medium text-ink" : "text-muted-foreground")}>
        {d >= 0 && d <= 2 && <span className="size-2 rounded-full bg-signal" aria-hidden />}
        {relDay(today, date)}
      </span>
    </span>
  );
}

function Subscribers({ tracked, n }: { tracked: boolean; n: number }) {
  if (!tracked) return <span className="text-muted-foreground">Not tracked</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <BellRing className="size-4 text-stamp" aria-hidden />
      <span className="tnum font-medium">{n}</span> {n === 1 ? "person" : "people"}
    </span>
  );
}

export default async function ConsoleCases() {
  if (!(await consoleAllowed())) return null;
  const list = await cases.list({ limit: 300 });
  const subs = await subscriptions.all();
  const subCount = (cnr: string) => subs.filter((s) => s.cnr === cnr && s.active).length;
  const today = todayIst();

  const rows = list.map(({ record: r, tracked }) => {
    const pos = journeyPosition(r);
    return {
      r,
      tracked,
      subs: subCount(r.cnr),
      stage: pos.done ? "Disposed" : stageText(pos.steps[pos.index].stage, "en").name,
      pos,
      title: `${r.petitioners[0]?.name ?? "Unknown"} vs ${r.respondents[0]?.name ?? "Unknown"}`,
    };
  });
  const summary = [
    { label: "cases", n: rows.length },
    { label: "tracked", n: rows.filter((x) => x.tracked).length },
    { label: "hearings in 7 days", n: rows.filter((x) => x.r.nextHearing && !x.r.status.disposed && daysBetween(today, x.r.nextHearing.date) >= 0 && daysBetween(today, x.r.nextHearing.date) <= 7).length },
  ];

  return (
    <>
      <PageTitle title="Cases" description="Every case Tareekh has looked up. Tracked cases are refreshed by Case Watch and the people subscribed get reminders." />

      {rows.length > 0 && (
        <ul className="mb-4 flex flex-wrap gap-2" aria-label="Summary">
          {summary.map((s) => (
            <li key={s.label} className="rounded-lg border bg-card px-3 py-1.5 text-sm shadow-soft">
              <span className="tnum font-semibold">{s.n}</span> <span className="text-muted-foreground">{s.label}</span>
            </li>
          ))}
        </ul>
      )}

      <Panel>
        {rows.length === 0 ? (
          <Empty>No cases yet. Ask about a case in the voice app and it will appear here.</Empty>
        ) : (
          <>
            {/* Tablet and up: a table whose less important columns fold into the first cell as space runs out. */}
            <table className="hidden w-full md:table">
              <thead>
                <tr>
                  <th className={th}>Case</th>
                  <th className={cn(th, "hidden lg:table-cell")}>Stage</th>
                  <th className={th}>Next hearing</th>
                  <th className={th}>Reminders</th>
                  <th className={cn(th, "hidden xl:table-cell")}>Source</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ r, tracked, subs: n, stage, pos, title }) => (
                  <tr key={r.cnr} className={tr}>
                    <td className={cn(td, "min-w-0")}>
                      <Link href={`/case/${r.cnr}?lang=en`} className="font-semibold hover:text-stamp hover:underline">
                        {title}
                      </Link>
                      <div className="text-sm text-muted-foreground">{r.court.name}</div>
                      <div className="text-[0.8125rem] text-muted-foreground">
                        <span className="tnum">{r.cnr}</span> · {r.caseType.label}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 lg:hidden">
                        <span className="text-sm font-medium">{stage}</span>
                        <Steps index={pos.index} total={pos.steps.length} done={pos.done} />
                      </div>
                      <div className="mt-1.5 xl:hidden">
                        {r.source.kind !== "sample" && <Pill value={r.source.kind} />}
                      </div>
                    </td>
                    <td className={cn(td, "hidden w-52 lg:table-cell")}>
                      <div className="font-medium">{stage}</div>
                      <div className="mt-1">
                        <Steps index={pos.index} total={pos.steps.length} done={pos.done} />
                      </div>
                    </td>
                    <td className={cn(td, "w-40")}>
                      <NextDate date={r.nextHearing?.date} disposed={r.status.disposed} today={today} />
                    </td>
                    <td className={cn(td, "w-36")}>
                      <Subscribers tracked={tracked} n={n} />
                    </td>
                    <td className={cn(td, "hidden w-48 xl:table-cell")}>
                      {r.source.kind !== "sample" && <Pill value={r.source.kind} />}
                      {r.source.kind !== "sample" && <div className="mt-1 text-[0.8125rem] text-muted-foreground">{r.source.provider}</div>}
                      <div className="tnum text-[0.8125rem] whitespace-nowrap text-muted-foreground">checked {fmtTime(r.source.observedAt)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Phones: one card per case. */}
            <ul className="divide-y md:hidden">
              {rows.map(({ r, tracked, subs: n, stage, pos, title }) => (
                <li key={r.cnr} className="px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/case/${r.cnr}?lang=en`} className="min-w-0 font-semibold hover:text-stamp hover:underline">
                      {title}
                    </Link>
                    {r.source.kind !== "sample" && <Pill value={r.source.kind} />}
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{r.court.name}</p>
                  <p className="text-[0.8125rem] text-muted-foreground">
                    <span className="tnum">{r.cnr}</span> · {r.caseType.label}
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-[0.8125rem] text-muted-foreground">Next hearing</dt>
                      <dd className="mt-0.5">
                        <NextDate date={r.nextHearing?.date} disposed={r.status.disposed} today={today} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[0.8125rem] text-muted-foreground">Reminders</dt>
                      <dd className="mt-0.5">
                        <Subscribers tracked={tracked} n={n} />
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[0.8125rem] text-muted-foreground">Stage</dt>
                      <dd className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-medium">{stage}</span>
                        <Steps index={pos.index} total={pos.steps.length} done={pos.done} />
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </>
  );
}
