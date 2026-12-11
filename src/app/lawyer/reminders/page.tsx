import Link from "next/link";
import { todayIst } from "@/core/speech/format";
import { PageTitle, Panel, td, th, tr } from "@/components/console/ui";
import { MessageForm } from "@/components/lawyer/forms";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerSide, MESSAGES_PER_DAY } from "@/services/lawyer-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reminders" };

const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${iso.slice(0, 10)}T12:00:00+05:30`));

export default async function LawyerReminders() {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const [cases, sent] = await Promise.all([lawyerSide.cases(lawyer.id), lawyerSide.messages(lawyer.id)]);
  const today = todayIst();
  const clients = cases.map((c) => ({ id: c.id, label: `${c.clientName} · ${c.title}${c.nextDate && !c.disposed ? ` · next ${fmt(c.nextDate)}` : ""}` }));
  return (
    <>
      <PageTitle title="Reminders" description={`Reminders and notes appear on your client's case page in Tareekh, on the day you choose. Up to ${MESSAGES_PER_DAY} a day.`} />
      <Panel title="New reminder" className="mb-6">
        <MessageForm clients={clients} today={today} />
      </Panel>
      <Panel title="Sent" count={sent.length}>
        {sent.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">No reminders yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem]">
              <thead>
                <tr>
                  <th className={th}>Shown on</th>
                  <th className={th}>Client</th>
                  <th className={th}>Message</th>
                  <th className={th}>Seen</th>
                </tr>
              </thead>
              <tbody>
                {sent.map((m) => (
                  <tr key={m.id} className={tr}>
                    <td className={`${td} tnum whitespace-nowrap`}>{m.sendOn > today ? <span className="font-semibold">{fmt(m.sendOn)}</span> : fmt(m.sendOn)}</td>
                    <td className={td}>
                      <Link href={`/lawyer/cases/${m.linkId}`} className="font-medium underline-offset-4 hover:underline">
                        {m.clientName}
                      </Link>
                    </td>
                    <td className={`${td} [overflow-wrap:anywhere]`}>
                      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{m.kind}</span>
                      <span className="block">{m.text}</span>
                    </td>
                    <td className={`${td} text-sm text-muted-foreground`}>{m.sendOn > today ? "Scheduled" : m.seenAt ? `Seen ${fmt(m.seenAt)}` : "Not yet"}</td>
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
