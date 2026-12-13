import Link from "next/link";
import { BellRing, Check, Clock, NotebookPen, Plus } from "lucide-react";
import { todayIst } from "@/core/speech/format";
import { Seg, Tag, btn } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { daysBetween, fmtDayWith } from "@/components/console/ui";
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
        <section aria-labelledby="list-h" className="min-w-0">
          <h2 id="list-h" className="sr-only">
            Reminders and notes
          </h2>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Seg
              label="Show"
              items={[
                { href: "/lawyer/reminders", label: "Pending", active: show === "upcoming", count: upcoming.length },
                { href: "/lawyer/reminders?show=sent", label: "Sent", active: show === "sent", count: past.length },
                { href: "/lawyer/reminders?show=all", label: "All", active: show === "all", count: sent.length },
              ]}
            />
            {past.length > 0 && (
              <p className="tnum font-mono text-[0.6875rem] tracking-[0.05em] text-ink2 uppercase">
                {seen} of {past.length} sent seen
              </p>
            )}
          </div>
          {rows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-rule px-5 py-10 text-center text-sm text-ink2">
              {show === "upcoming" ? "Nothing pending. Add a reminder for a client's next hearing." : "No reminders yet."}
            </p>
          ) : (
            <ul className="space-y-3">
              {rows.map((m) => {
                const ahead = m.sendOn > today;
                const d = daysBetween(today, m.sendOn);
                return (
                  <li key={m.id} className="enter flex gap-4 rounded-2xl border border-rule bg-sheet p-4 sm:p-5">
                    <div className={cn("grid w-14 shrink-0 place-items-center self-start rounded-xl py-2 text-center", ahead ? "bg-marigold-soft text-ink" : "bg-ledger text-ink")}>
                      <span className="font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">{f(m.sendOn, { month: "short" })}</span>
                      <span className="display tnum text-[1.5rem] leading-none">{f(m.sendOn, { day: "numeric" })}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <Link href={`/lawyer/cases/${m.linkId}`} className="text-[0.9375rem] font-semibold underline-offset-4 hover:underline">
                          {m.clientName}
                        </Link>
                        {titles.get(m.linkId) && <span className="text-[0.8125rem] text-ink2">{titles.get(m.linkId)}</span>}
                      </div>
                      <p className="mt-1.5 text-[0.9375rem] leading-relaxed whitespace-pre-line text-ink [overflow-wrap:anywhere]">{m.text}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Tag tone="ledger">
                          {m.kind === "reminder" ? <BellRing className="size-3" aria-hidden /> : <NotebookPen className="size-3" aria-hidden />}
                          {m.kind === "reminder" ? "Reminder" : "Note"}
                        </Tag>
                        {ahead ? (
                          <Tag tone="outline">
                            <Clock className="size-3" aria-hidden /> {d === 1 ? "Shows tomorrow" : `Shows in ${d} days`}
                          </Tag>
                        ) : m.seenAt ? (
                          <Tag tone="soft">
                            <Check className="size-3" aria-hidden /> Seen
                          </Tag>
                        ) : (
                          <Tag tone="marigold" dot>
                            {d === 0 ? "Sent today · not seen yet" : "Not seen yet"}
                          </Tag>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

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
