import { ArrowRight, MessageCircle, Phone, Send, TriangleAlert } from "lucide-react";
import { messaging } from "@/adapters";
import { LANGS, isLang } from "@/core/i18n/languages";
import { todayIst } from "@/core/speech/format";
import { config } from "@/platform/config";
import { maskContact } from "@/platform/logger";
import { cases } from "@/platform/repositories/cases";
import { outbox, type DeliveryChannel, type OutboxItem } from "@/platform/repositories/outbox";
import { ActionButton } from "@/components/console/actions";
import { AnimatedNumber } from "@/components/console/animated-number";
import { Card, lastDays, StackedBars, Tag } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { Empty, fmtClock, fmtDate, istDay, relDay } from "@/components/console/ui";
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
const SHOW = 12;

/** The hearing date a reminder was written for: the dedupe key ends with it. */
const hearingOf = (m: OutboxItem) => m.dedupeKey?.match(/(\d{4}-\d{2}-\d{2})$/)?.[1];

type Tone = "due" | "wait" | "sent" | "failed" | "cancelled";

function MessageCard({ m, when, tone, title, today }: { m: OutboxItem; when: string; tone: Tone; title?: string; today: string }) {
  const c = CHANNEL[m.channel] ?? CHANNEL.whatsapp;
  const hearing = hearingOf(m);
  const lang = isLang(m.lang) ? LANGS[m.lang].native : m.lang;
  return (
    <article className={cn("reveal rounded-xl border bg-sheet p-3.5 transition-shadow duration-200 hover:shadow-[0_2px_10px_rgb(0_0_0/0.06)]", tone === "failed" ? "border-verm/60" : "border-rule", tone === "cancelled" && "opacity-70")}>
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="min-w-0 truncate font-semibold">{title ?? KIND[m.kind] ?? m.kind}</h4>
        <span className="tnum shrink-0 font-mono text-[0.75rem] text-ink2">{istDay(when) === today ? fmtClock(when) : `${relDay(today, istDay(when))} ${fmtClock(when)}`}</span>
      </div>
      <p className="mt-0.5 flex items-center gap-1.5 text-[0.8125rem] text-ink2">
        <c.icon className="size-3.5 shrink-0" aria-hidden />
        <span>
          {c.label} · <span lang={m.lang}>{lang}</span>
        </span>
      </p>
      <p className="tnum mt-0.5 text-[0.8125rem] text-ink2">
        {KIND[m.kind] ?? m.kind}
        {hearing ? ` · hearing ${fmtDate(hearing)}` : ""} · {maskContact(m.contact)}
      </p>
      <details className="group mt-2">
        <summary className="cursor-pointer list-none text-[0.8125rem] font-medium text-forest hover:underline">
          <span className="group-open:hidden">Show the message</span>
          <span className="hidden group-open:inline">Hide the message</span>
        </summary>
        <p className="mt-1.5 rounded-lg bg-ledger/50 p-2.5 text-sm" lang={m.lang}>
          {m.text}
        </p>
      </details>
      {m.error && (
        <p className="mt-2.5 flex gap-1.5 rounded-md bg-verm-soft px-2.5 py-1.5 text-[0.8125rem] text-verm">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{m.error}</span>
        </p>
      )}
      {(tone === "due" || tone === "wait" || tone === "failed" || m.status === "simulated" || m.attempts > 1) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-1.5">
            {m.status === "simulated" && <Tag tone="marigold">Simulated</Tag>}
            {m.status === "sending" && <Tag tone="soft">Sending</Tag>}
            {m.attempts > 1 && <span className="tnum text-[0.8125rem] text-ink2">{m.attempts} tries</span>}
          </span>
          {(tone === "due" || tone === "wait") && <ActionButton url={`/api/v1/console/outbox/${m.id}/send`} label="Send now" variant="outline" className="h-8" />}
          {tone === "failed" && <ActionButton url={`/api/v1/console/outbox/${m.id}/send`} label="Retry" variant="forest" className="h-8" />}
        </div>
      )}
    </article>
  );
}

function Column({ title, tone, items, at, today, empty, titles }: { title: string; tone: Tone; items: OutboxItem[]; at: (m: OutboxItem) => string; today: string; empty: string; titles: Map<string, string> }) {
  const alarm = tone === "failed" && items.length > 0;
  const shown = items.slice(0, SHOW);
  const rest = items.slice(SHOW);
  const dot = { due: "bg-marigold", wait: "bg-ink2/50", sent: "bg-forest", failed: "bg-verm", cancelled: "bg-rule" }[tone];
  return (
    <section aria-labelledby={`col-${tone}`} className={cn("flex w-[17.5rem] shrink-0 flex-col rounded-2xl border p-3 lg:w-auto lg:min-w-0", alarm ? "border-verm/40 bg-verm-soft/40" : "border-rule bg-ledger/40")}>
      <header className="mb-3 flex items-center gap-2 px-1 pt-0.5">
        <span className={cn("size-2 rounded-full", dot, tone === "due" && items.length > 0 && "live-dot")} aria-hidden />
        <h2 id={`col-${tone}`} className="min-w-0 flex-1 text-[0.9375rem] leading-tight font-semibold">
          {title}
        </h2>
        <span className={cn("tnum rounded-md px-1.5 py-0.5 font-mono text-[0.75rem]", alarm ? "bg-verm text-paper" : "bg-sheet text-ink2")}>
          <AnimatedNumber value={items.length} />
        </span>
      </header>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-rule px-3 py-6 text-center text-[0.8125rem] text-ink2">{empty}</p>
      ) : (
        <div className="space-y-2.5">
          {shown.map((m) => (
            <MessageCard key={m.id} m={m} when={at(m)} tone={tone} title={titles.get(m.cnr)} today={today} />
          ))}
          {rest.length > 0 && (
            <details>
              <summary className="cursor-pointer rounded-lg px-1 py-1.5 text-sm font-medium text-forest hover:underline">Show {rest.length} more</summary>
              <div className="mt-2.5 space-y-2.5">
                {rest.map((m) => (
                  <MessageCard key={m.id} m={m} when={at(m)} tone={tone} title={titles.get(m.cnr)} today={today} />
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

export default async function ConsoleOutbox() {
  if (!(await consoleAllowed())) return null;
  const items = await outbox.list({ limit: 500 });
  const whatsapp = messaging.whatsappConfigured();
  const voice = messaging.voiceConfigured();
  const telegramLive = Boolean(config.telegram.botToken);
  const today = todayIst();
  const now = new Date().toISOString();

  const titles = new Map<string, string>();
  for (const cnr of new Set(items.map((m) => m.cnr))) {
    const c = await cases.get(cnr).catch(() => undefined);
    if (c) titles.set(cnr, `${c.record.petitioners[0]?.name ?? "Unknown"} v. ${c.record.respondents[0]?.name ?? "Unknown"}`);
  }

  const asc = (a: string, b: string) => a.localeCompare(b);
  const pending = items.filter((m) => m.status === "pending" || m.status === "sending");
  const due = pending.filter((m) => m.scheduledFor <= now).sort((a, b) => asc(a.scheduledFor, b.scheduledFor));
  const waiting = pending.filter((m) => m.scheduledFor > now).sort((a, b) => asc(a.scheduledFor, b.scheduledFor));
  const sent = items.filter((m) => m.status === "sent" || m.status === "simulated").sort((a, b) => asc(b.sentAt ?? b.scheduledFor, a.sentAt ?? a.scheduledFor));
  const failed = items.filter((m) => m.status === "failed").sort((a, b) => asc(b.scheduledFor, a.scheduledFor));
  const cancelled = items.filter((m) => m.status === "cancelled").sort((a, b) => asc(b.scheduledFor, a.scheduledFor));

  const days = lastDays(7);
  const chart = days.map((d) => {
    const on = items.filter((m) => istDay(m.sentAt ?? m.scheduledFor) === d.day);
    return {
      label: d.label,
      values: {
        telegram: on.filter((m) => m.channel === "telegram" && (m.status === "sent" || m.status === "simulated")).length,
        whatsapp: on.filter((m) => m.channel === "whatsapp" && (m.status === "sent" || m.status === "simulated")).length,
        call: on.filter((m) => m.channel === "call" && (m.status === "sent" || m.status === "simulated")).length,
        failed: on.filter((m) => m.status === "failed").length,
      },
    };
  });

  return (
    <>
      <TopActions>
        <ActionButton url="/api/v1/console/outbox/dispatch" label="Send due now" variant="forest" icon={<Send aria-hidden />} done="Sent what was due" />
      </TopActions>
      <header className="enter mb-5">
        <p className="label text-ink2">Outbox</p>
        <h1 className="display mt-1 text-[2.5rem] leading-none">Reminders</h1>
        <p className="mt-2 max-w-2xl text-[0.9375rem] text-ink2">Every message Tareekh plans to send. Reminders go out the morning two days before a hearing; updates go out when Case Watch sees a change.</p>
      </header>

      {(!whatsapp || !voice) && (
        <p className="enter mb-5 flex flex-wrap items-start gap-2.5 rounded-xl border border-marigold/40 bg-marigold-soft px-4 py-3 text-sm text-ink">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-ink dark:text-marigold" aria-hidden />
          <span className="min-w-0 flex-1">
            {!whatsapp && !voice ? "WhatsApp and calls are simulated" : !whatsapp ? "WhatsApp is simulated" : "Calls are simulated"}
            {telegramLive ? ", Telegram is live. " : ". "}
            Simulated messages are marked and kept here instead of being sent. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_WHATSAPP_FROM to deliver them.
          </span>
          <a href="https://www.twilio.com/docs/whatsapp/quickstart" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-forest hover:underline">
            Set up Twilio <ArrowRight className="size-3.5" aria-hidden />
          </a>
        </p>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-rule bg-sheet">
          <Empty>No reminders yet. Ask for a reminder in the voice app (say “yaad dilao” after an answer) and it will appear here.</Empty>
        </div>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:overflow-visible lg:px-0">
          <div className="flex items-start gap-3 lg:grid lg:grid-cols-5">
            <Column title="Due" tone="due" items={due} at={(m) => m.scheduledFor} today={today} empty="Nothing is due." titles={titles} />
            <Column title="Waiting for their time" tone="wait" items={waiting} at={(m) => m.scheduledFor} today={today} empty="Nothing is scheduled." titles={titles} />
            <Column title="Sent" tone="sent" items={sent} at={(m) => m.sentAt ?? m.scheduledFor} today={today} empty="Nothing sent yet." titles={titles} />
            <Column title="Failed" tone="failed" items={failed} at={(m) => m.scheduledFor} today={today} empty="No failures." titles={titles} />
            <Column title="Cancelled" tone="cancelled" items={cancelled} at={(m) => m.scheduledFor} today={today} empty="Nothing cancelled." titles={titles} />
          </div>
        </div>
      )}

      <Card title="Reminders, last 7 days" className="enter mt-5" id="outbox-chart">
        <StackedBars
          days={chart}
          series={[
            { key: "telegram", label: "Telegram", cls: "bg-forest" },
            { key: "whatsapp", label: "WhatsApp", cls: "bg-marigold" },
            { key: "call", label: "Phone call", cls: "bg-ink2/60" },
            { key: "failed", label: "Failed", cls: "bg-verm" },
          ]}
          unit="messages"
        />
      </Card>
    </>
  );
}
