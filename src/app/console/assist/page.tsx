import { HandHelping, Scale } from "lucide-react";
import { maskContact } from "@/platform/logger";
import { assist } from "@/platform/repositories/assist";
import { LANGS, isLang } from "@/core/i18n/languages";
import { ResolveAssist } from "@/components/console/actions";
import { Empty, fmtTime, PageTitle, Panel, Pill } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

export default async function ConsoleAssist() {
  if (!(await consoleAllowed())) return null;
  const list = await assist.list();
  const open = list.filter((a) => a.status === "open");
  const done = list.filter((a) => a.status !== "open");

  const item = (a: (typeof list)[number]) => (
    <li key={a.id} className={cn("grid gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_auto]", a.status === "open" && "border-l-[3px] border-l-signal")}>
      <div className="flex min-w-0 gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", a.status === "open" ? "bg-amber-soft text-amber-ink" : "bg-muted text-muted-foreground")} aria-hidden>
          {a.kind === "find_case" ? <HandHelping className="size-[1.1rem]" /> : <Scale className="size-[1.1rem]" />}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{a.kind === "find_case" ? "Find a case" : "Legal aid"}</span>
            <Pill value={a.status} />
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {isLang(a.lang) ? LANGS[a.lang].english : a.lang} · <span className="tnum">{fmtTime(a.createdAt)}</span> · <span className="tnum">{a.contact ? maskContact(a.contact) : "web (no phone)"}</span>
          </p>
          <blockquote className="mt-2 border-l-2 border-stamp/30 pl-3 text-lg" lang={a.lang}>
            “{String(a.details.said ?? "")}”
          </blockquote>
          {a.resolvedCnr && <p className="tnum mt-1.5 text-sm font-medium text-seal">Resolved: {a.resolvedCnr}</p>}
        </div>
      </div>
      {a.status === "open" && (
        <div className="lg:pt-1">
          <ResolveAssist id={a.id} />
        </div>
      )}
    </li>
  );

  return (
    <>
      <PageTitle
        title="Volunteer queue"
        description="People Tareekh could not help alone: their case was not found from what they said. Find the CNR on the eCourts website, enter it here, and they are subscribed to reminders."
      />
      {list.length === 0 ? (
        <Panel>
          <Empty>The queue is empty. When Tareekh cannot find a case twice in a row, it offers a volunteer and the request lands here.</Empty>
        </Panel>
      ) : (
        <div className="space-y-6">
          <Panel title="Waiting for a volunteer" count={open.length}>
            {open.length === 0 ? <p className="px-5 py-6 text-sm text-muted-foreground">Everyone has been helped.</p> : <ul className="divide-y">{open.map(item)}</ul>}
          </Panel>
          {done.length > 0 && (
            <Panel title="Done" count={done.length}>
              <ul className="divide-y">{done.map(item)}</ul>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
