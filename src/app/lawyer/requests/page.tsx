import Link from "next/link";
import { stageText } from "@/core/lexicon/stages";
import { PageTitle, Panel, td, th, tr } from "@/components/console/ui";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerSide, REQUEST_DAYS } from "@/services/lawyer-service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Updates sent" };

const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${iso.slice(0, 10)}T12:00:00+05:30`));
const STATUS: Record<string, string> = { pending: "Waiting", accepted: "Accepted", declined: "Declined", expired: "Expired" };

export default async function LawyerRequests() {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const all = await lawyerSide.requests(lawyer.id);
  return (
    <>
      <PageTitle title="Updates sent" description={`Every update you sent. Your client accepts or declines each one; an update not answered in ${REQUEST_DAYS} days expires.`} />
      <Panel title="Updates" count={all.length}>
        {all.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">You have not sent any updates yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem]">
              <thead>
                <tr>
                  <th className={th}>Client</th>
                  <th className={th}>Update</th>
                  <th className={th}>Sent</th>
                  <th className={th}>Answer</th>
                </tr>
              </thead>
              <tbody>
                {all.map((r) => (
                  <tr key={r.id} className={tr}>
                    <td className={td}>
                      <Link href={`/lawyer/cases/${r.linkId}`} className="font-semibold underline-offset-4 hover:underline">
                        {r.clientName}
                      </Link>
                    </td>
                    <td className={td}>
                      <span className="tnum">{fmt(r.draft.happenedOn)}</span>
                      {r.draft.stage && <> · {stageText(r.draft.stage, "en").name}</>}
                      {r.draft.nextDate && <span className="tnum block text-sm text-muted-foreground">Next date {fmt(r.draft.nextDate)}</span>}
                      {r.draft.note && <span className="block text-sm text-muted-foreground">“{r.draft.note}”</span>}
                    </td>
                    <td className={`${td} tnum whitespace-nowrap`}>{fmt(r.createdAt)}</td>
                    <td className={td}>
                      <span className={cn("rounded-md px-2 py-0.5 text-sm font-medium", r.status === "pending" ? "bg-ink text-paper" : r.status === "accepted" ? "bg-muted text-ink" : "text-muted-foreground")}>{STATUS[r.status]}</span>
                      {r.decidedAt && <span className="tnum block pt-1 text-sm text-muted-foreground">{fmt(r.decidedAt)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
