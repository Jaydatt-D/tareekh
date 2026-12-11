import { messaging } from "@/adapters";
import { maskContact } from "@/platform/logger";
import { outbox } from "@/platform/repositories/outbox";
import { ActionButton } from "@/components/console/actions";
import { Empty, fmtTime, PageTitle, Panel, Pill, td, th } from "@/components/console/ui";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

export default async function ConsoleOutbox() {
  if (!(await consoleAllowed())) return null;
  const items = await outbox.list({ limit: 200 });
  const stats = await outbox.stats();
  const live = messaging.whatsappConfigured() || messaging.voiceConfigured();

  return (
    <>
      <PageTitle
        title="Reminders and updates"
        description="Every message Tareekh plans to send. Reminders go out on the morning two days before a hearing; updates go out when Case Watch sees a change."
        actions={<ActionButton url="/api/v1/console/watch" label="Run Case Watch now" variant="quiet" />}
      />
      {!live && (
        <p className="mb-4 rounded-lg border border-amber/30 bg-amber-soft px-4 py-3 text-sm text-amber">
          Twilio keys are not set, so messages are marked “simulated” instead of being sent. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_WHATSAPP_FROM to deliver them.
        </p>
      )}
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {Object.entries(stats).map(([k, v]) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <Pill value={k} />
            <span className="tnum font-semibold">{v}</span>
          </span>
        ))}
      </div>
      <Panel>
        {items.length === 0 ? (
          <Empty>No reminders yet. Ask for a reminder in the voice app (say “yaad dilao” after an answer) and it will appear here.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-sm">
              <thead>
                <tr className="border-b">
                  <th className={th}>Scheduled</th>
                  <th className={th}>Kind</th>
                  <th className={th}>To</th>
                  <th className={th}>Message</th>
                  <th className={th}>Status</th>
                  <th className={th}></th>
                </tr>
              </thead>
              <tbody>
                {items.map((m) => (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className={`${td} tnum text-xs whitespace-nowrap`}>{fmtTime(m.scheduledFor)}</td>
                    <td className={td}>
                      <span className="capitalize">{m.kind}</span>
                      <div className="tnum text-xs text-muted-foreground">{m.cnr}</div>
                    </td>
                    <td className={`${td} tnum whitespace-nowrap`}>
                      {maskContact(m.contact)}
                      <div className="text-xs text-muted-foreground">{m.channel === "call" ? "Phone call" : "WhatsApp"}</div>
                    </td>
                    <td className={`${td} max-w-md`} lang={m.lang}>
                      {m.text}
                      {m.error && <div className="mt-1 text-xs text-tareekh">{m.error}</div>}
                    </td>
                    <td className={td}>
                      <Pill value={m.status} />
                      {m.sentAt && <div className="tnum mt-1 text-xs text-muted-foreground">{fmtTime(m.sentAt)}</div>}
                    </td>
                    <td className={`${td} text-right`}>
                      {["pending", "failed", "simulated"].includes(m.status) && <ActionButton url={`/api/v1/console/outbox/${m.id}/send`} label="Send now" variant="quiet" />}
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
