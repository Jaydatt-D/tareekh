import { maskContact } from "@/platform/logger";
import { assist } from "@/platform/repositories/assist";
import { LANGS, isLang } from "@/core/i18n/languages";
import { ResolveAssist } from "@/components/console/actions";
import { Empty, fmtTime, PageTitle, Panel, Pill } from "@/components/console/ui";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

export default async function ConsoleAssist() {
  if (!(await consoleAllowed())) return null;
  const list = await assist.list();
  return (
    <>
      <PageTitle
        title="Volunteer queue"
        description="People Tareekh could not help alone: their case was not found from what they said. Find the CNR on the eCourts website, enter it here, and they are subscribed to reminders."
      />
      <Panel>
        {list.length === 0 ? (
          <Empty>The queue is empty. When Tareekh cannot find a case twice in a row, it offers a volunteer and the request lands here.</Empty>
        ) : (
          <ul className="divide-y">
            {list.map((a) => (
              <li key={a.id} className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill value={a.status} />
                    <span className="text-sm text-muted-foreground">
                      {a.kind === "find_case" ? "Find a case" : "Legal aid"} · {isLang(a.lang) ? LANGS[a.lang].english : a.lang} · {fmtTime(a.createdAt)}
                      {a.contact ? ` · ${maskContact(a.contact)}` : " · web (no phone)"}
                    </span>
                  </div>
                  <p className="mt-2 text-lg" lang={a.lang}>
                    “{String(a.details.said ?? "")}”
                  </p>
                  {a.resolvedCnr && <p className="tnum mt-1 text-sm text-seal">Resolved: {a.resolvedCnr}</p>}
                </div>
                {a.status === "open" && <ResolveAssist id={a.id} />}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
