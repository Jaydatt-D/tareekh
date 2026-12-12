import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { stageText } from "@/core/lexicon/stages";
import { todayIst } from "@/core/speech/format";
import { Card, Seg, Tag, btn, type Tone } from "@/components/console/kit";
import { SearchBox } from "@/components/console/filters";
import { TopActions } from "@/components/console/topbar";
import { daysBetween, td, th } from "@/components/console/ui";
import { AddClientForm } from "@/components/lawyer/forms";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerSide, type ClientCase } from "@/services/lawyer-service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clients' cases" };

const f = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...o, timeZone: "Asia/Kolkata" }).format(new Date(`${iso.slice(0, 10)}T12:00:00+05:30`));
const shortTitle = (t: string) =>
  t
    .split(/\s+vs?\.?\s+/i)
    .map((p) => p.trim().split(/\s+/).at(-1) ?? p)
    .join(" v. ");
const LATE = new Set(["arguments", "judgment", "orders"]);
const stageTone = (c: ClientCase): Tone => (c.disposed ? "outline" : c.stage && LATE.has(c.stage) ? "marigold" : "soft");

type Show = "running" | "waiting" | "decided";

export default async function LawyerCases({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const sp = await searchParams;
  const show: Show = sp.show === "waiting" || sp.show === "decided" ? sp.show : "running";
  const q = (sp.q ?? "").trim().toLowerCase();
  const cases = await lawyerSide.cases(lawyer.id);
  const today = todayIst();
  const counts = { running: cases.filter((c) => !c.disposed).length, waiting: cases.filter((c) => c.pending > 0).length, decided: cases.filter((c) => c.disposed).length };
  const rows = cases
    .filter((c) => (show === "decided" ? c.disposed : show === "waiting" ? c.pending > 0 : !c.disposed))
    .filter((c) => !q || `${c.clientName} ${c.title} ${c.cnr}`.toLowerCase().includes(q));
  const href = (s: Show) => `/lawyer/cases?${new URLSearchParams({ ...(s !== "running" ? { show: s } : {}), ...(q ? { q } : {}) })}`;

  return (
    <>
      <TopActions>
        <a href="#add-client" className={btn.forest}>
          <Plus aria-hidden /> Add a client
        </a>
      </TopActions>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <header className="enter mb-6">
            <p className="label text-forest">
              {cases.length} client{cases.length === 1 ? "" : "s"}
            </p>
            <h1 className="display mt-2 text-[2.75rem] leading-none text-ink sm:text-[3.25rem]">Clients&apos; cases</h1>
            <p className="mt-3 text-[0.9375rem] text-ink2">Every case a client has shared with you, soonest hearing first.</p>
          </header>

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <SearchBox name="q" placeholder="Search a client or CNR" label="Search a client or CNR" className="min-w-56 flex-1" />
            <Seg
              label="Show"
              items={[
                { href: href("running"), label: "Running", active: show === "running", count: counts.running },
                { href: href("waiting"), label: "Waiting", active: show === "waiting", count: counts.waiting },
                { href: href("decided"), label: "Decided", active: show === "decided", count: counts.decided },
              ]}
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-rule bg-sheet">
            {rows.length === 0 ? (
              <p className="px-5 py-8 text-sm text-ink2">{cases.length === 0 ? "No clients yet. Ask a client for the code from their case page." : "No case matches."}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem]">
                  <thead>
                    <tr>
                      <th className={th}>Client</th>
                      <th className={th}>Case</th>
                      <th className={th}>Next hearing</th>
                      <th className={th}>Stage</th>
                      <th className={cn(th, "w-10")}>
                        <span className="sr-only">Open</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((c, i) => {
                      const d = c.nextDate ? daysBetween(today, c.nextDate) : undefined;
                      return (
                        <tr key={c.id} className="enter group relative border-b border-rule transition-colors duration-200 last:border-0 hover:bg-ledger/40" style={{ animationDelay: `${i * 30}ms` }}>
                          <td className={td}>
                            <Link href={`/lawyer/cases/${c.id}`} className="font-semibold after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                              {c.clientName}
                            </Link>
                            <span className="tnum mt-0.5 block font-mono text-[0.6875rem] text-ink2">{c.cnr}</span>
                          </td>
                          <td className={td}>
                            <span className="block">{shortTitle(c.title) || "—"}</span>
                            <span className="block truncate text-[0.8125rem] text-ink2">{c.court}</span>
                          </td>
                          <td className={cn(td, "tnum whitespace-nowrap")}>
                            {c.disposed ? (
                              <span className="text-ink2">Decided</span>
                            ) : c.nextDate && d !== undefined ? (
                              <>
                                <span className="font-semibold">{f(c.nextDate, { weekday: "short", day: "numeric", month: "short" })}</span>
                                <span className={cn("mt-0.5 block font-mono text-[0.625rem] uppercase", d <= 3 ? "text-verm" : "text-ink2")}>{d === 0 ? "Today" : d === 1 ? "Tomorrow" : d < 0 ? `${-d} days ago` : `In ${d} days`}</span>
                              </>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className={td}>
                            <span className="flex flex-wrap gap-1.5">
                              <Tag tone={stageTone(c)} dot={!c.disposed}>
                                {c.disposed ? "Decided" : c.stage ? stageText(c.stage, "en").name : "Not listed"}
                              </Tag>
                              {c.pending > 0 && <Tag tone="ink">{c.pending} waiting</Tag>}
                            </span>
                          </td>
                          <td className={cn(td, "text-right")}>
                            <ChevronRight className="inline size-4 text-ink2 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-4 xl:pt-1">
          <section id="add-client" aria-labelledby="add-client-h" className="scroll-mt-24 rounded-2xl border border-rule bg-sheet p-6">
            <p className="label text-ink2">Add a client</p>
            <h2 id="add-client-h" className="display mt-2 text-[2rem] leading-[1.05] text-ink">
              Enter their 6-digit code
            </h2>
            <p className="mt-3 mb-5 text-[0.875rem] text-ink2">Your client finds it on their case page under “Your lawyer”. It works once, for 30 minutes.</p>
            <AddClientForm />
            <p className="mt-4 text-[0.8125rem] text-ink2">The client sees your name and enrolment number, and can remove you any time.</p>
          </section>
          <Card className="border-0 bg-ledger">
            <p className="label text-forest">What you can see</p>
            <p className="mt-2 text-[0.875rem]">Only cases a client shared with you. Their conversations with Tareekh stay private.</p>
          </Card>
        </aside>
      </div>
    </>
  );
}
