import Link from "next/link";
import { ArrowUpRight, Check, Plus } from "lucide-react";
import { btn, Card, Tag } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { Empty, fmtDate, istDay } from "@/components/console/ui";
import { InviteButton, NewLawyerForm } from "@/components/lawyer/forms";
import { consoleAllowed } from "@/app/console/guard";
import { nowIso, num, store } from "@/platform/db";
import { ensureLawyerDemo } from "@/services/lawyer-demo";
import { lawyerAccounts } from "@/services/lawyer-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Lawyers" };

const initials = (name: string) =>
  name
    .replace(/^adv\.?\s*/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

const CAN = [
  "See a client's case only after the client gives a 6-digit code",
  "Send an update (a new date, stage or note) for the client to accept",
  "See their clients' hearings for the week and reminders sent",
  "Help with the volunteer queue",
];
const CANNOT = ["See anyone's phone number", "Change a case without the client's yes"];

export default async function ConsoleLawyers() {
  if (!(await consoleAllowed())) return null;
  await ensureLawyerDemo().catch(() => undefined);
  const lawyers = await lawyerAccounts.list();
  const db = await store();
  const counts = await db.all<{ lawyer_id: string; n: number | string }>("SELECT lawyer_id, COUNT(*) AS n FROM lawyer_clients WHERE status = 'active' GROUP BY lawyer_id");
  const clients = new Map(counts.map((c) => [c.lawyer_id, num(c.n)]));
  const now = nowIso();
  const signedIn = new Set((await db.all<{ lawyer_id: string }>("SELECT DISTINCT lawyer_id FROM lawyer_sessions WHERE expires_at > ?", now)).map((r) => r.lawyer_id));
  const invited = new Map((await db.all<{ lawyer_id: string; expires_at: string }>("SELECT lawyer_id, expires_at FROM lawyer_invites WHERE expires_at > ?", now)).map((r) => [r.lawyer_id, r.expires_at]));
  const totalClients = [...clients.values()].reduce((a, b) => a + b, 0);

  return (
    <>
      <TopActions>
        <a href="#add-lawyer" className={btn.forest}>
          <Plus aria-hidden /> Add a lawyer
        </a>
        <Link href="/lawyer" className={btn.outline}>
          Lawyer console <ArrowUpRight aria-hidden />
        </Link>
      </TopActions>
      <header className="enter mb-6">
        <p className="label tnum text-ink2">
          {lawyers.length} {lawyers.length === 1 ? "lawyer" : "lawyers"} · {totalClients} {totalClients === 1 ? "client" : "clients"}
        </p>
        <h1 className="display mt-1 text-[2.5rem] leading-none">Lawyers</h1>
        <p className="mt-2 max-w-2xl text-[0.9375rem] text-ink2">Add a lawyer and give them the one-time code; they set their own password at /lawyer-join. A lawyer sees a client&apos;s case only after the client gives them a code.</p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="lawyers-h" className="enter min-w-0 overflow-hidden rounded-2xl border border-rule bg-sheet">
          <h2 id="lawyers-h" className="sr-only">
            All lawyers
          </h2>
          {lawyers.length === 0 ? (
            <Empty>No lawyers yet. Add one with the form.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem]">
                <thead>
                  <tr className="border-b border-rule bg-ledger/50 text-left font-mono text-[0.6875rem] tracking-[0.06em] text-ink2 uppercase">
                    <th className="px-5 py-3 font-normal">Lawyer</th>
                    <th className="px-4 py-3 font-normal">Enrolment</th>
                    <th className="px-4 py-3 text-right font-normal">Clients</th>
                    <th className="px-4 py-3 font-normal">Since</th>
                    <th className="px-4 py-3 font-normal">Sign-in</th>
                    <th className="px-4 py-3 font-normal">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lawyers.map((l) => {
                    const pending = invited.get(l.id);
                    return (
                      <tr key={l.id} className="border-b border-rule align-top transition-colors duration-200 last:border-0 hover:bg-ledger/40">
                        <td className="px-5 py-3.5">
                          <span className="flex items-center gap-3">
                            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-forest-soft font-mono text-[0.75rem] font-semibold text-forest" aria-hidden>
                              {initials(l.name)}
                            </span>
                            <span className="min-w-0">
                              <span className="block font-semibold">{l.name}</span>
                              {l.phone && <span className="tnum block font-mono text-[0.75rem] text-ink2">{l.phone.replace(/\d(?=\d{4})/g, "•")}</span>}
                            </span>
                          </span>
                        </td>
                        <td className="tnum px-4 py-3.5 font-mono text-[0.8125rem]">{l.enrolment}</td>
                        <td className="tnum px-4 py-3.5 text-right">{clients.get(l.id) ?? 0}</td>
                        <td className="tnum px-4 py-3.5 text-[0.875rem] text-ink2">{fmtDate(istDay(l.createdAt))}</td>
                        <td className="px-4 py-3.5">
                          {signedIn.has(l.id) ? (
                            <Tag tone="soft" dot>
                              Active · signed in
                            </Tag>
                          ) : pending && !l.hasPassword ? (
                            <Tag tone="marigold">Code not used yet</Tag>
                          ) : l.hasPassword ? (
                            <Tag tone="ledger">Password set</Tag>
                          ) : (
                            <Tag tone="outline">No code yet</Tag>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <InviteButton id={l.id} name={l.name} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="space-y-5">
          <Card title="Add a lawyer" id="add-lawyer" className="enter scroll-mt-24">
            <NewLawyerForm />
          </Card>
          <Card title={<span className="label text-ink2">What a lawyer can do</span>} className="enter bg-ledger/50">
            <ul className="space-y-2.5">
              {CAN.map((c) => (
                <li key={c} className="flex gap-2.5 text-[0.875rem]">
                  <Check className="mt-0.5 size-4 shrink-0 text-forest" aria-hidden />
                  {c}
                </li>
              ))}
              {CANNOT.map((c) => (
                <li key={c} className="flex gap-2.5 text-[0.875rem] text-ink2">
                  <span className="mt-0.5 grid size-4 shrink-0 place-items-center font-mono text-verm" aria-hidden>
                    ×
                  </span>
                  <span>
                    <span className="sr-only">Cannot: </span>
                    {c}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </>
  );
}
