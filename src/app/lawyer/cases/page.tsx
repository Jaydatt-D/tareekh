import Link from "next/link";
import { stageText } from "@/core/lexicon/stages";
import { daysBetween, todayIst } from "@/core/speech/format";
import { PageTitle, Panel, td, th, tr } from "@/components/console/ui";
import { AddClientForm } from "@/components/lawyer/forms";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerSide } from "@/services/lawyer-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clients' cases" };

const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(`${iso}T12:00:00+05:30`));

export default async function LawyerCases() {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const cases = await lawyerSide.cases(lawyer.id);
  const today = todayIst();
  return (
    <>
      <PageTitle title="Clients' cases" description="Every case a client has shared with you, soonest hearing first." />
      <Panel title="Add a client" className="mb-6">
        <AddClientForm />
      </Panel>
      <Panel title="Cases" count={cases.length}>
        {cases.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">No clients yet. Ask a client for their code.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[46rem]">
              <thead>
                <tr>
                  <th className={th}>Client</th>
                  <th className={th}>Case</th>
                  <th className={th}>Next hearing</th>
                  <th className={th}>Stage</th>
                  <th className={th}>Waiting</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((c) => {
                  const days = c.nextDate ? daysBetween(today, c.nextDate) : undefined;
                  return (
                    <tr key={c.id} className={tr}>
                      <td className={td}>
                        <Link href={`/lawyer/cases/${c.id}`} className="font-semibold underline-offset-4 hover:underline">
                          {c.clientName}
                        </Link>
                      </td>
                      <td className={td}>
                        <span className="block">{c.title}</span>
                        <span className="tnum block text-sm text-muted-foreground">
                          {c.cnr} · {c.court}
                        </span>
                      </td>
                      <td className={`${td} tnum whitespace-nowrap`}>
                        {c.disposed ? (
                          <span className="text-muted-foreground">Decided</span>
                        ) : c.nextDate ? (
                          <>
                            {fmt(c.nextDate)}
                            <span className={`block text-sm ${days !== undefined && days <= 3 ? "font-semibold text-ink" : "text-muted-foreground"}`}>{days === 0 ? "Today" : days === 1 ? "Tomorrow" : days! < 0 ? `${-days!} days ago` : `In ${days} days`}</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className={td}>{c.stage ? stageText(c.stage, "en").name : "—"}</td>
                      <td className={`${td} tnum`}>{c.pending ? <span className="rounded-md bg-ink px-2 py-0.5 text-sm font-semibold text-paper">{c.pending}</span> : <span className="text-muted-foreground">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
