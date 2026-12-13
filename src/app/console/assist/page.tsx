import { CircleCheck, Phone, Search, Send, UserRound } from "lucide-react";
import { maskContact } from "@/platform/logger";
import { assist, type AssistRequest } from "@/platform/repositories/assist";
import { LANGS, isLang } from "@/core/i18n/languages";
import { todayIst } from "@/core/speech/format";
import { ResolveAssist } from "@/components/console/actions";
import { Card, Tag } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { Empty, fmtClock, istDay } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const CHANNEL: Record<string, { label: string; icon: typeof Send }> = {
  web: { label: "Web", icon: UserRound },
  whatsapp: { label: "Phone number", icon: Phone },
  voice: { label: "Phone call", icon: Phone },
  telegram: { label: "Telegram", icon: Send },
};

/** "3 h 20 min" since the request came in. */
function waited(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ${min % 60} min`;
  return `${Math.floor(h / 24)} days`;
}

/** Short facts Tareekh pulled out of what they said, shown as chips. */
function chips(a: AssistRequest): string[] {
  const slots = (a.details.slots ?? {}) as Record<string, unknown>;
  return Object.entries(slots)
    .filter(([, v]) => typeof v === "string" || typeof v === "number")
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
    .slice(0, 4);
}

function Request({ a, oldest }: { a: AssistRequest; oldest: boolean }) {
  const lang = isLang(a.lang) ? LANGS[a.lang] : undefined;
  const ch = CHANNEL[String(a.details.channel ?? (a.contact ? "whatsapp" : "web"))] ?? CHANNEL.web;
  const taken = a.status === "open" && Boolean(a.note?.startsWith("Taken"));
  const gloss = typeof a.details.gloss === "string" ? a.details.gloss : undefined;
  return (
    <li className={cn("reveal rounded-2xl border bg-sheet p-5", oldest ? "border-marigold shadow-[0_0_0_1px_var(--marigold)]" : "border-rule")}>
      <div className="flex flex-wrap items-center gap-2">
        <Tag tone={a.kind === "find_case" ? "ledger" : "ink"}>{a.kind === "find_case" ? "Find a case" : "Legal aid"}</Tag>
        <span className="flex items-center gap-1.5 text-[0.8125rem] text-ink2">
          <ch.icon className="size-3.5" aria-hidden />
          {ch.label} · <span lang={a.lang}>{lang?.native ?? a.lang}</span>
        </span>
        {taken && <Tag tone="soft">Taken</Tag>}
        <span className={cn("tnum ml-auto font-mono text-[0.75rem]", oldest ? "text-verm" : "text-ink2")}>Waiting {waited(a.createdAt)}</span>
      </div>
      <blockquote className="display mt-3 text-[1.625rem] leading-snug italic" lang={a.lang}>
        “{String(a.details.said ?? "")}”
      </blockquote>
      {gloss ? <p className="mt-1.5 text-[0.9375rem] text-ink2">{gloss}</p> : lang && a.lang !== "en" && <p className="mt-1.5 text-[0.8125rem] text-ink2">Said in {lang.english}.</p>}
      {chips(a).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {chips(a).map((c) => (
            <Tag key={c} tone="outline" className="normal-case">
              {c}
            </Tag>
          ))}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
        <span className="tnum font-mono text-[0.8125rem] text-ink2">{a.contact ? maskContact(a.contact) : "Web, no phone number"}</span>
        <ResolveAssist id={a.id} taken={taken} contact={a.contact} />
      </div>
    </li>
  );
}

export default async function ConsoleAssist() {
  if (!(await consoleAllowed())) return null;
  const list = await assist.list();
  const today = todayIst();
  const open = list.filter((a) => a.status === "open").sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  const doneToday = list.filter((a) => a.status !== "open" && istDay(a.updatedAt) === today);
  const doneBefore = list.filter((a) => a.status !== "open" && istDay(a.updatedAt) !== today);

  return (
    <>
      <TopActions>
        <Tag tone={open.length ? "marigold" : "soft"} dot className={open.length ? "[&>span]:live-dot" : undefined}>
          {open.length} waiting
        </Tag>
      </TopActions>
      <header className="enter mb-6">
        <p className="label text-ink2">Saathi</p>
        <h1 className="display mt-1 text-[2.5rem] leading-none">Volunteer queue</h1>
        <p className="mt-2 max-w-2xl text-[0.9375rem] text-ink2">
          When Tareekh can&apos;t find a case twice, or someone asks for a lawyer, a person takes over here. Find the case on eCourts, enter the CNR, and they get a message and reminders.
        </p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="queue-h" className="min-w-0">
          <h2 id="queue-h" className="label mb-3 text-ink2">
            Waiting for a volunteer · oldest first
          </h2>
          {open.length === 0 ? (
            <div className="rounded-2xl border border-rule bg-sheet">
              <Empty>Everyone has been helped. When Tareekh cannot find a case twice in a row, it offers a volunteer and the request lands here.</Empty>
            </div>
          ) : (
            <ul className="space-y-4">
              {open.map((a, i) => (
                <Request key={a.id} a={a} oldest={i === 0} />
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-5">
          <Card title={<span className="label text-ink2">How a request gets here</span>} className="enter">
            <ol className="space-y-3.5">
              {[
                { icon: Search, t: "Tareekh looks twice", d: "It searches from what they said and asks once more." },
                { icon: UserRound, t: "It offers a person", d: "If it still can't find the case, it asks if a volunteer may help." },
                { icon: CircleCheck, t: "You find the CNR", d: "Enter it here; they get a message and reminders start." },
              ].map((s, i) => (
                <li key={s.t} className="flex gap-3">
                  <span className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-forest-soft font-mono text-[0.75rem] text-forest">{i + 1}</span>
                  <span>
                    <span className="block text-[0.9375rem] font-semibold">{s.t}</span>
                    <span className="block text-[0.8125rem] text-ink2">{s.d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Card>
          <Card title="Done today" aside={<span className="tnum font-mono text-[0.75rem] text-ink2">{doneToday.length}</span>} className="enter" id="done-today">
            {doneToday.length === 0 ? (
              <p className="text-[0.8125rem] text-ink2">Nothing finished yet today.</p>
            ) : (
              <ul className="stagger space-y-2.5">
                {doneToday.map((a) => (
                  <li key={a.id} className="arrive flex items-start gap-2.5 text-[0.875rem]">
                    <CircleCheck className={cn("mt-0.5 size-4 shrink-0", a.status === "resolved" ? "text-forest" : "text-ink2")} aria-hidden />
                    <span className="min-w-0">
                      <span className="block truncate" lang={a.lang}>
                        {String(a.details.said ?? "")}
                      </span>
                      <span className="tnum block font-mono text-[0.75rem] text-ink2">
                        {a.resolvedCnr ?? (a.status === "closed" ? "Closed" : "Resolved")} · {fmtClock(a.updatedAt)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {doneBefore.length > 0 && (
            <details className="rounded-2xl border border-rule bg-sheet">
              <summary className="cursor-pointer px-5 py-3 text-sm font-medium">
                Done earlier <span className="tnum text-ink2">({doneBefore.length})</span>
              </summary>
              <ul className="stagger divide-y divide-rule border-t border-rule">
                {doneBefore.map((a) => (
                  <li key={a.id} className="arrive px-5 py-2.5 text-[0.8125rem]">
                    <span className="block truncate" lang={a.lang}>
                      {String(a.details.said ?? "")}
                    </span>
                    <span className="tnum font-mono text-ink2">{a.resolvedCnr ?? a.status}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </aside>
      </div>
    </>
  );
}
