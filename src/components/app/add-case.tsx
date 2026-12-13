"use client";

// "Add my case": a case the court records we reach don't have, or one the
// person would rather enter themselves. Read from a photo of a court paper
// (the person checks every field), or typed. With a CNR the court records
// have, it links to that case; otherwise it is theirs alone, private to
// them. Then it opens like any other case: updates, reminders, questions.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, Check, ImageUp, Lightbulb, LoaderCircle, Lock, Plus } from "lucide-react";
import { toast } from "sonner";
import type { CaseFamily, Lang, StageCode } from "@/core/domain/types";
import { MORE } from "@/core/diary/words-more";
import { LANGS, phraseLang } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { ADD_CASE } from "@/core/i18n/case-page";
import { JOURNEYS } from "@/core/lexicon/journeys";
import { stageText } from "@/core/lexicon/stages";
import { todayIst } from "@/core/speech/format";
import { onLangChange } from "@/components/app/app-lang";
import { DocLang } from "@/components/app/doc-lang";
import { shrinkPhoto } from "@/components/app/shrink-photo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CNR_WORDS } from "@/core/i18n/cnr-words";
import { PageMicSlot } from "@/components/voice/page-mic";

type Fields = { cnr?: string; petitioner?: string; respondent?: string; court?: string; district?: string; nextDate?: string; family?: CaseFamily; stage?: StageCode };
const FAMILIES: CaseFamily[] = ["civil", "criminal", "cheque", "family", "motor", "other"];

const box = "h-12 rounded-lg bg-paper text-[1rem]";
const select =
  "h-12 w-full rounded-lg border border-input bg-paper px-3 text-[1rem] text-ink focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";

export function AddCase({ lang: given }: { lang?: Lang }) {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>(given ?? "hi");
  const [f, setF] = useState<Fields>({ family: "civil" });
  const [fromPaper, setFromPaper] = useState(false);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  // The CNR given is another case in the court records: which one, to say so.
  const [otherCase, setOtherCase] = useState<{ cnr: string; title: string } | null>(null);
  const [over, setOver] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const today = todayIst();
  const m = MORE[lang];
  const a = ADD_CASE[lang];
  const l = ui(lang);
  const pl = phraseLang(lang);

  // The language picked on the home screen, when the address doesn't say.
  useEffect(() => {
    const saved = localStorage.getItem("tareekh.lang");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!given && saved && saved in LANGS) setLang(saved as Lang);
    // Changed from the sidebar or header while the form is open: the words follow.
    return onLangChange((next) => next && setLang(next));
  }, [given]);

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value || undefined }));

  async function readPaper(picked: File | undefined) {
    if (!picked) return;
    setReading(true);
    try {
      const form = new FormData();
      form.set("image", await shrinkPhoto(picked));
      const res = await fetch("/api/v1/cases/mine/read", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as { read?: boolean; fields?: Fields } | null;
      if (!res.ok || !body?.read || !body.fields) {
        toast(m.photoFailed);
        return;
      }
      const got = Object.fromEntries(Object.entries(body.fields).filter(([, v]) => typeof v === "string" && v.trim()));
      setF((x) => ({ ...x, ...got, ...(got.nextDate && (got.nextDate as string) < today ? { nextDate: undefined } : {}) }));
      setFromPaper(true);
    } catch {
      toast(m.photoFailed);
    } finally {
      setReading(false);
      if (file.current) file.current.value = "";
    }
  }

  async function add(e: React.FormEvent | null, withoutCnr = false) {
    e?.preventDefault();
    const cnr = f.cnr?.replace(/[\s-]/g, "").toUpperCase();
    if (!cnr && !(f.petitioner?.trim() && f.respondent?.trim())) {
      setProblem(true);
      return;
    }
    setBusy(true);
    setProblem(false);
    setOtherCase(null);
    try {
      const res = await fetch("/api/v1/cases/mine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ case: { ...f, cnr }, source: fromPaper ? "paper" : "typed", ...(withoutCnr ? { withoutCnr: true } : {}) }),
      });
      const body = (await res.json().catch(() => null)) as { cnr?: string; problem?: string; courtTitle?: string } | null;
      // That CNR is someone else's case: nothing was added; say which, and let them choose.
      if (res.status === 409 && body?.problem === "cnr_mismatch" && body.cnr) {
        setOtherCase({ cnr: body.cnr, title: body.courtTitle ?? "" });
        return;
      }
      if (!res.ok || !body?.cnr) {
        setProblem(res.status === 400);
        if (res.status !== 400) toast(res.status === 429 ? l.offline : m.needMore);
        return;
      }
      router.push(`/case/${body.cnr}?lang=${lang}`);
    } catch {
      toast(l.offline);
    } finally {
      setBusy(false);
    }
  }

  const steps = JOURNEYS[f.family ?? "other"];

  const current = f.stage ? steps.findIndex((s) => s.stage === f.stage) : -1;
  const named = [f.petitioner?.trim(), f.respondent?.trim()].filter(Boolean).join(" v. ");
  const when = f.nextDate ? new Intl.DateTimeFormat(LANGS[lang].bcp47, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(`${f.nextDate}T00:00:00+05:30`)) : undefined;

  return (
    <div lang={lang}>
      <DocLang lang={lang} />
      <nav aria-label={l.myCases} className="label flex items-center gap-2">
        <Link href="/cases" className="press -ml-1 inline-flex items-center gap-1.5 rounded px-1 py-1 hover:text-ink">
          <ArrowLeft className="size-3.5" aria-hidden /> {l.myCases}
        </Link>
        <span aria-hidden>/</span>
        <span className="text-ink">{m.addTitle}</span>
      </nav>
      <div className="mt-4 flex items-center gap-3"><h1 className="min-w-0 display text-[2.75rem] leading-none text-ink sm:text-[3.5rem]">{m.addTitle}</h1><PageMicSlot /></div>
      <p className="mt-3 max-w-[60ch] text-[1rem] leading-relaxed text-ink2">{m.addHint}</p>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8">
        <form onSubmit={add} className="min-w-0 rounded-2xl border bg-sheet p-5 sm:p-6">
          {/* The paper first: most people have one in hand. */}
          <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void readPaper(e.target.files?.[0])} />
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const picked = Array.from(e.dataTransfer.files).find((x) => x.type.startsWith("image/"));
              if (picked) void readPaper(picked);
            }}
            className={`flex flex-col gap-4 rounded-xl border-2 border-dashed p-4 transition-colors sm:flex-row sm:items-center sm:p-5 ${over ? "border-forest bg-forest-soft" : "border-forest/40 bg-forest-soft/70"}`}
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-forest text-on-forest">
              {reading ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Camera className="size-5" aria-hidden />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-ink">{reading ? m.photoReading : m.fromPhoto}</span>
              <span className="mt-1 block text-sm leading-relaxed text-ink2">{a.drop}</span>
            </span>
            <Button type="button" variant="outline" onClick={() => file.current?.click()} disabled={reading} className="h-11 shrink-0 rounded-lg bg-paper px-4">
              <ImageUp aria-hidden /> {a.choose}
            </Button>
          </div>

          <h2 className="label my-5 flex items-center gap-3 before:h-px before:flex-1 before:bg-rule after:h-px after:flex-1 after:bg-rule">{m.orType}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="add-cnr" label={m.cnr} className="sm:col-span-2">
              <Input id="add-cnr" value={f.cnr ?? ""} onChange={set("cnr")} maxLength={24} autoCapitalize="characters" spellCheck={false} className={`${box} font-mono tnum`} />
            </Field>
            <Field id="add-petitioner" label={m.petitioner}>
              <Input id="add-petitioner" value={f.petitioner ?? ""} onChange={set("petitioner")} maxLength={120} className={box} />
            </Field>
            <Field id="add-respondent" label={m.respondent}>
              <Input id="add-respondent" value={f.respondent ?? ""} onChange={set("respondent")} maxLength={120} className={box} />
            </Field>
            <Field id="add-court" label={m.court}>
              <Input id="add-court" value={f.court ?? ""} onChange={set("court")} maxLength={120} className={box} />
            </Field>
            <Field id="add-district" label={m.district}>
              <Input id="add-district" value={f.district ?? ""} onChange={set("district")} maxLength={80} className={box} />
            </Field>
            {/* The kind of case as chips: one tap, every choice in view. */}
            <fieldset className="sm:col-span-2">
              <legend className="label mb-2">{m.family}</legend>
              <div className="flex flex-wrap gap-2">
                {FAMILIES.map((k) => (
                  <label key={k} className="press inline-flex cursor-pointer items-center gap-1.5 rounded-full border bg-paper px-3.5 py-2 text-sm font-medium text-ink has-checked:border-forest has-checked:bg-forest has-checked:text-on-forest has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50">
                    <input type="radio" name="family" value={k} checked={(f.family ?? "other") === k} onChange={() => setF((x) => ({ ...x, family: k, stage: undefined }))} className="sr-only" />
                    {(f.family ?? "other") === k && <Check className="size-3.5" aria-hidden />}
                    {m.families[k]}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field id="add-next" label={m.nextDateLabel}>
              <Input id="add-next" type="date" min={today} value={f.nextDate ?? ""} onChange={set("nextDate")} className={box} />
            </Field>
            <Field id="add-stage" label={m.stageLabel}>
              <select id="add-stage" className={select} value={f.stage ?? ""} onChange={set("stage")}>
                <option value="">—</option>
                {steps.map((s) => (
                  <option key={s.stage} value={s.stage}>
                    {stageText(s.stage, pl).name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {problem && (
            <p role="alert" className="mt-4 rounded-lg bg-verm-soft px-3 py-2 text-sm text-verm">
              {m.needMore}
            </p>
          )}
          {otherCase && (
            <div role="alert" className="mt-4 rounded-lg bg-verm-soft px-3 py-3 text-sm text-verm">
              <p>{CNR_WORDS[lang].otherCase(otherCase.cnr, otherCase.title)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" disabled={busy || !(f.petitioner?.trim() && f.respondent?.trim())} onClick={() => void add(null, true)} className="h-11 rounded-lg px-4">
                  {CNR_WORDS[lang].addWithout}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setOtherCase(null);
                    document.getElementById("add-cnr")?.focus();
                  }}
                  className="h-11 rounded-lg px-4"
                >
                  {CNR_WORDS[lang].fixCnr}
                </Button>
              </div>
            </div>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy} className="h-12 rounded-lg bg-forest px-6 text-base text-on-forest hover:bg-forest/90">
              {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Plus aria-hidden />} {m.add}
            </Button>
            <Button asChild variant="ghost" className="h-12 rounded-lg px-4 text-base">
              <Link href="/cases">{m.cancel}</Link>
            </Button>
            <span className="text-sm text-ink2">{a.hint}</span>
          </div>
        </form>

        <aside className="grid min-w-0 gap-5 lg:sticky lg:top-6">
          {/* How the case will look in My cases, filled in as they type. */}
          <div aria-hidden className="rounded-2xl border bg-sheet p-4">
            <p className="label mb-3">{a.howLook}</p>
            <div className="rounded-xl border bg-paper p-4">
              <p className="label">{fromPaper ? l.fromPaper : l.asTold}</p>
              <p className={`display mt-2 truncate text-[1.6rem] leading-tight ${named ? "text-ink" : "text-ink2/50"}`}>{named || "— v. —"}</p>
              <p className="mt-1 truncate text-sm text-ink2">
                {m.families[f.family ?? "other"]} · {[f.court, f.district].filter(Boolean).join(", ") || "—"}
              </p>
              <p className="label mt-4 flex justify-between gap-2">
                <span>{l.journey}</span>
                {current >= 0 && <span className="tnum">{l.stepOf(current + 1, steps.length)}</span>}
              </p>
              <div className="mt-2 flex gap-1">
                {steps.map((s, i) => (
                  <span key={s.stage} className={`h-1.5 flex-1 rounded-full ${i < current ? "bg-forest" : i === current ? "bg-marigold" : "bg-ledger"}`} />
                ))}
              </div>
              <p className="tnum mt-4 text-sm font-semibold text-ink">
                {l.nextDate}: {when ?? "—"}
              </p>
            </div>
          </div>
          <section aria-labelledby="add-only-you" className="flex gap-3 rounded-2xl bg-ledger p-5 text-sm leading-relaxed text-ink">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <h2 id="add-only-you" className="font-semibold">
                {a.onlyYou}
              </h2>
              <p className="mt-1 text-ink2">{m.ownRemind}</p>
            </div>
          </section>
          <section aria-labelledby="add-where-cnr" className="flex gap-3 rounded-2xl border bg-sheet p-5 text-sm leading-relaxed text-ink">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-ink2" aria-hidden />
            <div>
              <h2 id="add-where-cnr" className="font-semibold">
                {a.whereCnr}
              </h2>
              <p className="mt-1 text-ink2">{a.whereCnrText}</p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Field({ id, label, className, children }: { id: string; label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label htmlFor={id} className="label">
        {label}
      </Label>
      {children}
    </div>
  );
}
