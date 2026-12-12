import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, unstable_rethrow } from "next/navigation";
import { ArrowLeft, Bell, Mic } from "lucide-react";
import { speech } from "@/adapters";
import { isCaseId, normalizeCnr } from "@/core/cnr/cnr";
import { MORE } from "@/core/diary/words-more";
import { isLang, LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { caseCard } from "@/services/case-card";
import { myCase, ownerOf, sessionFrom, summaryFor } from "@/services/my-case";
import { CaseWorkspace } from "@/components/app/case-workspace";
import { ListenButton, RemindForm } from "@/components/app/case-actions";
import { TelegramLink } from "@/components/app/telegram-link";
import { DocLang } from "@/components/app/doc-lang";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ cnr: string }>; searchParams: Promise<{ lang?: string; tab?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Case ${normalizeCnr((await params).cnr)}` };
}

/** Whose page it is (the cookie the app sets): their updates, or the case they added. */
async function pageSession(): Promise<string | undefined> {
  try {
    return sessionFrom(await headers(), (await cookies()).get("tareekh_sid")?.value);
  } catch (err) {
    unstable_rethrow(err);
    // Drawn outside a request (a test): no one's own updates.
    return undefined;
  }
}

export default async function CasePage({ params, searchParams }: Props) {
  const cnr = normalizeCnr((await params).cnr);
  const { lang: langParam, tab } = await searchParams;
  const lang = isLang(langParam) ? langParam : "hi";
  if (!isCaseId(cnr)) notFound();
  const res = await myCase(await ownerOf(await pageSession()), cnr);
  if (!res) notFound();
  const card = await caseCard(res.base, lang, { outdated: res.outdated, diary: res.entries });
  const summary = summaryFor(res, lang);
  // Only a clip already stored (free). A new one is made when Listen is tapped.
  const audio = await speech.cached(summary, lang).catch(() => null);
  const l = ui(lang);

  const own = card.cnr.startsWith("PAPER-");
  const bcp47 = LANGS[lang].bcp47;
  const nextShort = card.next ? new Intl.DateTimeFormat(bcp47, { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${card.next.date}T00:00:00+05:30`)) : undefined;
  const meta = [own ? undefined : `CNR ${card.displayCnr}`, card.court, card.caseType].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-16 sm:px-6 lg:px-10 lg:pt-0" lang={lang}>
      <DocLang lang={lang} />
      {/* Where this page sits, and a question about this case: its own chat, opened on this case. */}
      <div className="-mx-4 flex min-h-14 items-center justify-between gap-3 border-b border-rule px-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <p className="label hidden min-w-0 truncate sm:block">
          <Link href={`/cases?lang=${lang}`} className="hover:text-ink">
            {l.myCases}
          </Link>
          <span className="px-2 text-rule" aria-hidden>
            /
          </span>
          <span className="text-ink">{card.title}</span>
        </p>
        <Link href={`/?case=${res.record.cnr}&lang=${lang}`} className="press -ml-2 inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-forest hover:bg-forest-soft sm:ml-0">
          <ArrowLeft className="size-4 sm:hidden" aria-hidden />
          <Mic className="hidden size-4 sm:block" aria-hidden /> {l.newQuestion}
        </Link>
      </div>

      {/* The case, as the diary's page heading: its number, its name, the three numbers that matter. */}
      <header className="page-rise mt-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="min-w-0">
          <p className="label tnum [overflow-wrap:anywhere]">{meta}</p>
          <h1 className="display mt-2 text-[2.6rem] leading-[1] text-ink [overflow-wrap:anywhere] sm:text-[4rem]">{card.title}</h1>
        </div>
        <dl className="tnum grid w-full grid-cols-3 divide-x divide-rule rounded-2xl border bg-sheet sm:w-auto sm:shrink-0">
          <Stat label={l.nextDate} value={nextShort ?? "—"} />
          <Stat label={l.hearings} value={String(card.stats.hearings)} />
          <Stat label={l.pending} value={card.stats.daysPending !== undefined ? l.days(card.stats.daysPending) : "—"} />
        </dl>
      </header>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        {/* What Tareekh would say, then the case file */}
        <div className="min-w-0 space-y-5">
          <section className="rounded-2xl border bg-sheet p-5 sm:p-6" aria-label={l.listen}>
            <p className="label text-forest">{l.listen}</p>
            <p className="mt-2 text-[1.15rem] leading-relaxed text-ink sm:text-[1.25rem]">{summary}</p>
            <div className="mt-4">
              <ListenButton text={summary} lang={lang} audioUrl={audio?.url} cnr={cnr} />
            </div>
          </section>
          <CaseWorkspace initial={card} lang={lang} tab={tab} />
        </div>

        {/* Things to do: stays in view beside the file on wide screens */}
        <aside className="space-y-5 lg:sticky lg:top-6 lg:row-span-2" aria-label={l.remind}>
          <section className="rounded-2xl border bg-sheet p-5" aria-labelledby="remind">
            <h2 id="remind" className="label flex items-center gap-2">
              <Bell className="size-3.5 text-forest" aria-hidden /> {l.remind}
            </h2>
            <p className="mt-2 text-sm text-ink2">{l.remindHint}</p>
            <div className="mt-4">
              {res.own ? <p className="text-sm text-ink/80">{MORE[lang].ownRemind}</p> : <RemindForm cnr={cnr} lang={lang} disabled={!card.next} />}
            </div>
          </section>
          <TelegramLink cnr={cnr} lang={lang} framed />
          {/* Free legal help: the one dark panel, the number large. */}
          <a href="tel:15100" className="press block rounded-2xl bg-forest p-5 text-on-forest hover:bg-forest/95">
            <span className="block font-mono text-[0.6875rem] tracking-[0.06em] uppercase opacity-80">{l.legalHelp}</span>
            <span className="display tnum mt-1 block text-[2.75rem] leading-none">15100</span>
            <span className="mt-2 block text-sm leading-snug opacity-90">
              {l.lsa} · {l.callNow}
            </span>
          </a>
        </aside>
      </div>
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
