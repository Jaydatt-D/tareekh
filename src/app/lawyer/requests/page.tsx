import Link from "next/link";
import { ArrowRight, Check, Clock, Send, Timer, X } from "lucide-react";
import { stageText } from "@/core/lexicon/stages";
import { todayIst } from "@/core/speech/format";
import { Bars, Seg, Tag, btn, lastDays, perDay, type Tone } from "@/components/console/kit";
import { AnimatedNumber } from "@/components/console/animated-number";
import { SearchBox } from "@/components/console/filters";
import { TopActions } from "@/components/console/topbar";
import { daysBetween, fmtClock, istDay, td, th, fmtDayWith } from "@/components/console/ui";
import { RemindButton, SendAgainButton } from "@/components/lawyer/forms";
import { nudgedToday } from "@/services/lawyer-todo";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerSide, REQUEST_DAYS, type UpdateRequest } from "@/services/lawyer-service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Updates sent" };

const f = (iso: string, o: Intl.DateTimeFormatOptions) => fmtDayWith(iso, o);
const shortTitle = (t: string) =>
  t
    .split(/\s+vs?\.?\s+/i)
    .map((p) => p.trim().split(/\s+/).at(-1) ?? p)
    .join(" v. ");
const clock = () => Date.now();
const LIFE_MS = REQUEST_DAYS * 86_400_000;
type Status = UpdateRequest["status"];
const PILL: Record<Status, { text: string; tone: Tone; dot?: boolean }> = {
  pending: { text: "Waiting", tone: "marigold", dot: true },
  accepted: { text: "Accepted", tone: "soft" },
  declined: { text: "Declined", tone: "verm" },
  expired: { text: "Expired", tone: "outline" },
};

function sentAt(iso: string, today: string) {
  const d = daysBetween(today, istDay(iso));
  return d === 0 ? `Today, ${fmtClock(iso)}` : d === -1 ? `Yesterday, ${fmtClock(iso)}` : f(istDay(iso), { day: "numeric", month: "short" });
}

function oldestDay(iso: string, today: string) {
  const d = daysBetween(today, istDay(iso));
  return d === 0 ? "today" : d === -1 ? "yesterday" : `on ${f(istDay(iso), { day: "numeric", month: "short" })}`;
}

function leftText(ms: number) {
  const h = Math.max(0, Math.floor(ms / 3600_000));
  return h >= 48 ? `${Math.floor(h / 24)} days left` : `${h} h left`;
}

/** How long the client took: "Same day", "Next day", "In 3 h". */
function took(r: UpdateRequest) {
  if (!r.decidedAt) return undefined;
  const ms = Date.parse(r.decidedAt) - Date.parse(r.createdAt);
  if (ms < 12 * 3600_000) return `In ${Math.max(1, Math.round(ms / 3600_000))} h`;
  const d = daysBetween(istDay(r.createdAt), istDay(r.decidedAt));
  return d === 0 ? "Same day" : d === 1 ? "Next day" : `After ${d} days`;
}

function What({ r }: { r: UpdateRequest }) {
  const parts: { k: string; v: string }[] = [];
  if (r.draft.nextDate) parts.push({ k: "Date", v: f(r.draft.nextDate, { weekday: "short", day: "numeric", month: "short" }) });
  if (r.draft.stage) parts.push({ k: "Stage", v: stageText(r.draft.stage, "en").name });
  if (parts.length === 0 && r.draft.note) parts.push({ k: "Note", v: `“${r.draft.note}”` });
  return (
    <span className="block space-y-0.5">
      {parts.map((p) => (
        <span key={p.k} className="flex items-center gap-2">
          <span className="w-10 font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">{p.k}</span>
          <ArrowRight className="size-3.5 text-ink2" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{p.v}</span>
        </span>
      ))}
    </span>
  );
}

export default async function LawyerRequests({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const sp = await searchParams;
  const status = (["pending", "accepted", "declined", "expired"] as const).find((s) => s === sp.status);
  const q = (sp.q ?? "").trim().toLowerCase();
  const [all, cases, sentMessages] = await Promise.all([lawyerSide.requests(lawyer.id), lawyerSide.cases(lawyer.id), lawyerSide.messages(lawyer.id)]);
  const titles = new Map(cases.map((c) => [c.id, shortTitle(c.title)]));
  const today = todayIst();
  const now = clock();
  const since30 = new Date(now - 30 * 86_400_000).toISOString();
  const count = (s: Status, recent = false) => all.filter((r) => r.status === s && (!recent || (r.decidedAt ?? r.createdAt) >= since30)).length;
  const waiting = all.filter((r) => r.status === "pending").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const days = lastDays(14);
  const acceptedPerDay = perDay(
    all.filter((r) => r.status === "accepted"),
    (r) => (r.decidedAt ? istDay(r.decidedAt) : undefined),
    days,
  );
  const rows = all.filter((r) => (!status || r.status === status) && (!q || `${r.clientName} ${titles.get(r.linkId) ?? ""}`.toLowerCase().includes(q)));
  const href = (s?: Status) => `/lawyer/requests?${new URLSearchParams({ ...(s ? { status: s } : {}), ...(q ? { q } : {}) })}`;

  return (
    <>
      <TopActions>
        <Link href="/lawyer/cases" className={btn.forest}>
          <Send aria-hidden /> Send an update
        </Link>
      </TopActions>

      <header className="enter mb-6">
        <h1 className="display text-[2.75rem] leading-none text-ink sm:text-[3.25rem]">Updates sent</h1>
        <p className="mt-3 text-[0.9375rem] text-ink2">Every date or stage change you asked a client to approve. Nothing changes on their case until they say yes.</p>
      </header>

      <section aria-label="Answers in numbers" className="mb-6 grid grid-cols-2 overflow-hidden rounded-2xl border border-rule bg-sheet lg:grid-cols-4">
        {[
          { icon: Clock, label: "Waiting", value: waiting.length, hint: waiting[0] ? `Oldest sent ${oldestDay(waiting[0].createdAt, today)}` : "Nobody to wait for" },
          { icon: Check, label: "Accepted", value: count("accepted", true), hint: "Last 30 days", spark: acceptedPerDay },
          { icon: X, label: "Declined", value: count("declined", true), hint: "Last 30 days" },
          { icon: Timer, label: "Expired", value: count("expired", true), hint: `Not answered in ${REQUEST_DAYS} days` },
        ].map((s, i) => (
          <div key={s.label} className={cn("p-5", i % 2 === 1 && "border-l border-rule", i >= 2 && "border-t border-rule lg:border-t-0", i === 2 && "lg:border-l")}>
            <p className="label flex items-center gap-2 text-ink2">
              <s.icon className="size-3.5" aria-hidden /> {s.label}
            </p>
            <div className="mt-2 flex items-end justify-between gap-3">
              <p className="display tnum text-[2.5rem] leading-none">
                <AnimatedNumber value={s.value} />
              </p>
              {s.spark && <Bars values={s.spark} className="w-20" height={26} />}
            </div>
            <p className="mt-2 text-[0.8125rem] text-ink2">{s.hint}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Seg
              label="Answer"
              items={[
                { href: href(), label: "All", active: !status },
                { href: href("pending"), label: "Waiting", active: status === "pending" },
                { href: href("accepted"), label: "Accepted", active: status === "accepted" },
                { href: href("declined"), label: "Declined", active: status === "declined" },
                { href: href("expired"), label: "Expired", active: status === "expired" },
              ]}
            />
            <SearchBox name="q" placeholder="Search a client" label="Search a client" className="ml-auto min-w-48 flex-1 sm:max-w-64" />
          </div>
          <div className="overflow-hidden rounded-2xl border border-rule bg-sheet">
            {rows.length === 0 ? (
              <p className="px-5 py-8 text-sm text-ink2">{all.length === 0 ? "You have not sent any updates yet. Open a client's case to send one." : "No update matches."}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem]">
                  <thead>
                    <tr>
                      <th className={th}>Client</th>
                      <th className={th}>Update</th>
                      <th className={th}>Sent</th>
                      <th className={th}>Answer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const left = Date.parse(r.createdAt) + LIFE_MS - now;
                      const fresh = Boolean(r.decidedAt && now - Date.parse(r.decidedAt) < 10 * 60_000);
                      return (
                        <tr key={r.id} className={cn("arrive", fresh && "row-warm", "border-b border-rule transition-colors duration-220 last:border-0 hover:bg-ledger/40", r.status === "pending" && "bg-forest-soft/40")}>
                          <td className={td}>
                            <Link href={`/lawyer/cases/${r.linkId}`} className="font-semibold underline-offset-4 hover:underline">
                              {r.clientName}
                            </Link>
                            <span className="mt-0.5 block font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">{titles.get(r.linkId)}</span>
                          </td>
                          <td className={td}>
                            <What r={r} />
                          </td>
                          <td className={cn(td, "tnum whitespace-nowrap")}>{sentAt(r.createdAt, today)}</td>
                          <td className={td}>
                            <span className={cn("inline-block", fresh && "pill-swap")}>
                              <Tag tone={PILL[r.status].tone} dot={PILL[r.status].dot}>
                                {PILL[r.status].text}
                              </Tag>
                            </span>
                            <span className={cn("mt-1 block font-mono text-[0.625rem] tracking-[0.05em] uppercase", r.status === "pending" && left < 86_400_000 ? "text-verm" : "text-ink2")}>
                              {r.status === "pending" ? leftText(left) : r.status === "expired" ? "Not answered" : took(r)}
                            </span>
                            {(r.status === "expired" || r.status === "declined") && <SendAgainButton linkId={r.linkId} draft={r.draft} />}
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

        <aside className="space-y-4">
          <section aria-labelledby="waiting-h" className="rounded-2xl border border-rule bg-sheet p-4">
            <h2 id="waiting-h" className="mb-3 flex items-center gap-2 px-1 text-[0.9375rem] font-semibold">
              <Clock className="size-4 text-ink2" aria-hidden /> Waiting on clients
              <span className="tnum rounded-full bg-ledger px-2 font-mono text-[0.6875rem] text-ink2">{waiting.length}</span>
            </h2>
            {waiting.length === 0 ? (
              <p className="px-1 pb-1 text-sm text-ink2">Every client has answered.</p>
            ) : (
              <ul className="space-y-2.5">
                {waiting.map((r) => {
                  const left = Date.parse(r.createdAt) + LIFE_MS - now;
                  const urgent = left < 86_400_000;
                  const used = Math.min(1, Math.max(0, 1 - left / LIFE_MS));
                  return (
                    <li key={r.id} className="arrive rounded-xl border border-rule bg-paper p-3.5">
                      <p className="flex items-baseline justify-between gap-2">
                        <Link href={`/lawyer/cases/${r.linkId}`} className="truncate font-semibold hover:underline">
                          {r.clientName}
                        </Link>
                        <span className={cn("shrink-0 font-mono text-[0.625rem] tracking-[0.05em] uppercase", urgent ? "text-verm" : "text-ink2")}>{leftText(left)}</span>
                      </p>
                      <p className="mt-1 text-[0.8125rem] text-ink2">
                        {r.draft.nextDate ? `Next hearing to ${f(r.draft.nextDate, { weekday: "short", day: "numeric", month: "short" })}` : r.draft.stage ? `Stage to ${stageText(r.draft.stage, "en").name}` : "A note for them"}
                      </p>
                      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-ledger" role="meter" aria-label="Time used before it expires" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used * 100)}>
                        <span className={cn("bar-grow-x block h-full rounded-full", urgent ? "bg-verm" : "bg-marigold")} style={{ width: `${Math.max(4, used * 100)}%` }} />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-[0.5625rem] tracking-[0.05em] text-ink2 uppercase">Sent {sentAt(r.createdAt, today)}</span>
                        {nudgedToday(r.linkId, r.createdAt, sentMessages, today) ? (
                          <span className="flex items-center gap-2">
                            <Tag tone="soft">
                              <Check className="size-3" aria-hidden /> Reminded today
                            </Tag>
                            <RemindButton linkId={r.linkId} name={r.clientName} />
                          </span>
                        ) : (
                          <RemindButton linkId={r.linkId} name={r.clientName} />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section aria-labelledby="how-h" className="rounded-2xl bg-ledger p-5">
            <h2 id="how-h" className="label text-forest">
              How approval works
            </h2>
            <ol className="mt-3 space-y-2.5 text-[0.875rem]">
              {["Your client sees the update on their case page, in their language.", "They say yes or no. A yes puts it on their case.", `No answer in ${REQUEST_DAYS} days and it expires. You can send it again.`].map((t, i) => (
                <li key={i} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2">
                  <span className="tnum font-mono text-[0.6875rem] text-ink2">0{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </>
  );
}
