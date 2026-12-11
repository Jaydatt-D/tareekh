"use client";

// "Add my case": a case the court records we reach don't have, or one the
// person would rather enter themselves. Read from a photo of a court paper
// (the person checks every field), or typed. With a CNR the court records
// have, it links to that case; otherwise it is theirs alone, private to
// them. Then it opens like any other case: updates, reminders, questions.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, LoaderCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import type { CaseFamily, Lang, StageCode } from "@/core/domain/types";
import { MORE } from "@/core/diary/words-more";
import { LANGS, phraseLang } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { JOURNEYS } from "@/core/lexicon/journeys";
import { stageText } from "@/core/lexicon/stages";
import { todayIst } from "@/core/speech/format";
import { DocLang } from "@/components/app/doc-lang";
import { sessionId } from "@/components/app/session";
import { shrinkPhoto } from "@/components/app/shrink-photo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Fields = { cnr?: string; petitioner?: string; respondent?: string; court?: string; district?: string; nextDate?: string; family?: CaseFamily; stage?: StageCode };
const FAMILIES: CaseFamily[] = ["civil", "criminal", "cheque", "family", "motor", "other"];

const select =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-[1rem] text-ink focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";

export function AddCase({ lang: given }: { lang?: Lang }) {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>(given ?? "hi");
  const [f, setF] = useState<Fields>({ family: "civil" });
  const [fromPaper, setFromPaper] = useState(false);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const today = todayIst();
  const m = MORE[lang];
  const l = ui(lang);
  const pl = phraseLang(lang);

  // The language picked on the home screen, when the address doesn't say.
  useEffect(() => {
    const saved = localStorage.getItem("tareekh.lang");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!given && saved && saved in LANGS) setLang(saved as Lang);
  }, [given]);

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value || undefined }));

  async function readPaper(picked: File | undefined) {
    if (!picked) return;
    setReading(true);
    try {
      const form = new FormData();
      form.set("image", await shrinkPhoto(picked));
      const res = await fetch("/api/v1/cases/mine/read", { method: "POST", headers: { "X-Session-Id": sessionId() }, body: form });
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

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const cnr = f.cnr?.replace(/[\s-]/g, "").toUpperCase();
    if (!cnr && !(f.petitioner?.trim() && f.respondent?.trim())) {
      setProblem(true);
      return;
    }
    setBusy(true);
    setProblem(false);
    try {
      const res = await fetch("/api/v1/cases/mine", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Session-Id": sessionId() },
        body: JSON.stringify({ case: { ...f, cnr }, source: fromPaper ? "paper" : "typed" }),
      });
      const body = (await res.json().catch(() => null)) as { cnr?: string } | null;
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

  return (
    <div lang={lang}>
      <DocLang lang={lang} />
      <Link href="/cases" className="press -ml-2 inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> {l.myCases}
      </Link>
      <h1 className="mt-3 text-[1.75rem] leading-tight font-semibold text-ink sm:text-[2rem]">{m.addTitle}</h1>
      <p className="mt-2 max-w-[60ch] text-[1rem] leading-relaxed text-ink/75">{m.addHint}</p>

      {/* The paper first: most people have one in hand. */}
      <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void readPaper(e.target.files?.[0])} />
      <Button type="button" variant="secondary" onClick={() => file.current?.click()} disabled={reading} className="mt-6 h-12 w-full rounded-xl text-base sm:w-auto sm:px-6">
        {reading ? <LoaderCircle className="animate-spin" aria-hidden /> : <Camera aria-hidden />} {reading ? m.photoReading : m.fromPhoto}
      </Button>

      <form onSubmit={add} className="mt-6 rounded-xl border bg-card p-5 shadow-soft">
        <h2 className="text-sm font-medium text-muted-foreground">{m.orType}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field id="add-cnr" label={m.cnr} className="sm:col-span-2">
            <Input id="add-cnr" value={f.cnr ?? ""} onChange={set("cnr")} maxLength={24} autoCapitalize="characters" spellCheck={false} className="tnum h-11 text-[1rem]" />
          </Field>
          <Field id="add-petitioner" label={m.petitioner}>
            <Input id="add-petitioner" value={f.petitioner ?? ""} onChange={set("petitioner")} maxLength={120} className="h-11 text-[1rem]" />
          </Field>
          <Field id="add-respondent" label={m.respondent}>
            <Input id="add-respondent" value={f.respondent ?? ""} onChange={set("respondent")} maxLength={120} className="h-11 text-[1rem]" />
          </Field>
          <Field id="add-court" label={m.court}>
            <Input id="add-court" value={f.court ?? ""} onChange={set("court")} maxLength={120} className="h-11 text-[1rem]" />
          </Field>
          <Field id="add-district" label={m.district}>
            <Input id="add-district" value={f.district ?? ""} onChange={set("district")} maxLength={80} className="h-11 text-[1rem]" />
          </Field>
          <Field id="add-family" label={m.family}>
            <select id="add-family" className={select} value={f.family ?? "other"} onChange={(e) => setF((x) => ({ ...x, family: e.target.value as CaseFamily, stage: undefined }))}>
              {FAMILIES.map((k) => (
                <option key={k} value={k}>
                  {m.families[k]}
                </option>
              ))}
            </select>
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
          <Field id="add-next" label={m.nextDateLabel}>
            <Input id="add-next" type="date" min={today} value={f.nextDate ?? ""} onChange={set("nextDate")} className="h-11 text-[1rem]" />
          </Field>
        </div>
        {problem && (
          <p role="alert" className="mt-4 rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber-ink">
            {m.needMore}
          </p>
        )}
        <Button type="submit" disabled={busy} className="mt-5 h-11 rounded-lg px-5">
          {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Plus aria-hidden />} {m.add}
        </Button>
      </form>
    </div>
  );
}

function Field({ id, label, className, children }: { id: string; label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
