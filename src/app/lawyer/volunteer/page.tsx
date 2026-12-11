import { HandHelping, Scale } from "lucide-react";
import { LANGS, isLang } from "@/core/i18n/languages";
import { PageTitle, Panel, fmtTime } from "@/components/console/ui";
import { QueueActions } from "@/components/lawyer/forms";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerQueue } from "@/services/lawyer-service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Volunteer queue" };

export default async function LawyerVolunteer() {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const all = await lawyerQueue.list();
  const open = all.filter((a) => a.status === "open");
  const done = all.filter((a) => a.status !== "open" && a.claimedBy === lawyer.id);
  const item = (a: (typeof all)[number]) => {
    const mine = a.claimedBy === lawyer.id;
    return (
      <li key={a.id} className={cn("grid gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_auto]", a.status === "open" && !a.claimedBy && "border-l-[3px] border-l-ink")}>
        <div className="flex min-w-0 gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-ink" aria-hidden>
            {a.kind === "find_case" ? <HandHelping className="size-[1.1rem]" /> : <Scale className="size-[1.1rem]" />}
          </span>
          <div className="min-w-0">
            <p className="font-semibold">
              {a.kind === "find_case" ? "Find a case" : "Free legal help"}
              {a.claimedBy && <span className="ml-2 text-sm font-normal text-muted-foreground">{mine ? "· taken by you" : `· taken by ${a.claimedByName ?? "another lawyer"}`}</span>}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {isLang(a.lang) ? LANGS[a.lang].english : a.lang} · <span className="tnum">{fmtTime(a.createdAt)}</span>
            </p>
            <blockquote className="mt-2 border-l-2 border-ink/20 pl-3 text-lg" lang={a.lang}>
              “{String(a.details.said ?? "")}”
            </blockquote>
            {a.resolvedCnr && <p className="tnum mt-1.5 text-sm font-medium">Found: {a.resolvedCnr}</p>}
          </div>
        </div>
        {a.status === "open" && (
          <div className="lg:pt-1">
            <QueueActions id={a.id} mine={mine} taken={Boolean(a.claimedBy)} />
          </div>
        )}
      </li>
    );
  };
  return (
    <>
      <PageTitle title="Volunteer queue" description="People Tareekh could not help alone. Take a request, help for free, and mark it done. This is free help: please don't offer paid services from here." />
      <div className="space-y-6">
        <Panel title="Waiting" count={open.length}>
          {open.length === 0 ? <p className="px-5 py-6 text-sm text-muted-foreground">Everyone has been helped.</p> : <ul className="divide-y">{open.map(item)}</ul>}
        </Panel>
        {done.length > 0 && (
          <Panel title="Done by you" count={done.length}>
            <ul className="divide-y">{done.map(item)}</ul>
          </Panel>
        )}
      </div>
    </>
  );
}
