import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BellRing, Gavel, NotebookPen, UserRound } from "lucide-react";
import { stageText } from "@/core/lexicon/stages";
import type { StageCode } from "@/core/domain/types";
import { todayIst } from "@/core/speech/format";
import { PageTitle, Panel } from "@/components/console/ui";
import { MessageForm, ProposeForm } from "@/components/lawyer/forms";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerSide } from "@/services/lawyer-service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Case" };

const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(`${iso.slice(0, 10)}T12:00:00+05:30`));
const stage = (s?: StageCode) => (s ? stageText(s, "en").name : undefined);

type Item = { date: string; kind: "court" | "next" | "client" | "lawyer" | "pending" | "declined" | "expired" | "message"; title: string; detail?: string; sub?: string };

const LOOK: Record<Item["kind"], { label: string; icon: typeof Gavel; dot: string }> = {
  court: { label: "Court record", icon: Gavel, dot: "bg-ink" },
  next: { label: "Next hearing", icon: Gavel, dot: "bg-ink ring-4 ring-ink/15" },
  client: { label: "Client's own note", icon: UserRound, dot: "bg-ink/50" },
  lawyer: { label: "Your update, accepted", icon: NotebookPen, dot: "bg-ink" },
  pending: { label: "Waiting for client", icon: NotebookPen, dot: "border-2 border-ink bg-card" },
  declined: { label: "Declined by client", icon: NotebookPen, dot: "bg-ink/25" },
  expired: { label: "Not answered (expired)", icon: NotebookPen, dot: "bg-ink/25" },
  message: { label: "Reminder sent", icon: BellRing, dot: "bg-ink/50" },
};

export default async function LawyerCase({ params }: { params: Promise<{ id: string }> }) {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const id = Number((await params).id);
  const data = await lawyerSide.client(lawyer.id, id).catch(() => null);
  if (!data) notFound();
  const { link, requests, messages } = data;
  const diary = await lawyerSide.diary(lawyer.id, id);
  const today = todayIst();
  const record = link.record;

  const items: Item[] = [];
  for (const h of record?.hearings ?? []) items.push({ date: h.date, kind: "court", title: stage(h.stage) ?? h.purposeRaw, detail: h.business, sub: h.purposeRaw });
  if (record?.nextHearing) items.push({ date: record.nextHearing.date, kind: "next", title: stage(record.nextHearing.stage) ?? record.nextHearing.purposeRaw, sub: record.nextHearing.purposeRaw });
  for (const e of diary) {
    const by = e.by === "lawyer" ? "lawyer" : "client";
    items.push({ date: e.happenedOn, kind: by, title: stage(e.stage) ?? "Update", detail: e.note, sub: e.nextDate ? `Next date ${fmt(e.nextDate)}${e.nextStage ? ` · ${stage(e.nextStage)}` : ""}` : undefined });
  }
  for (const r of requests.filter((r) => r.status !== "accepted")) {
    items.push({ date: r.draft.happenedOn, kind: r.status === "pending" ? "pending" : r.status === "declined" ? "declined" : "expired", title: stage(r.draft.stage) ?? "Update", detail: r.draft.note, sub: `Sent ${fmt(r.createdAt)}${r.draft.nextDate ? ` · next date ${fmt(r.draft.nextDate)}` : ""}` });
  }
  for (const m of messages) items.push({ date: m.sendOn, kind: "message", title: m.kind === "note" ? "Note" : "Reminder", detail: m.text, sub: m.seenAt ? "Seen by client" : "Not seen yet" });
  items.sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <Link href="/lawyer/cases" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Clients&apos; cases
      </Link>
      <PageTitle title={link.clientName} description={`${link.title} · ${link.court}`} />

      <Panel className="mb-6 grid grid-cols-2 divide-x divide-y sm:grid-cols-4 sm:divide-y-0">
        <div className="px-5 py-4">
          <p className="text-sm text-muted-foreground">CNR</p>
          <p className="tnum mt-1 font-semibold">{link.cnr}</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-sm text-muted-foreground">Next hearing</p>
          <p className="tnum mt-1 font-semibold">{link.disposed ? "Decided" : link.nextDate ? fmt(link.nextDate) : "—"}</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-sm text-muted-foreground">Stage</p>
          <p className="mt-1 font-semibold">{stage(link.stage) ?? "—"}</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-sm text-muted-foreground">Client since</p>
          <p className="tnum mt-1 font-semibold">{fmt(link.createdAt)}</p>
        </div>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel title="Timeline" count={items.length}>
          <ol className="relative px-5 py-5">
            {items.map((it, i) => {
              const look = LOOK[it.kind];
              return (
                <li key={i} className="relative grid grid-cols-[6.5rem_1rem_minmax(0,1fr)] gap-3 pb-5 last:pb-0">
                  <span className={cn("tnum pt-0.5 text-sm", it.date > today ? "font-semibold text-ink" : "text-muted-foreground")}>{fmt(it.date)}</span>
                  <span className="relative flex justify-center">
                    <span className={cn("mt-1.5 size-2.5 rounded-full", look.dot)} />
                    {i < items.length - 1 && <span className="absolute top-5 bottom-[-1.25rem] w-px bg-border" />}
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      <look.icon className="size-3.5" aria-hidden /> {look.label}
                    </p>
                    <p className={cn("font-medium", (it.kind === "declined" || it.kind === "expired") && "text-muted-foreground line-through")}>{it.title}</p>
                    {it.detail && <p className="text-[0.95rem] [overflow-wrap:anywhere]">{it.detail}</p>}
                    {it.sub && <p className="text-sm text-muted-foreground">{it.sub}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </Panel>

        <div className="space-y-6">
          {!link.disposed && (
            <Panel title="Send an update for approval">
              <ProposeForm linkId={link.id} today={today} />
            </Panel>
          )}
          <Panel title="Reminder or note">
            <MessageForm linkId={link.id} today={today} />
          </Panel>
        </div>
      </div>
    </>
  );
}
