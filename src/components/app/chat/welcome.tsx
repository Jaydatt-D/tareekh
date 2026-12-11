"use client";

// Before the first question: the greeting, large and centred, one Listen
// button for people who can't read it, and a few things to try.

import { FileText, Mic, Volume2 } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { ui } from "@/core/i18n/ui";
import { BrandMark } from "@/components/app/brand";

export function Welcome({
  greeting,
  lang,
  demo,
  onListen,
  onTry,
  onSampleOrder,
}: {
  greeting?: { text: string; lang: Lang };
  lang: Lang;
  demo: { lang: Lang; text: string }[];
  onListen: () => void;
  onTry: (d: { lang: Lang; text: string }) => void;
  onSampleOrder: () => void;
}) {
  const l = ui(lang);
  // The chosen language's examples first, then English, then the rest;
  // four keeps it calm.
  const rank = (d: { lang: Lang }) => (d.lang === lang ? 0 : d.lang === "en" ? 1 : 2);
  const shown = [...demo].sort((a, b) => rank(a) - rank(b)).slice(0, 4);
  return (
    <div className="flex flex-col items-center pt-[8vh] pb-6 text-center sm:pt-[12vh]">
      <BrandMark className="size-12" />
      <p lang={greeting?.lang} className="mt-6 max-w-xl text-[1.75rem] leading-tight font-semibold text-balance text-ink sm:text-[2.25rem]">
        {greeting?.text ?? " "}
      </p>
      <p className="mt-3 text-[1rem] text-muted-foreground">{l.voiceOnlyHint}</p>
      <button type="button" onClick={onListen} disabled={!greeting} className="press mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-stamp-soft px-5 font-medium text-stamp hover:bg-stamp/10 disabled:opacity-0">
        <Volume2 className="size-[1.15rem]" aria-hidden /> {l.listen}
      </button>

      <div className="mt-10 w-full text-left">
        <h2 className="mb-2.5 px-1 text-sm font-medium text-muted-foreground">{l.tryDemo}</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {shown.map((d) => (
            <li key={d.text}>
              <button type="button" lang={d.lang} onClick={() => onTry(d)} className="press flex h-full min-h-14 w-full items-start gap-3 rounded-2xl border bg-card px-4 py-3 text-left hover:border-stamp/40">
                <Mic className="mt-1 size-4 shrink-0 text-stamp" aria-hidden />
                <span className="line-clamp-2 text-[0.98rem] leading-snug text-ink">“{d.text}”</span>
              </button>
            </li>
          ))}
          <li className="sm:col-span-2">
            <button type="button" onClick={onSampleOrder} className="press flex min-h-14 w-full items-center gap-3 rounded-2xl border border-dashed bg-transparent px-4 py-3 text-left hover:border-stamp/50">
              <FileText className="size-4 shrink-0 text-stamp" aria-hidden />
              <span className="text-[0.98rem] text-ink">{l.sampleOrder}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
