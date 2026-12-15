import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Bell, Mic, ShieldCheck } from "lucide-react";
import { speech } from "@/adapters";
import { isCaseId, normalizeCnr } from "@/core/cnr/cnr";
import { MORE } from "@/core/diary/words-more";
import { isLang, LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { caseCard } from "@/services/case-card";
import { myCase, summaryFor } from "@/services/my-case";
import { ownerOfUser } from "@/services/accounts";
import { pageUser } from "@/components/app/require-account";
import { SignIn } from "@/components/app/sign-in";
import { demoPersonLogin } from "@/services/person-demo";
import { CaseWorkspace } from "@/components/app/case-workspace";
import { ListenButton, RemindForm } from "@/components/app/case-actions";
import { TelegramLink } from "@/components/app/telegram-link";
import { DocLang } from "@/components/app/doc-lang";
import { CaseTopActions } from "@/components/app/case-top-actions";
import { SourceStamp } from "@/components/app/source-stamp";
import { CASE_PAGE } from "@/core/i18n/case-page";
import { COMMAND_WORDS } from "@/core/voice-commands/words";
import { CaseVoiceActions } from "@/components/voice/app-actions";
import { CaseAbout, CaseAdvice } from "@/components/app/case-about";
import { aboutCase } from "@/core/grounding/case-about";
import { composeAdvice } from "@/core/grounding/templates";
import { ADVICE } from "@/core/i18n/advice-words";
import { caseStories } from "@/platform/repositories/case-stories";
import { PageMicSlot } from "@/components/voice/page-mic";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ cnr: string }>; searchParams: Promise<{ lang?: string; tab?: string; view?: string; console?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Case ${normalizeCnr((await params).cnr)}` };
}

export default async function CasePage({ params, searchParams }: Props) {
  const cnr = normalizeCnr((await params).cnr);
  const { lang: langParam, tab, view, console: inConsole } = await searchParams;
  const lang = isLang(langParam) ? langParam : "hi";
  if (!isCaseId(cnr)) notFound();
  // From the console: the court record only, read-only, nobody's own updates or reminders.
  const staff = view === "record";
  // The staff view lives in the console now (/console/case/…): old links go there.
  if (staff && !inConsole) redirect(`/console/case/${cnr}${isLang(langParam) ? `?lang=${langParam}` : ""}`);
  const user = staff ? null : await pageUser();
  if (!staff && !user) return <SignIn lang={isLang(langParam) ? langParam : undefined} demo={await demoPersonLogin()} />;
  const res = await myCase(user ? ownerOfUser(user) : undefined, cnr);
  if (!res) notFound();
  const card = await caseCard(res.base, lang, { outdated: res.outdated, diary: res.entries });
  const summary = summaryFor(res, lang);
  // What the case is about (the record, then their own words) and what they can do now.
  const owner = user ? ownerOfUser(user) : undefined;
  const story = owner ? await caseStories.get(owner, cnr).catch(() => undefined) : undefined;
  const aboutLines = aboutCase(res.record, lang, { own: Boolean(res.own), stage: false });
  const lead = ADVICE[lang]?.lead ?? "";
  const advice = composeAdvice(res.record, lang).replace(lead, "").trim();
  // Only a clip already stored (free). A new one is made when Listen is tapped.
  const audio = await speech.cached(summary, lang).catch(() => null);
  const l = ui(lang);

  const own = card.cnr.startsWith("PAPER-");
  const bcp47 = LANGS[lang].bcp47;
  const nextShort = card.next ? new Intl.DateTimeFormat(bcp47, { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${card.next.date}T00:00:00+05:30`)) : undefined;
  const meta = [own ? undefined : `CNR ${card.displayCnr}`, card.court, card.caseType].filter(Boolean).join(" · ");
  const c = CASE_PAGE[lang];
  const parties = card.petitioner && card.respondent ? c.against(card.petitioner, card.respondent) : undefined;
  const running = runningFor(card.stats.daysPending, bcp47, l.days);
  // What the page mic says for "next date", "last time" and "the order".
  const cw = COMMAND_WORDS[lang];
  const voice = {
    next: card.next ? cw.nextIs(`${card.next.label}, ${card.next.relative}`, card.next.what) : undefined,
    last: card.last ? cw.lastWas(card.last.label, card.last.what) : undefined,
    order: card.latestOrder ? cw.orderSays(card.latestOrder.label, (card.latestOrder.plain ?? card.latestOrder.text).slice(0, 600)) : undefined,
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-16 sm:px-6 lg:px-10 lg:pt-0" lang={lang}>
      <DocLang lang={lang} />
      <CaseVoiceActions lang={lang} cnr={res.record.cnr} next={voice.next} last={voice.last} order={voice.order} canRemind={!staff && !res.own && Boolean(card.next)} about={aboutLines.join(" ")} story={story} own={!staff} />
      {/* Where this page sits, and a question about this case: its own chat, opened on this case. */}
      <div className="-mx-4 flex min-h-14 items-center justify-between gap-3 border-b border-rule px-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <p className="label hidden min-w-0 truncate sm:block">
          <Link href={staff ? "/console/cases" : `/cases?lang=${lang}`} className="hover:text-ink">
            {staff ? "Console · court record, read only" : l.myCases}
          </Link>
          <span className="px-2 text-rule" aria-hidden>
            /
          </span>
          <span className="text-ink">{card.title}</span>
        </p>
        {/* On the smallest phones the question link gives way, so the bar never runs off the screen. */}
        <div className="flex min-w-0 flex-1 items-center justify-between gap-1 sm:flex-none sm:shrink-0 sm:justify-end sm:gap-2">
          {!staff && <Link href={`/?case=${res.record.cnr}&lang=${lang}`} className="press -ml-2 inline-flex h-10 min-w-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-forest hover:bg-forest-soft sm:ml-0">
            <ArrowLeft className="size-4 shrink-0 sm:hidden" aria-hidden />
            <Mic className="hidden size-4 shrink-0 sm:block" aria-hidden /> <span className="min-w-0 truncate">{l.newQuestion}</span>
          </Link>}
          <CaseTopActions lang={lang} title={card.title} text={summary} />
        </div>
      </div>

      {/* The case, as the diary's page heading: its number, its name, the three numbers that matter. */}
      <header className="page-rise mt-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="min-w-0">
          <p className="label tnum flex flex-wrap items-center gap-x-3 gap-y-1.5 [overflow-wrap:anywhere]">
            <span>{meta}</span>
            {/* How fresh this is, where it's seen first, not only on the Sources tab. */}
            <SourceStamp kind={card.source.kind} observedAt={card.source.observedAt} bcp47={bcp47} outdated={card.outdated} labels={l} />
          </p>
          <div className="mt-2 flex items-center gap-3"><h1 className="min-w-0 display text-[2.6rem] leading-[1] text-ink [overflow-wrap:anywhere] sm:text-[4rem]">{card.title}</h1><PageMicSlot /></div>
          {parties && <p className="mt-3 text-[1rem] text-ink2 [overflow-wrap:anywhere]">{parties}</p>}
        </div>
        <dl className="tnum grid w-full grid-cols-3 divide-x divide-rule rounded-2xl border bg-sheet sm:w-auto sm:shrink-0">
          <Stat label={l.nextDate} value={nextShort ?? "—"} />
          <Stat label={l.hearings} value={String(card.stats.hearings)} />
          <Stat label={c.running} value={running ?? "—"} />
        </dl>
      </header>

      {/* What to do next, before anything else: the date, where, and one button to be reminded. */}
      {!staff && (
        <div className="mt-7">
          <CaseAdvice
            lang={lang}
            cnr={cnr}
            text={advice}
            next={card.next ? { label: card.next.label, weekday: card.next.weekday, relative: card.next.relative, what: card.next.what } : undefined}
            court={card.next ? card.court : undefined}
            canRemind={!res.own && Boolean(card.next)}
            labels={{ nextDate: l.nextDate, remind: l.remind }}
          />
        </div>
      )}

      <div className="mt-8">
        <CaseWorkspace
          initial={card}
          lang={lang}
          tab={tab}
          summary={summary}
          listen={<ListenButton text={summary} lang={lang} audioUrl={audio?.url} cnr={cnr} />}
          readOnly={staff}
          about={<CaseAbout lang={lang} cnr={cnr} lines={aboutLines} story={story} canWrite={!staff} />}
          remind={
            staff ? null : <section id="remind" className="scroll-mt-6 space-y-4 rounded-2xl border bg-sheet p-5" aria-labelledby="remind-title">
              <h2 id="remind-title" className="label flex items-center gap-2">
                <Bell className="size-3.5 text-forest" aria-hidden /> {c.reminders}
              </h2>
              <p className="text-sm text-ink2">{l.remindHint}</p>
              {res.own ? <p className="text-sm text-ink/80">{MORE[lang].ownRemind}</p> : <RemindForm cnr={cnr} lang={lang} disabled={!card.next} />}
              <TelegramLink cnr={cnr} lang={lang} />
            </section>
          }
          help={
            /* Free legal help: the one dark panel, the number large. */
            <a href="tel:15100" className="press block rounded-2xl bg-forest p-5 text-on-forest hover:bg-forest/95">
              <span className="block font-mono text-[0.6875rem] tracking-[0.06em] uppercase opacity-80">{l.legalHelp}</span>
              <span className="display tnum mt-1 block text-[2.75rem] leading-none">15100</span>
              <span className="mt-2 block text-sm leading-snug opacity-90">
                {l.lsa} · {l.callNow}
              </span>
            </a>
          }
        />
      </div>

      <p className="mt-10 flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {l.disclaimer}
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center px-2 py-3 text-center sm:min-w-[7.5rem] sm:px-4">
      <dt className="label order-2 mt-1.5 text-[0.625rem] [overflow-wrap:anywhere]">{label}</dt>
      <dd className="display order-1 text-[1.5rem] leading-none text-ink [overflow-wrap:anywhere] sm:text-[2rem] sm:whitespace-nowrap">{value}</dd>
    </div>
  );
}

/** How long the case has run: days for a new one, then months, then years. */
function runningFor(days: number | undefined, bcp47: string, dayWords: (n: number) => string): string | undefined {
  if (days === undefined) return undefined;
  if (days < 60) return dayWords(days);
  const months = Math.round(days / 30.44);
  const unit = months < 36 ? { unit: "month", n: months } : { unit: "year", n: Math.round((days / 365.25) * 10) / 10 };
  return new Intl.NumberFormat(bcp47, { style: "unit", unit: unit.unit, unitDisplay: "short", maximumFractionDigits: 1 }).format(unit.n);
}
