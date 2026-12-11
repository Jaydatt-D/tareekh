import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, unstable_rethrow } from "next/navigation";
import { ArrowLeft, Bell } from "lucide-react";
import { speech } from "@/adapters";
import { isCaseId, normalizeCnr } from "@/core/cnr/cnr";
import { MORE } from "@/core/diary/words-more";
import { isLang } from "@/core/i18n/languages";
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

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-16 sm:px-6" lang={lang}>
      <DocLang lang={lang} />
      {/* A question about this case: its own chat, opened on this case. */}
      <Link href={`/?case=${res.record.cnr}&lang=${lang}`} className="press -ml-2 inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> {l.newQuestion}
      </Link>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
        {/* What Tareekh would say, then the case file */}
        <div className="min-w-0 space-y-5">
          <section className="rounded-xl bg-stamp-soft/70 p-5 sm:p-6" aria-label={l.listen}>
            <p className="text-[1.15rem] leading-relaxed text-ink sm:text-[1.25rem]">{summary}</p>
            <div className="mt-4">
              <ListenButton text={summary} lang={lang} audioUrl={audio?.url} cnr={cnr} />
            </div>
          </section>
          <CaseWorkspace initial={card} lang={lang} tab={tab} />
        </div>

        {/* Things to do: stays in view beside the file on wide screens */}
        <aside className="space-y-5 lg:sticky lg:top-20 lg:row-span-2" aria-label={l.remind}>
          <section className="rounded-xl border bg-card p-5 shadow-soft" aria-labelledby="remind">
            <h2 id="remind" className="flex items-center gap-2 text-lg font-semibold">
              <Bell className="size-[1.1rem] text-stamp" aria-hidden /> {l.remind}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{l.remindHint}</p>
            <div className="mt-4">
              {res.own ? <p className="text-sm text-ink/80">{MORE[lang].ownRemind}</p> : <RemindForm cnr={cnr} lang={lang} disabled={!card.next} />}
            </div>
          </section>
          <TelegramLink cnr={cnr} lang={lang} framed />
        </aside>
      </div>
    </div>
  );
}
