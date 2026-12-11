import { CircleCheck, Clock, MessageCircle, Phone, Send, TriangleAlert } from "lucide-react";
import { messaging } from "@/adapters";
import { todayIst } from "@/core/speech/format";
import { maskContact } from "@/platform/logger";
import { outbox, type DeliveryChannel, type OutboxItem } from "@/platform/repositories/outbox";
import { ActionButton } from "@/components/console/actions";
import { AnimatedNumber } from "@/components/console/animated-number";
import { Empty, fmtClock, fmtTime, istDay, PageTitle, Pill, relDay } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const CHANNEL: Record<DeliveryChannel, { label: string; icon: typeof Send }> = {
  whatsapp: { label: "WhatsApp", icon: MessageCircle },
  telegram: { label: "Telegram", icon: Send },
  call: { label: "Phone call", icon: Phone },
};
const KIND: Record<string, string> = { reminder: "Hearing reminder", update: "Case update", welcome: "Welcome" };

/** Cards shown per column before the rest fold away. */
const SHOW = 25;

function ChannelIcon({ channel }: { channel: DeliveryChannel }) {
  const c = CHANNEL[channel] ?? CHANNEL.whatsapp;
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-stamp-soft text-stamp" title={c.label}>
      <c.icon className="size-[1.1rem]" aria-hidden />
      <span className="sr-only">{c.label}</span>
    </span>
  );
}

function Card({ m, when }: { m: OutboxItem; when: string }) {
  const c = CHANNEL[m.channel] ?? CHANNEL.whatsapp;
  const resend = ["pending", "failed", "simulated"].includes(m.status);
  return (
    <article className={cn("rounded-lg border bg-card p-3.5 shadow-soft", m.status === "failed" && "border-tareekh/40")}>
      <div className="flex items-start gap-3">
        <ChannelIcon channel={m.channel} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="font-semibold">{KIND[m.kind] ?? m.kind}</h4>
            <span className="tnum shrink-0 text-sm text-muted-foreground">{fmtClock(when)}</span>
          </div>
          <p className="tnum text-[0.8125rem] text-muted-foreground">
            {c.label} · {maskContact(m.contact)}
          </p>
          <p className="tnum text-[0.8125rem] text-muted-foreground">{m.cnr}</p>
        </div>
      </div>
      <p className="mt-2.5 text-sm" lang={m.lang}>
        {m.text}
      </p>
      {m.error && (
        <p className="mt-2.5 flex gap-1.5 rounded-md bg-tareekh/10 px-2.5 py-1.5 text-[0.8125rem] text-tareekh">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{m.error}</span>
        </p>
      )}
      {(resend || m.status === "simulated" || m.status === "sending" || m.attempts > 1) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-2">
            {(m.status === "simulated" || m.status === "sending") && <Pill value={m.status} />}
            {m.attempts > 1 && <span className="tnum text-[0.8125rem] text-muted-foreground">{m.attempts} tries</span>}
          </span>
          {resend && <ActionButton url={`/api/v1/console/outbox/${m.id}/send`} label="Send now" variant="quiet" />}
        </div>
      )}
    </article>
  );
}

/** Cards in one column, under a heading per day. */
function Days({ items, at, today }: { items: OutboxItem[]; at: (m: OutboxItem) => string; today: string }) {
  const days: { day: string; items: OutboxItem[] }[] = [];
  for (const m of items) {
    const day = istDay(at(m));
    const last = days[days.length - 1];
    if (last?.day === day) last.items.push(m);
    else days.push({ day, items: [m] });
  }
  return (
    <div className="space-y-4">
      {days.map((d) => (
        <section key={d.day} aria-label={relDay(today, d.day)}>
          <h3 className="mb-2 flex items-baseline gap-2 px-1 text-sm">
            <span className="font-semibold">{relDay(today, d.day)}</span>
            <span className="tnum text-[0.8125rem] text-muted-foreground">{new Date(`${d.day}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</span>
          </h3>
          <div className="space-y-2.5">
            {d.items.map((m) => (
              <Card key={m.id} m={m} when={at(m)} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Column({
  title,
  hint,
  icon,
  tone,
  items,
  at,
  today,
  empty,
}: {
  title: string;
  hint: string;
  icon: React.ReactNode;
  tone: "due" | "sent" | "failed";
  items: OutboxItem[];
  at: (m: OutboxItem) => string;
  today: string;
  empty: string;
}) {
  const alarm = tone === "failed" && items.length > 0;
  const shown = items.slice(0, SHOW);
  const rest = items.slice(SHOW);
  return (
    <section aria-labelledby={`col-${tone}`} className={cn("min-w-0 rounded-xl border bg-muted/40 p-3", alarm && "border-tareekh/40 bg-tareekh/5")}>
      <header className="mb-3 flex items-center gap-2.5 px-1 pt-1">
        <span
          className={cn(
            "grid size-8 place-items-center rounded-lg [&_svg]:size-4",
            tone === "due" && "bg-stamp-soft text-stamp",
            tone === "sent" && "bg-seal-soft text-seal",
            tone === "failed" && "bg-tareekh/10 text-tareekh",
          )}
          aria-hidden
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`col-${tone}`} className="text-base leading-tight font-semibold">
            {title}
          </h2>
          <p className="text-[0.8125rem] text-muted-foreground">{hint}</p>
        </div>
        <span className={cn("tnum rounded-md px-2 py-0.5 text-base font-semibold", alarm ? "bg-tareekh text-tareekh-foreground" : "bg-card text-ink")}>
          <AnimatedNumber value={items.length} />
        </span>
      </header>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <>
          <Days items={shown} at={at} today={today} />
          {rest.length > 0 && (
            <details className="mt-4">
              <summary className="cursor-pointer rounded-lg px-1 py-1.5 text-sm font-medium text-stamp hover:underline">Show {rest.length} more</summary>
              <div className="mt-3">
                <Days items={rest} at={at} today={today} />
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}

export default async function ConsoleOutbox() {
  if (!(await consoleAllowed())) return null;
  const items = await outbox.list({ limit: 200 });
  const live = messaging.whatsappConfigured() || messaging.voiceConfigured();
  const today = todayIst();

  const asc = (a: string, b: string) => a.localeCompare(b);
  const due = items.filter((m) => m.status === "pending" || m.status === "sending").sort((a, b) => asc(a.scheduledFor, b.scheduledFor));
  const sent = items.filter((m) => m.status === "sent" || m.status === "simulated").sort((a, b) => asc(b.sentAt ?? b.scheduledFor, a.sentAt ?? a.scheduledFor));
  const failed = items.filter((m) => m.status === "failed").sort((a, b) => asc(b.scheduledFor, a.scheduledFor));
  const cancelled = items.filter((m) => m.status === "cancelled");

  return (
    <>
      <PageTitle
        title="Reminders and updates"
        description="Every message Tareekh plans to send. Reminders go out on the morning two days before a hearing; updates go out when Case Watch sees a change."
        actions={<ActionButton url="/api/v1/console/watch" label="Run Case Watch now" variant="quiet" />}
      />
      {!live && (
        <p className="mb-5 flex gap-2.5 rounded-lg border border-amber-ink/15 bg-amber-soft px-4 py-3 text-sm text-amber-ink">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Twilio keys are not set, so WhatsApp messages and calls are marked “simulated” instead of being sent. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_WHATSAPP_FROM to deliver them.
          </span>
        </p>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border bg-card shadow-soft">
          <Empty>No reminders yet. Ask for a reminder in the voice app (say “yaad dilao” after an answer) and it will appear here.</Empty>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <Column title="Due" hint="Waiting for their time" icon={<Clock />} tone="due" items={due} at={(m) => m.scheduledFor} today={today} empty="Nothing is waiting to go out." />
          <Column title="Sent" hint="Delivered, newest first" icon={<CircleCheck />} tone="sent" items={sent} at={(m) => m.sentAt ?? m.scheduledFor} today={today} empty="Nothing sent yet." />
          <Column title="Failed" hint="Check the error, then send again" icon={<TriangleAlert />} tone="failed" items={failed} at={(m) => m.scheduledFor} today={today} empty="No failures." />
        </div>
      )}

      {cancelled.length > 0 && (
        <details className="mt-6 rounded-xl border bg-card shadow-soft">
          <summary className="cursor-pointer px-5 py-3 text-sm font-medium">
            Cancelled <span className="tnum text-muted-foreground">({cancelled.length})</span>
            <span className="ml-2 font-normal text-muted-foreground">replaced by a newer date, or the person unsubscribed</span>
          </summary>
          <ul className="divide-y border-t">
            {cancelled.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 text-sm">
                <ChannelIcon channel={m.channel} />
                <span className="font-medium">{KIND[m.kind] ?? m.kind}</span>
                <span className="tnum text-muted-foreground">{m.cnr}</span>
                <span className="tnum text-muted-foreground">{maskContact(m.contact)}</span>
                <span className="tnum ml-auto text-muted-foreground">{fmtTime(m.scheduledFor)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
