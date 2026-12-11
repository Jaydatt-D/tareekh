import Link from "next/link";
import { PageTitle, Panel, fmtTime, td, th, tr } from "@/components/console/ui";
import { InviteButton, NewLawyerForm } from "@/components/lawyer/forms";
import { consoleAllowed } from "@/app/console/guard";
import { num, store } from "@/platform/db";
import { ensureLawyerDemo } from "@/services/lawyer-demo";
import { lawyerAccounts } from "@/services/lawyer-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Lawyers" };

export default async function ConsoleLawyers() {
  if (!(await consoleAllowed())) return null;
  await ensureLawyerDemo().catch(() => undefined);
  const lawyers = await lawyerAccounts.list();
  const counts = await (await store()).all<{ lawyer_id: string; n: number | string }>("SELECT lawyer_id, COUNT(*) AS n FROM lawyer_clients WHERE status = 'active' GROUP BY lawyer_id");
  const clients = new Map(counts.map((c) => [c.lawyer_id, num(c.n)]));
  return (
    <>
      <PageTitle
        title="Lawyers"
        description="Lawyers sign in at /lawyer. Add one here and give them the one-time code; they set their own password. A lawyer sees a client's case only after the client gives them a code from their case page."
        actions={
          <Link href="/lawyer" className="inline-flex h-10 items-center rounded-xl border bg-card px-4 text-sm font-medium shadow-soft hover:bg-muted">
            Open the lawyer console
          </Link>
        }
      />
      <Panel title="Add a lawyer" className="mb-6">
        <NewLawyerForm />
      </Panel>
      <Panel title="Lawyers" count={lawyers.length}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem]">
            <thead>
              <tr>
                <th className={th}>Name</th>
                <th className={th}>Enrolment</th>
                <th className={th}>Clients</th>
                <th className={th}>Since</th>
                <th className={th}>Sign-in</th>
              </tr>
            </thead>
            <tbody>
              {lawyers.map((l) => (
                <tr key={l.id} className={tr}>
                  <td className={`${td} font-semibold`}>{l.name}</td>
                  <td className={`${td} tnum`}>{l.enrolment}</td>
                  <td className={`${td} tnum`}>{clients.get(l.id) ?? 0}</td>
                  <td className={`${td} tnum text-muted-foreground`}>{fmtTime(l.createdAt)}</td>
                  <td className={td}>
                    <div className="flex flex-col items-start gap-2">
                      <span className="text-sm text-muted-foreground">{l.hasPassword ? "Password set" : "No password yet"}</span>
                      <InviteButton id={l.id} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
