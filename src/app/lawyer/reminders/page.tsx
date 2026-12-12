import Link from "next/link";
import { BellRing, Check, Clock, NotebookPen, Plus } from "lucide-react";
import { todayIst } from "@/core/speech/format";
import { Seg, Tag, btn } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { daysBetween, td, th } from "@/components/console/ui";
import { MessageForm } from "@/components/lawyer/forms";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerSide, MESSAGES_PER_DAY } from "@/services/lawyer-service";
import { RemindersVoiceActions } from "@/components/voice/lawyer-actions";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reminders" };

const f = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...o, timeZone: "Asia/Kolkata" }).format(new Date(`${iso.slice(0, 10)}T12:00:00+05:30`));
const shortTitle = (t: string) =>
  t
    .split(/\s+vs?\.?\s+/i)
    .map((p) => p.trim().split(/\s+/).at(-1) ?? p)
    .join(" v. ");
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export default async function LawyerReminders({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const sp = await searchParams;
  const show = sp.show === "sent" || sp.show === "all" ? sp.show : "upcoming";
  const [cases, sent] = await Promise.all([lawyerSide.cases(lawyer.id), lawyerSide.messages(lawyer.id)]);
  const today = todayIst();
  const titles = new Map(cases.map((c) => [c.id, shortTitle(c.title)]));
  const clients = cases
    .filter((c) => !c.disposed)
    .map((c) => ({ id: c.id, label: `${c.clientName} · ${shortTitle(c.title)}`, nextDate: c.nextDate, lang: c.lang }));
  const upcoming = sent.filter((m) => m.sendOn >= today);
  const past = sent.filter((m) => m.sendOn < today || (m.sendOn === today && m.seenAt));
  const rows = (show === "upcoming" ? upcoming : show === "sent" ? past : sent).slice().sort((a, b) => (show === "upcoming" ? a.sendOn.localeCompare(b.sendOn) : b.sendOn.localeCompare(a.sendOn)));
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const seen = past.filter((m) => m.seenAt).length;
  // "Read my reminders", for the page mic: the next few coming up.
  const coming = upcoming.slice().sort((a, b) => a.sendOn.localeCompare(b.sendOn)).slice(0, 5);
  const fmtDay = (iso: string) => new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date(`${iso}T12:00:00+05:30`));
  const readOut = coming.length
    ? `${coming.length === 1 ? "One reminder" : `${upcoming.length} reminders`} coming up. ${coming.map((m) => `${m.sendOn === today ? "Today" : fmtDay(m.sendOn)}, to ${m.clientName}: ${m.text}`).join(". ")}.`
    : `No reminders coming up. You have sent ${past.length}.`;

  return (
    <>
      <RemindersVoiceActions answer={readOut.slice(0, 780)} />
      <TopActions>
        <Link href="#new-reminder" className={btn.forest}>
          <Plus aria-hidden /> New reminder
        </Link>
      </TopActions>

      <header className="enter mb-6">
        <h1 className="display text-[2.75rem] leading-none text-ink sm:text-[3.25rem]">Reminders</h1>
        <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink2">
          Reminders and notes show on your client&apos;s case page in Tareekh on the day you choose, read out in their language. Up to {MESSAGES_PER_DAY} a day.
        </p>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="week-h" className="rounded-2xl border border-rule bg-sheet p-5">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 id="week-h" className="text-[0.9375rem] font-semibold">
                This week{" "}
                <span className="tnum ml-1 font-mono text-[0.625rem] font-normal tracking-[0.05em] text-ink2 uppercase">
                  {f(week[0]!, { day: "numeric" })} – {f(week[6]!, { day: "numeric", month: "short" })}
                </span>
              </h2>
              <p className="font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">
                {upcoming.filter((m) => m.sendOn <= week[6]).length} to show · {seen} seen so far
              </p>
            </div>
            <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {week.map((day, i) => {
                const items = upcoming.filter((m) => m.sendOn === day);
                return (
                  <li key={day} className={cn("enter min-h-28 rounded-xl p-2.5", i === 0 ? "bg-ink text-paper" : items.length ? "border border-rule bg-paper" : "border border-dashed border-rule")} style={{ animationDelay: `${i * 40}ms` }}>
                    <p className={cn("font-mono text-[0.625rem] tracking-[0.05em] uppercase", i === 0 ? "text-paper/70" : "text-ink2")}>{i === 0 ? "Today" : f(day, { weekday: "short" })}</p>
                    <p className="display tnum text-[1.5rem] leading-tight">{f(day, { day: "numeric" })}</p>
                    <ul className="mt-1.5 space-y-1">
                      {items.slice(0, 3).map((m) => (
                        <li key={m.id}>
                          <Link href={`/lawyer/cases/${m.linkId}`} className={cn("block truncate rounded-md px-1.5 py-0.5 text-[0.6875rem] font-semibold", m.kind === "reminder" ? "bg-marigold text-on-marigold" : "bg-forest-soft text-forest")}>
                            {m.clientName.split(" ")[0]}
                          </Link>
                        </li>
                      ))}
                      {items.length > 3 && <li className="px-1.5 text-[0.6875rem] text-ink2">+{items.length - 3} more</li>}
                    </ul>
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-labelledby="list-h">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 id="list-h" className="sr-only">
                Reminders and notes
              </h2>
              <Seg
                label="Show"
                items={[
                  { href: "/lawyer/reminders", label: "Upcoming", active: show === "upcoming", count: upcoming.length },
                  { href: "/lawyer/reminders?show=sent", label: "Sent", active: show === "sent", count: past.length },
                  { href: "/lawyer/reminders?show=all", label: "All", active: show === "all", count: sent.length },
                ]}
              />
            </div>
            <div className="overflow-hidden rounded-2xl border border-rule bg-sheet">
              {rows.length === 0 ? (
                <p className="px-5 py-8 text-sm text-ink2">{show === "upcoming" ? "Nothing scheduled. Add a reminder for a client's next hearing." : "No reminders yet."}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[40rem]">
                    <thead>
                      <tr>
                        <th className={th}>Shown on</th>
                        <th className={th}>Client</th>
                        <th className={th}>Message</th>
                        <th className={th}>Seen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((m) => {
                        const ahead = m.sendOn > today;
                        const d = daysBetween(today, m.sendOn);
                        return (
                          <tr key={m.id} className="enter border-b border-rule transition-colors duration-220 last:border-0 hover:bg-ledger/40">
                            <td className={cn(td, "tnum whitespace-nowrap")}>
                              <span className={cn(ahead && "font-semibold")}>{f(m.sendOn, { weekday: "short", day: "numeric", month: "short" })}</span>
                              <span className="mt-0.5 block font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">{d === 0 ? "Today" : d === 1 ? "Tomorrow" : d > 1 ? `In ${d} days` : `${-d} days ago`}</span>
                            </td>
                            <td className={td}>
                              <Link href={`/lawyer/cases/${m.linkId}`} className="font-semibold underline-offset-4 hover:underline">
                                {m.clientName}
                              </Link>
                              <span className="mt-0.5 block font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">{titles.get(m.linkId)}</span>
                            </td>
                            <td className={cn(td, "[overflow-wrap:anywhere]")}>
                              <span className="flex items-center gap-1.5 font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">
                                {m.kind === "reminder" ? <BellRing className="size-3" aria-hidden /> : <NotebookPen className="size-3" aria-hidden />}
                                {m.kind}
                              </span>
                              <span className="mt-0.5 block text-[0.875rem]">{m.text}</span>
                            </td>
                            <td className={td}>
                              {ahead ? (
                                <Tag tone="outline">
                                  <Clock className="size-3" aria-hidden /> Scheduled
                                </Tag>
                              ) : m.seenAt ? (
                                <Tag tone="soft">
                                  <Check className="size-3" aria-hidden /> Seen
                                </Tag>
                              ) : (
                                <Tag tone="marigold" dot>
                                  Not yet
                                </Tag>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section id="new-reminder" aria-labelledby="new-h" className="scroll-mt-24 rounded-2xl border border-rule bg-sheet p-5">
            <h2 id="new-h" className="mb-4 text-[0.9375rem] font-semibold">
              New reminder
            </h2>
            {clients.length === 0 ? <p className="text-sm text-ink2">Add a client first. Reminders go to a client&apos;s case page.</p> : <MessageForm clients={clients} today={today} />}
          </section>
        </aside>
      </div>
    </>
  );
}
