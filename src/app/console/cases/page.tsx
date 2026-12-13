import Link from "next/link";
import { Download, Phone, Radar, Send } from "lucide-react";
import { isLang, LANGS } from "@/core/i18n/languages";
import { caseRows, disposedThisMonth, filterRows, type CaseRow, type CaseView } from "@/services/console-cases";
import { ActionButton } from "@/components/console/actions";
import { CaseRowMenu, SearchBox, SelectFilter } from "@/components/console/filters";
import { btn, Seg, Tag } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { Empty, fmtDate, PageTitle, td, th, tr } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cases" };

const PER_PAGE = 25;
const VIEWS: { key: CaseView; label: string }[] = [
  { key: "all", label: "All" },
  { key: "tracked", label: "Tracked" },
  { key: "week", label: "This week" },
  { key: "disposed", label: "Disposed" },
];
const CHANNEL = { telegram: { label: "Telegram", icon: Send }, whatsapp: { label: "Phone number", icon: Phone }, call: { label: "Call", icon: Phone } } as const;

function StagePill({ row }: { row: CaseRow }) {
  if (row.done) return <Tag tone="ledger">Disposed</Tag>;
  const tone = row.stageKey === "arguments" || row.stageKey === "judgment" ? "marigold" : "soft";
  return (
    <Tag tone={tone} dot>
      {row.stage}
    </Tag>
  );
}

function NextHearing({ row }: { row: CaseRow }) {
  if (row.done) return <span className="text-[0.8125rem] text-ink2">Decided</span>;
  if (!row.next) return <span className="text-[0.8125rem] text-ink2">No date yet</span>;
  const d = row.daysLeft ?? 0;
  return (
    <span className="whitespace-nowrap">
      <span className="tnum block text-[0.875rem] font-semibold">{fmtDate(row.next)}</span>
      <span className={cn("font-mono text-[0.625rem] tracking-[0.05em] uppercase", d >= 0 && d <= 3 ? "text-verm" : "text-ink2")}>
        {d === 0 ? "Today" : d === 1 ? "Tomorrow" : d > 0 ? `In ${d} d` : `${-d} d ago`}
      </span>
    </span>
  );
}

function Reminders({ row }: { row: CaseRow }) {
  if (!row.channel) return <span className="text-[0.8125rem] text-ink2">Off</span>;
  const c = CHANNEL[row.channel];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-rule px-2 py-1 text-[0.75rem] font-medium whitespace-nowrap" title={`${row.people} ${row.people === 1 ? "person" : "people"}`}>
      <c.icon className="size-3.5 text-forest" aria-hidden />
      {c.label}
      {row.people > 1 && <span className="tnum text-ink2">+{row.people - 1}</span>}
    </span>
  );
}

export default async function ConsoleCases({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await consoleAllowed())) return null;
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const view = (VIEWS.some((v) => v.key === one("view")) || one("view") === "nodate" ? one("view") : "all") as CaseView;
  const all = await caseRows();
  const rows = filterRows(all, { view, q: one("q"), stage: one("stage"), lang: one("lang") });
  const page = Math.max(1, Number(one("page")) || 1);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const tracked = all.filter((x) => x.tracked).length;
  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ view: view === "all" ? undefined : view, q: one("q"), stage: one("stage"), lang: one("lang"), ...extra })) if (v) p.set(k, v);
    return p.size ? `?${p}` : "";
  };
  const chips = [
    { n: all.filter((x) => x.daysLeft !== undefined && x.daysLeft >= 0 && x.daysLeft <= 7).length, label: "Hearing this week", view: "week", tone: "bg-marigold-soft border-marigold/50" },
    { n: all.filter((x) => !x.done && !x.next).length, label: "No date yet", view: "nodate", tone: "bg-sheet" },
    { n: all.filter((x) => x.people > 0).length, label: "Reminders on", view: "tracked", tone: "bg-sheet" },
    { n: disposedThisMonth(all), label: "Disposed this month", view: "disposed", tone: "bg-sheet" },
  ];
  const stages = [...new Set(all.map((x) => x.stage))].sort();
  const langs = [...new Set(all.flatMap((x) => x.langs))];

  return (
    <>
      <TopActions>
        <a href={`/api/v1/console/cases${qs({})}`} className={btn.ghost} download>
          <Download aria-hidden /> Export CSV
        </a>
        <ActionButton url="/api/v1/console/watch" label="Run Case Watch now" variant="outline" icon={<Radar aria-hidden />} />
      </TopActions>
      <PageTitle
        eyebrow={`${all.length.toLocaleString("en-IN")} cases · ${tracked.toLocaleString("en-IN")} tracked`}
        title="Cases"
        description="Every case Tareekh has looked up. Tracked cases are checked when you run Case Watch, and the people who asked get reminders."
      />

      <ul className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Summary">
        {chips.map((c) => (
          <li key={c.label}>
            <Link href={`/console/cases?view=${c.view}`} className={cn("press flex items-baseline gap-3 rounded-xl border border-rule px-4 py-3 hover:border-forest/40", c.tone)}>
              <span className="display tnum text-[1.75rem] leading-none">{c.n}</span>
              <span className="text-[0.84375rem] text-ink2">{c.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox placeholder="Search by CNR, party or court" label="Search cases" className="min-w-56 flex-1 basis-64" />
        <Seg label="Show" items={VIEWS.map((v) => ({ href: `/console/cases${v.key === "all" ? "" : `?view=${v.key}`}`, label: v.label, active: view === v.key }))} />
        <SelectFilter name="stage" label="Stage" icon options={stages.map((s) => ({ value: s, label: s }))} />
        <SelectFilter name="lang" label="Language" options={langs.map((l) => ({ value: l, label: isLang(l) ? LANGS[l].english : l }))} />
      </div>

      <section className="overflow-hidden rounded-2xl border border-rule bg-sheet" aria-label="Cases">
        {shown.length === 0 ? (
          <Empty>{all.length === 0 ? "No cases yet. Ask about a case in the voice app and it will appear here." : "No case matches these filters."}</Empty>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[56rem]">
                <thead>
                  <tr>
                    <th className={th}>Case</th>
                    <th className={cn(th, "w-48")}>Court</th>
                    <th className={cn(th, "w-32")}>Stage</th>
                    <th className={cn(th, "w-32")}>Next hearing</th>
                    <th className={cn(th, "w-32")}>Reminders</th>
                    <th className={cn(th, "w-24")}>Source</th>
                    <th className={cn(th, "w-12")}>
                      <span className="sr-only">More</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="stagger">
                  {shown.map((row, i) => (
                    <tr key={row.cnr} className={cn("arrive", tr, i === 0 && page === 1 && row.daysLeft !== undefined && row.daysLeft >= 0 && row.daysLeft <= 3 && "bg-forest-soft/35")}>
                      <td className={cn(td, "py-3")}>
                        <Link href={`/console/case/${row.cnr}?lang=en`} className="block text-[0.90625rem] font-semibold hover:text-forest hover:underline">
                          {row.title}
                        </Link>
                        <span className="tnum font-mono text-[0.625rem] tracking-[0.04em] text-ink2">{row.cnr}</span>
                      </td>
                      <td className={cn(td, "py-3 text-[0.8125rem] text-ink2")}>{row.court}</td>
                      <td className={cn(td, "py-3")}>
                        <StagePill row={row} />
                      </td>
                      <td className={cn(td, "py-3")}>
                        <NextHearing row={row} />
                      </td>
                      <td className={cn(td, "py-3")}>
                        <Reminders row={row} />
                      </td>
                      <td className={cn(td, "py-3 font-mono text-[0.6875rem] text-ink2")}>{row.family ? "Family" : row.source}</td>
                      <td className={cn(td, "py-2.5")}>
                        <CaseRowMenu cnr={row.cnr} title={row.title} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="stagger divide-y divide-rule md:hidden">
              {shown.map((row) => (
                <li key={row.cnr} className="arrive space-y-2 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/console/case/${row.cnr}?lang=en`} className="min-w-0 font-semibold hover:text-forest hover:underline">
                      {row.title}
                    </Link>
                    <StagePill row={row} />
                  </div>
                  <p className="text-[0.8125rem] text-ink2">
                    <span className="tnum font-mono text-[0.6875rem]">{row.cnr}</span> · {row.court}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <NextHearing row={row} />
                    <Reminders row={row} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule px-5 py-3">
          <p className="text-[0.8125rem] text-ink2">
            Showing <span className="tnum font-medium text-ink">{shown.length}</span> of <span className="tnum font-medium text-ink">{rows.length.toLocaleString("en-IN")}</span>
          </p>
          <div className="flex gap-2">
            {page > 1 ? (
              <Link href={`/console/cases${qs({ page: String(page - 1) })}`} className={btn.ghost}>
                Previous
              </Link>
            ) : (
              <span className={cn(btn.ghost, "pointer-events-none opacity-40")} aria-disabled>
                Previous
              </span>
            )}
            {page < pages ? (
              <Link href={`/console/cases${qs({ page: String(page + 1) })}`} className={btn.outline}>
                Next
              </Link>
            ) : (
              <span className={cn(btn.outline, "pointer-events-none opacity-40")} aria-disabled>
                Next
              </span>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
