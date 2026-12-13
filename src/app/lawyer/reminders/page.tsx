import Link from "next/link";
import { BellRing, Check, Clock, NotebookPen, Plus } from "lucide-react";
import { todayIst } from "@/core/speech/format";
import { Seg, Tag, btn } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { daysBetween, td, th, fmtDayWith } from "@/components/console/ui";
import { MessageForm } from "@/components/lawyer/forms";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerSide, MESSAGES_PER_DAY } from "@/services/lawyer-service";
import { RemindersVoiceActions } from "@/components/voice/lawyer-actions";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reminders" };

const f = (iso: string, o: Intl.DateTimeFormatOptions) => fmtDayWith(iso, o);
const shortTitle = (t: string) =>
  t
    .split(/\s+vs?\.?\s+/i)
    .map((p) => p.trim().split(/\s+/).at(-1) ?? p)
    .join(" v. ");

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
  // Pending: still to be shown, on a later day. Sent: on the client's page already (today or before).
  const upcoming = sent.filter((m) => m.sendOn > today);
  const past = sent.filter((m) => m.sendOn <= today);
  const rows = (show === "upcoming" ? upcoming : show === "sent" ? past : sent).slice().sort((a, b) => (show === "upcoming" ? a.sendOn.localeCompare(b.sendOn) : b.sendOn.localeCompare(a.sendOn)));
  const seen = past.filter((m) => m.seenAt).length;
  // "Read my reminders", for the page mic: the next few coming up.
  const coming = upcoming.slice().sort((a, b) => a.sendOn.localeCompare(b.sendOn)).slice(0, 5);
  return (
    <>
      <RemindersVoiceActions coming={coming.map((m) => ({ sendOn: m.sendOn, clientName: m.clientName, text: m.text }))} upcoming={upcoming.length} sent={past.length} today={today} />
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
          <div className="grid gap-4 md:grid-cols-2">
            {[
              { id: "pending", title: "Pending", hint: "Shown on their page on a later day", items: upcoming.slice().sort((x, y) => x.sendOn.localeCompare(y.sendOn)), href: "/lawyer/reminders" },
              { id: "sent", title: "Sent", hint: `${seen} of ${past.length} seen`, items: past.slice().sort((x, y) => y.sendOn.localeCompare(x.sendOn)), href: "/lawyer/reminders?show=sent" },
            ].map((p) => (
              <section key={p.id} aria-labelledby={`${p.id}-h`} className="enter rounded-2xl border border-rule bg-sheet p-5">
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <h2 id={`${p.id}-h`} className="text-[0.9375rem] font-semibold">
                    {p.title} <span className="tnum ml-1 font-mono text-[0.75rem] font-normal text-ink2">{p.items.length}</span>
                  </h2>
                  <p className="font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">{p.hint}</p>
                </div>
                {p.items.length === 0 ? (
                  <p className="text-sm text-ink2">{p.id === "pending" ? "Nothing waiting to be shown." : "Nothing sent yet."}</p>
                ) : (
                  <ul className="divide-y divide-rule">
                    {p.items.slice(0, 5).map((m) => (
                      <li key={m.id} className="flex items-start justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <Link href={`/lawyer/cases/${m.linkId}`} className="text-[0.875rem] font-semibold underline-offset-4 hover:underline">
                            {m.clientName}
                          </Link>
                          <p className="truncate text-[0.8125rem] text-ink2">{m.text}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="tnum font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">{f(m.sendOn, { day: "numeric", month: "short" })}</p>
                          {p.id === "sent" && (m.seenAt ? <Tag tone="soft"><Check className="size-3" aria-hidden /> Seen</Tag> : <Tag tone="marigold" dot>Not yet</Tag>)}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {p.items.length > 5 && (
                  <Link href={p.href} className="mt-2 inline-block text-[0.8125rem] font-medium text-forest hover:underline">
                    See all {p.items.length}
                  </Link>
                )}
              </section>
            ))}
          </div>

          <section aria-labelledby="list-h">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 id="list-h" className="sr-only">
                Reminders and notes
              </h2>
              <Seg
                label="Show"
                items={[
                  { href: "/lawyer/reminders", label: "Pending", active: show === "upcoming", count: upcoming.length },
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
                          <tr key={m.id} className="arrive enter border-b border-rule transition-colors duration-220 last:border-0 hover:bg-ledger/40">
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
