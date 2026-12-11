import Link from "next/link";
import { BellRing, CalendarDays, FileClock, HandHelping, Users } from "lucide-react";
import { stageText } from "@/core/lexicon/stages";
import type { StageCode } from "@/core/domain/types";
import { todayIst } from "@/core/speech/format";
import { PageTitle, Panel, Stat } from "@/components/console/ui";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerOverview, lawyerSide } from "@/services/lawyer-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview" };

const weekday = (iso: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${iso}T12:00:00+05:30`));
const dayNum = (iso: string) => Number(iso.slice(8, 10));
const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${iso}T12:00:00+05:30`));

export default async function LawyerHome() {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const [o, cases] = await Promise.all([lawyerOverview(lawyer.id), lawyerSide.cases(lawyer.id)]);
  const today = todayIst();
  const peak = Math.max(1, ...o.week.map((d) => d.count));
  const stagePeak = Math.max(1, ...o.byStage.map((s) => s.count));
  const answered = o.accepted30 + o.declined30;
  const soon = cases.filter((c) => !c.disposed && c.nextDate && c.nextDate >= today).slice(0, 5);

  return (
    <>
      <PageTitle title={`Good to see you, ${lawyer.name.replace(/^Adv\.\s*/, "")}`} description="Your clients' cases at a glance. Clients choose you from their case page, and they accept every update you send." />

      <Panel className="grid grid-cols-2 divide-x divide-y lg:grid-cols-4 lg:divide-y-0">
        <Stat label="Clients" value={o.clients} icon={<Users />} hint={o.disposed ? `${o.disposed} case${o.disposed === 1 ? "" : "s"} decided` : "All cases running"} />
        <Stat label="Hearings this week" value={o.week.reduce((n, d) => n + d.count, 0)} icon={<CalendarDays />} hint="Next 7 days" />
        <Stat label="Waiting for clients" value={o.pending} icon={<FileClock />} tone={o.pending ? "warn" : undefined} hint="Updates not yet accepted" />
        <Stat label="Volunteer requests" value={o.queueOpen} icon={<HandHelping />} hint={o.queueOldestHours !== undefined ? `Oldest waiting ${o.queueOldestHours} h` : "Nobody waiting"} />
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Hearings in the next 7 days">
          <div className="flex h-56 items-end gap-2 px-5 pt-6 pb-4" role="img" aria-label={o.week.map((d) => `${weekday(d.day)} ${d.count}`).join(", ")}>
            {o.week.map((d) => (
              <div key={d.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                <span className="tnum text-sm font-semibold">{d.count || ""}</span>
                <div className="w-full max-w-12 rounded-t-md bg-ink transition-[height] duration-500" style={{ height: `${(d.count / peak) * 70}%`, minHeight: d.count ? 6 : 2, opacity: d.count ? 1 : 0.12 }} />
                <span className={`text-xs ${d.day === today ? "font-semibold text-ink" : "text-muted-foreground"}`}>
                  {d.day === today ? "Today" : weekday(d.day)}
                  <span className="tnum block text-center">{dayNum(d.day)}</span>
                </span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Cases by stage">
          <ul className="space-y-3 px-5 py-5">
            {o.byStage.map((s) => (
              <li key={s.stage}>
                <div className="flex justify-between text-sm">
                  <span>{stageText(s.stage as StageCode, "en").name}</span>
                  <span className="tnum font-semibold">{s.count}</span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-muted">
                  <div className="h-2 rounded-full bg-ink" style={{ width: `${(s.count / stagePeak) * 100}%` }} />
                </div>
              </li>
            ))}
            {o.byStage.length === 0 && <li className="text-sm text-muted-foreground">No running cases yet.</li>}
          </ul>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="Client answers, last 30 days">
          <div className="px-5 py-5">
            <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${o.accepted30} accepted, ${o.declined30} declined, ${o.pending} waiting`}>
              {answered + o.pending > 0 && (
                <>
                  <div className="bg-ink" style={{ width: `${(o.accepted30 / (answered + o.pending)) * 100}%` }} />
                  <div className="bg-ink/40" style={{ width: `${(o.declined30 / (answered + o.pending)) * 100}%` }} />
                </>
              )}
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <div>
                <dt className="text-muted-foreground">Accepted</dt>
                <dd className="tnum text-xl font-semibold">{o.accepted30}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Declined</dt>
                <dd className="tnum text-xl font-semibold">{o.declined30}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Waiting</dt>
                <dd className="tnum text-xl font-semibold">{o.pending}</dd>
              </div>
            </dl>
          </div>
        </Panel>

        <Panel title="Reminders, last 7 days">
          <div className="px-5 py-5">
            <div className="flex items-baseline gap-2">
              <BellRing className="size-5 self-center text-muted-foreground" aria-hidden />
              <span className="tnum text-3xl font-semibold">{o.messages7}</span>
              <span className="text-sm text-muted-foreground">sent</span>
            </div>
            <div className="mt-4 h-2 rounded-full bg-muted">
              <div className="h-2 rounded-full bg-ink" style={{ width: `${o.messages7 ? (o.messagesSeen7 / o.messages7) * 100 : 0}%` }} />
            </div>
            <p className="tnum mt-2 text-sm text-muted-foreground">
              {o.messagesSeen7} of {o.messages7} seen by the client
            </p>
          </div>
        </Panel>

        <Panel title="Volunteer queue">
          <div className="px-5 py-5">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-muted-foreground">Waiting</dt>
                <dd className="tnum text-3xl font-semibold">{o.queueOpen}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Taken by you</dt>
                <dd className="tnum text-3xl font-semibold">{o.queueMine}</dd>
              </div>
            </dl>
            <Link href="/lawyer/volunteer" className="mt-4 inline-block text-sm font-medium underline underline-offset-4">
              Open the queue
            </Link>
          </div>
        </Panel>
      </div>

      <Panel title="Coming up" className="mt-6">
        {soon.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">No hearings coming up. Add a client from “Clients&apos; cases”.</p>
        ) : (
          <ul className="divide-y">
            {soon.map((c) => (
              <li key={c.id}>
                <Link href={`/lawyer/cases/${c.id}`} className="grid gap-1 px-5 py-3.5 hover:bg-muted/40 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                  <span className="tnum font-semibold">{c.nextDate === today ? "Today" : fmt(c.nextDate!)}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.title}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {c.clientName} · {c.court}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground">{c.stage ? stageText(c.stage, "en").name : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
