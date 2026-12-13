"use client";

// Clients' cases as a table the lawyer can pick from: tick several clients and
// send them all a reminder, a note or an update in one go (the same thing the
// page mic does for "remind all of tomorrow's cases"). Each client gets a
// reminder in their own language; everything sent can be taken back at once.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, ChevronRight, Loader2, Send, StickyNote, X } from "lucide-react";
import { toast } from "sonner";
import { STAGE_CODES, type Lang } from "@/core/domain/types";
import { stageText } from "@/core/lexicon/stages";
import { LAWYER_VOICE } from "@/core/i18n/lawyer-voice-words";
import { NOTE_TEXT } from "@/core/i18n/ux-words";
import { Tag, btn, type Tone } from "@/components/console/kit";
import { td, th } from "@/components/console/ui";
import { postJson, undoSent } from "@/components/voice/lawyer-actions";
import { cn } from "@/lib/utils";

export type ClientRow = {
  id: number;
  clientName: string;
  cnr: string;
  title: string;
  court: string;
  lang?: Lang;
  /** "Tue, 15 Dec", with "In 3 days" under it; or "Decided"; or none. */
  next?: { date: string; when: string; soon: boolean };
  disposed: boolean;
  stage: { text: string; tone: Tone };
  pending: number;
};

type Mode = "reminder" | "note" | "update";

export function ClientTable({ rows, today }: { rows: ClientRow[]; today: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [mode, setMode] = useState<Mode | null>(null);
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState(today);
  const [text, setText] = useState("");
  // A ready-made note left as it is goes to each client in their own language.
  const [template, setTemplate] = useState<"no_need" | "call" | null>(null);
  const [stage, setStage] = useState("");
  const [nextDate, setNextDate] = useState("");
  const chosen = useMemo(() => rows.filter((r) => picked.has(r.id)), [picked, rows]);
  const all = rows.length > 0 && picked.size === rows.length;

  const toggle = (id: number) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const reset = () => {
    setMode(null);
    setText("");
    setTemplate(null);
    setStage("");
    setNextDate("");
    setDay(today);
  };

  const sendAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode || !chosen.length) return;
    if (mode === "note" && !text.trim()) return toast.error("Write the note first.");
    if (mode === "update" && !stage && !nextDate) return toast.error("Pick a next date or a stage.");
    setBusy(true);
    const sent: { id: string; out: Awaited<ReturnType<typeof postJson>> }[] = [];
    const failed: string[] = [];
    for (const c of chosen) {
      const body =
        mode === "reminder"
          ? { action: "message", kind: "reminder", text: text.trim() || LAWYER_VOICE[c.lang ?? "en"].reminderText, sendOn: day }
          : mode === "note"
            ? { action: "message", kind: "note", text: template ? NOTE_TEXT[c.lang ?? "en"][template] : text.trim(), sendOn: today }
            : { action: "propose", happenedOn: today, ...(stage ? { stage } : {}), ...(nextDate ? { nextDate } : {}) };
      try {
        sent.push({ id: String(c.id), out: await postJson(`/api/v1/lawyer/clients/${c.id}`, body) });
      } catch (err) {
        failed.push(`${c.clientName} (${err instanceof Error ? err.message : "didn't go through"})`);
      }
    }
    setBusy(false);
    router.refresh();
    if (failed.length) toast.error(`Not sent to ${failed.join("; ")}`);
    if (sent.length) {
      const what = mode === "reminder" ? "Reminder" : mode === "note" ? "Note" : "Update";
      const undo = undoSent(sent);
      toast.success(`${what} sent to ${sent.length} client${sent.length === 1 ? "" : "s"}${mode === "update" ? ", for them to accept" : ""}.`, {
        duration: 10_000,
        ...(undo
          ? {
              action: {
                label: "Undo",
                onClick: () =>
                  void undo()
                    .then(() => toast("Taken back. Your clients won't see it."))
                    .catch(() => toast.error("Some of it was already seen or answered, so it stays."))
                    .finally(() => router.refresh()),
              },
            }
          : {}),
      });
      setPicked(new Set());
      reset();
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-sheet">
      {/* What to do with the clients ticked: shown once one is ticked. */}
      {picked.size > 0 && (
        <form onSubmit={sendAll} aria-label="Send to the clients you picked" className="enter border-b border-rule bg-ledger/40 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-2 text-[0.875rem] font-semibold" role="status">
              {picked.size} picked
            </p>
            <button type="button" onClick={() => setMode("reminder")} aria-pressed={mode === "reminder"} className={cn(btn.outline, mode === "reminder" && "border-forest bg-forest-soft")}>
              <BellRing aria-hidden /> Send a reminder
            </button>
            <button type="button" onClick={() => setMode("note")} aria-pressed={mode === "note"} className={cn(btn.outline, mode === "note" && "border-forest bg-forest-soft")}>
              <StickyNote aria-hidden /> Send a note
            </button>
            <button type="button" onClick={() => setMode("update")} aria-pressed={mode === "update"} className={cn(btn.outline, mode === "update" && "border-forest bg-forest-soft")}>
              <Send aria-hidden /> Send an update
            </button>
            <button
              type="button"
              onClick={() => {
                setPicked(new Set());
                reset();
              }}
              className="press ml-auto inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[0.8125rem] text-ink2 hover:bg-ink/5"
            >
              <X className="size-4" aria-hidden /> Clear
            </button>
          </div>
          {mode && (
            <div className="mt-3 flex flex-wrap items-end gap-3">
              {mode === "reminder" && (
                <label className="flex flex-col gap-1 text-[0.8125rem] text-ink2">
                  Send on
                  <input type="date" value={day} min={today} onChange={(e) => setDay(e.target.value)} className="h-9 rounded-lg border border-rule bg-paper px-2 text-ink" />
                </label>
              )}
              {mode !== "update" && (
                <label className="flex min-w-60 flex-1 flex-col gap-1 text-[0.8125rem] text-ink2">
                  {mode === "reminder" ? "Message (leave empty for the usual reminder, in each client's language)" : "Note"}
                  <input
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      setTemplate(null);
                    }}
                    maxLength={1000}
                    className="h-9 rounded-lg border border-rule bg-paper px-3 text-ink"
                  />
                </label>
              )}
              {mode === "note" && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ready-made notes, sent in each client's language">
                  {(["no_need", "call"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={template === k}
                      onClick={() => {
                        setText(NOTE_TEXT.en[k]);
                        setTemplate(k);
                      }}
                      className={cn("press h-8 rounded-full border border-rule bg-paper px-3 text-[0.8125rem] hover:border-forest/40", template === k && "border-forest bg-forest-soft")}
                    >
                      {k === "no_need" ? "No need to come" : "Call me"}
                    </button>
                  ))}
                </div>
              )}
              {mode === "update" && (
                <>
                  <label className="flex flex-col gap-1 text-[0.8125rem] text-ink2">
                    Next date
                    <input type="date" value={nextDate} min={today} onChange={(e) => setNextDate(e.target.value)} className="h-9 rounded-lg border border-rule bg-paper px-2 text-ink" />
                  </label>
                  <label className="flex flex-col gap-1 text-[0.8125rem] text-ink2">
                    Stage
                    <select value={stage} onChange={(e) => setStage(e.target.value)} className="h-9 rounded-lg border border-rule bg-paper px-2 text-ink">
                      <option value="">No change</option>
                      {STAGE_CODES.map((s) => (
                        <option key={s} value={s}>
                          {stageText(s, "en").name}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <button type="submit" disabled={busy} className={btn.forest}>
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />} Send to {picked.size}
              </button>
            </div>
          )}
        </form>
      )}
      {rows.length === 0 ? null : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem]">
            <thead>
              <tr>
                <th className={cn(th, "w-10")}>
                  <input type="checkbox" checked={all} onChange={() => setPicked(all ? new Set() : new Set(rows.map((r) => r.id)))} aria-label="Pick every client shown" className="size-4 accent-[var(--forest)]" />
                </th>
                <th className={th}>Client</th>
                <th className={th}>Case</th>
                <th className={th}>Next hearing</th>
                <th className={th}>Stage</th>
                <th className={cn(th, "w-10")}>
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="stagger">
              {rows.map((c, i) => (
                <tr key={c.id} className={cn("arrive enter group relative border-b border-rule transition-colors duration-220 last:border-0 hover:bg-ledger/40", picked.has(c.id) && "bg-forest-soft/40")} style={{ animationDelay: `${i * 30}ms` }}>
                  <td className={cn(td, "relative z-10")}>
                    <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Pick ${c.clientName}`} className="size-4 accent-[var(--forest)]" />
                  </td>
                  <td className={td}>
                    <Link href={`/lawyer/cases/${c.id}`} className="font-semibold after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                      {c.clientName}
                    </Link>
                    <span className="tnum mt-0.5 block font-mono text-[0.6875rem] text-ink2">{c.cnr}</span>
                  </td>
                  <td className={td}>
                    <span className="block">{c.title || "—"}</span>
                    <span className="block truncate text-[0.8125rem] text-ink2">{c.court}</span>
                  </td>
                  <td className={cn(td, "tnum whitespace-nowrap")}>
                    {c.disposed ? (
                      <span className="text-ink2">Decided</span>
                    ) : c.next ? (
                      <>
                        <span className="font-semibold">{c.next.date}</span>
                        <span className={cn("mt-0.5 block font-mono text-[0.625rem] uppercase", c.next.soon ? "text-verm" : "text-ink2")}>{c.next.when}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className={td}>
                    <span className="flex flex-wrap gap-1.5">
                      <Tag tone={c.stage.tone} dot={!c.disposed}>
                        {c.stage.text}
                      </Tag>
                      {c.pending > 0 && <Tag tone="ink">{c.pending} waiting</Tag>}
                    </span>
                  </td>
                  <td className={cn(td, "text-right")}>
                    <ChevronRight className="inline size-4 text-ink2 transition-transform duration-220 group-hover:translate-x-0.5" aria-hidden />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
