import Link from "next/link";
import { CalendarDays, Check, Clock, Globe, HandHelping, HeartHandshake, Timer } from "lucide-react";
import { LANGS, isLang } from "@/core/i18n/languages";
import { todayIst } from "@/core/speech/format";
import type { Slots } from "@/core/domain/types";
import { Bars, Seg, Tag, lastDays, perDay } from "@/components/console/kit";
import { AnimatedNumber } from "@/components/console/animated-number";
import { SearchBox } from "@/components/console/filters";
import { fmtDayWith, fmtWith, istDay } from "@/components/console/ui";
import { QueueActions } from "@/components/lawyer/forms";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerQueue } from "@/services/lawyer-service";
import { VolunteerVoiceActions } from "@/components/voice/lawyer-actions";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Volunteer queue" };

type Item = Awaited<ReturnType<typeof lawyerQueue.list>>[number];
const f = (iso: string, o: Intl.DateTimeFormatOptions) => (iso.length === 10 ? fmtDayWith(iso, o) : fmtWith(iso, o));
const langName = (l: string) => (isLang(l) ? LANGS[l].english : l);
const slotsOf = (a: Item) => (a.details.slots ?? {}) as Slots;
const said = (a: Item) => String(a.details.said ?? "");
const courtOf = (a: Item) => {
  const s = slotsOf(a);
  return s.caseType ?? s.court;
};
const ago = (iso: string) => {
  const h = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 3600_000));
  return h < 1 ? "under an hour" : h < 48 ? `${h} ${h === 1 ? "hour" : "hours"}` : `${Math.round(h / 24)} days`;
};
const KIND = { find_case: "Find their case", legal_aid: "Free legal help" } as const;

export default async function LawyerVolunteer({ searchParams }: { searchParams: Promise<{ show?: string; lang?: string; kind?: string; q?: string }> }) {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const sp = await searchParams;
  const showDone = sp.show === "done";
  const q = (sp.q ?? "").trim().toLowerCase();
  const all = await lawyerQueue.list();
  const open = all.filter((a) => a.status === "open").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const done = all.filter((a) => a.status !== "open" && a.claimedBy === lawyer.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const langs = [...new Set(open.map((a) => a.lang))];
  const kinds = [...new Set(open.map((a) => a.kind))];
  const lang = langs.find((l) => l === sp.lang);
  const kind = kinds.find((k) => k === sp.kind);
  const pool = showDone ? done : open;
  const rows = pool.filter((a) => (!lang || a.lang === lang) && (!kind || a.kind === kind) && (!q || `${said(a)} ${courtOf(a) ?? ""} ${slotsOf(a).district ?? ""}`.toLowerCase().includes(q)));
  const taken = all.filter((a) => a.claimedBy && a.updatedAt > a.createdAt);
  const avgHours = taken.length ? taken.reduce((s, a) => s + (Date.parse(a.updatedAt) - Date.parse(a.createdAt)), 0) / taken.length / 3600_000 : undefined;
  const myLangs = [...new Set(done.map((a) => a.lang))].map(langName);
  const days = lastDays(14);
  const href = (p: Record<string, string | undefined>) => {
    const next = { show: showDone ? "done" : undefined, lang, kind, q: q || undefined, ...p };
    const s = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => Boolean(e[1])));
    return `/lawyer/volunteer${s.size ? `?${s}` : ""}`;
  };
  const today = todayIst();
  // "Accept the next request", for the page mic: the one waiting longest that nobody has taken.
  const waitingLongest = open.find((a) => !a.claimedBy);

  const pill = (active: boolean) => cn("press inline-flex h-6 items-center rounded-full border px-2.5 text-[0.75rem] font-medium transition-colors", active ? "border-forest bg-forest text-on-forest" : "border-rule text-ink hover:bg-ledger");

  return (
    <>
      <VolunteerVoiceActions next={waitingLongest ? { id: waitingLongest.id, said: said(waitingLongest).slice(0, 200) } : undefined} />
      <header className="enter mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-forest-soft px-2.5 py-1 text-[0.75rem] font-semibold text-forest">
            <HeartHandshake className="size-3.5" aria-hidden /> Free legal help
          </p>
          <h1 className="display text-[2.75rem] leading-none text-ink sm:text-[3.25rem]">Volunteer queue</h1>
          <p className="mt-3 text-[0.9375rem] text-ink2">People who asked Tareekh for free legal help and could not be helped by the machine alone. Take one, help for free, and mark it done. Please don&apos;t offer paid services from here.</p>
        </div>
        <Seg
          label="Show"
          items={[
            { href: href({ show: undefined }), label: "Waiting", active: !showDone, count: open.length },
            { href: href({ show: "done" }), label: "Done by you", active: showDone, count: done.length },
          ]}
        />
      </header>

      <section aria-label="Queue in numbers" className="mb-6 grid grid-cols-2 overflow-hidden rounded-2xl border border-rule bg-sheet lg:grid-cols-4">
        {[
          { icon: Clock, label: "Waiting", value: <AnimatedNumber value={open.length} />, hint: open[0] ? `Oldest waiting ${ago(open[0].createdAt)}` : "Everyone has been helped" },
          { icon: Check, label: "Done by you", value: <AnimatedNumber value={done.length} />, hint: done.at(-1) ? `Since ${f(done.at(-1)!.updatedAt, { month: "long", year: "numeric" })}` : "Take your first request", spark: perDay(done, (a) => istDay(a.updatedAt), days) },
          { icon: Timer, label: "Average wait", value: avgHours === undefined ? "—" : avgHours < 48 ? `${Math.max(1, Math.round(avgHours))} h` : `${Math.round(avgHours / 24)} days`, hint: "Before a lawyer takes it" },
          { icon: Globe, label: "Your languages", value: <AnimatedNumber value={myLangs.length} />, hint: myLangs.length ? myLangs.join(", ") : "From the requests you take" },
        ].map((s, i) => (
          <div key={s.label} className={cn("p-5", i % 2 === 1 && "border-l border-rule", i >= 2 && "border-t border-rule lg:border-t-0", i === 2 && "lg:border-l")}>
            <p className="label flex items-center gap-2 text-ink2">
              <s.icon className="size-3.5" aria-hidden /> {s.label}
            </p>
            <div className="mt-2 flex items-end justify-between gap-3">
              <p className="display tnum text-[2.5rem] leading-none">{s.value}</p>
              {s.spark && <Bars values={s.spark} className="w-16" height={28} />}
            </div>
            <p className="mt-2 truncate text-[0.8125rem] text-ink2">{s.hint}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          {rows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-rule px-5 py-10 text-center text-sm text-ink2">
              {showDone ? "You have not finished a request yet." : pool.length ? "No request matches these filters." : "Everyone has been helped. Thank you."}
            </p>
          ) : (
            <ul className="space-y-4">
              {rows.map((a, i) => {
                const mine = a.claimedBy === lawyer.id;
                const s = slotsOf(a);
                const where = [courtOf(a), s.district].filter(Boolean).join(" · ");
                return (
                  <li key={a.id} className={cn("arrive enter rounded-2xl border bg-sheet p-6", mine && a.status === "open" ? "border-forest" : "border-rule")} style={{ animationDelay: `${i * 50}ms` }}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-2 font-mono text-[0.6875rem] tracking-[0.06em] text-ink2 uppercase">
                        <HandHelping className="size-3.5" aria-hidden />
                        {KIND[a.kind]}
                        {where && ` · ${where}`}
                      </p>
                      {a.status !== "open" ? (
                        <Tag tone="soft">
                          <Check className="size-3" aria-hidden /> Done {f(a.updatedAt, { day: "numeric", month: "short" })}
                        </Tag>
                      ) : mine ? (
                        <Tag tone="forest">Taken by you</Tag>
                      ) : a.claimedBy ? (
                        <Tag tone="outline">Taken by {a.claimedByName ?? "another lawyer"}</Tag>
                      ) : (
                        <Tag tone="marigold" dot>
                          Waiting
                        </Tag>
                      )}
                    </div>
                    <blockquote className="display mt-4 text-[1.375rem] leading-snug text-ink [overflow-wrap:anywhere]" lang={a.lang}>
                      “{said(a)}”
                    </blockquote>
                    <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[0.625rem] tracking-[0.06em] text-ink2 uppercase">
                      <span className="inline-flex items-center gap-1.5">
                        <Globe className="size-3" aria-hidden /> {langName(a.lang)}
                      </span>
                      {a.status === "open" && (
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="size-3" aria-hidden /> Waiting {ago(a.createdAt)}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="size-3" aria-hidden /> {istDay(a.createdAt) === today ? "Today" : f(a.createdAt, { weekday: "short", day: "numeric", month: "short" })}
                      </span>
                      {a.resolvedCnr && <span className="text-forest">Found · {a.resolvedCnr}</span>}
                    </p>
                    {a.status === "open" && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
                        {!mine && <p className="text-[0.8125rem] text-ink2">How to reach the person shows once you take the case.</p>}
                        <QueueActions id={a.id} mine={mine} taken={Boolean(a.claimedBy)} reach={mine && a.contact ? (a.contact.startsWith("tg:") ? { telegram: true } : { phone: a.contact }) : undefined} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside className="space-y-4">
          <section aria-labelledby="find-h" className="rounded-2xl border border-rule bg-sheet p-5">
            <h2 id="find-h" className="label mb-3 text-ink2">
              Find a case
            </h2>
            <SearchBox name="q" placeholder="Search what people said" label="Search requests" />
            {langs.length > 0 && (
              <>
                <p className="label mt-4 mb-2 text-ink2">Language</p>
                <div className="flex flex-wrap gap-1.5">
                  {langs.map((l) => (
                    <Link key={l} href={href({ lang: lang === l ? undefined : l })} className={pill(lang === l)} aria-current={lang === l ? "true" : undefined}>
                      {langName(l)}
                    </Link>
                  ))}
                  <Link href={href({ lang: undefined })} className={pill(!lang)}>
                    Any
                  </Link>
                </div>
              </>
            )}
            {kinds.length > 0 && (
              <>
                <p className="label mt-4 mb-2 text-ink2">Kind of help</p>
                <div className="flex flex-wrap gap-1.5">
                  {kinds.map((k) => (
                    <Link key={k} href={href({ kind: kind === k ? undefined : k })} className={pill(kind === k)} aria-current={kind === k ? "true" : undefined}>
                      {KIND[k]}
                    </Link>
                  ))}
                  <Link href={href({ kind: undefined })} className={pill(!kind)}>
                    All
                  </Link>
                </div>
              </>
            )}
          </section>

          <section aria-labelledby="done-h" className="overflow-hidden rounded-2xl border border-rule bg-sheet">
            <div className="flex items-center gap-2 border-b border-rule px-5 py-4">
              <Check className="size-4 text-forest" aria-hidden />
              <h2 id="done-h" className="text-[0.9375rem] font-semibold">
                Done by you
              </h2>
              <span className="tnum rounded-full bg-ledger px-2 font-mono text-[0.6875rem] text-ink2">{done.length}</span>
              {done.length > 3 && (
                <Link href={href({ show: "done" })} className="ml-auto text-[0.8125rem] font-semibold text-forest hover:underline">
                  See all
                </Link>
              )}
            </div>
            {done.length === 0 ? (
              <p className="px-5 py-4 text-sm text-ink2">Requests you finish show here.</p>
            ) : (
              <ul className="stagger divide-y divide-rule">
                {done.slice(0, 3).map((a) => (
                  <li key={a.id} className="arrive flex items-center gap-3 px-5 py-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-forest-soft font-mono text-[0.625rem] text-forest" aria-hidden>
                      {langName(a.lang).slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.875rem] font-semibold">{KIND[a.kind]}</span>
                      <span className="block truncate font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">{a.resolvedCnr ?? langName(a.lang)}</span>
                    </span>
                    <span className="font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">{f(a.updatedAt, { day: "numeric", month: "short" })}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {done.length > 0 && (
            <section className="rounded-2xl bg-forest p-5 text-on-forest">
              <p className="display text-[1.375rem] leading-snug">
                {done.length} {done.length === 1 ? "person" : "people"} had a lawyer because of you.
              </p>
              <p className="mt-2 text-[0.8125rem] opacity-80">Thank you for giving your time for free.</p>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
