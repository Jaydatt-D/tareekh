"use client";

// What a lawyer can say. The layout registers going to pages, opening a
// client, tomorrow's hearings, and the commands that change a client's case:
// a stage or next date sent for the client's approval, a note, a reminder.
// Each change is read back and waits for a yes (the command route sees
// changes: true). The volunteer and reminders pages add their own.

import { useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Lang } from "@/core/domain/types";
import { LAWYER_VOICE } from "@/core/i18n/lawyer-voice-words";
import { longDate, todayIst } from "@/core/speech/format";
import type { ActionTarget, Chosen } from "@/core/voice-commands/types";
import { partiesOf } from "@/components/voice/app-actions";
import { usePageActions, type RunnableAction } from "@/components/voice/page-actions";

export type VoiceClient = { id: number; name: string; title: string; lang?: Lang; tags?: string[] };

type Sent = { request?: { id: number }; message?: { id: number } };

export async function postJson(url: string, body: unknown): Promise<Sent> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(j?.error?.message ?? `That didn't go through (${res.status}). Please try again.`);
  }
  return ((await res.json().catch(() => null)) as Sent | null) ?? {};
}

/** Takes back what was just sent to each client: an update still waiting, a note or reminder not yet seen. */
export function undoSent(sent: { id: string; out: Sent }[]): (() => Promise<void>) | undefined {
  const each = sent.filter((s) => s.out.request?.id || s.out.message?.id);
  if (!each.length) return undefined;
  return async () => {
    const results = await Promise.allSettled(
      each.map((s) =>
        postJson(`/api/v1/lawyer/clients/${s.id}`, s.out.request?.id ? { action: "withdraw", requestId: s.out.request.id } : { action: "unsend", messageId: s.out.message!.id }),
      ),
    );
    if (results.some((r) => r.status === "rejected")) throw new Error("not all undone");
  };
}

/** "Ram, Meena and Sita", in the language spoken. */
function listOf(names: string[], lang: Lang): string {
  try {
    return new Intl.ListFormat(`${lang}-IN`, { style: "long", type: "conjunction" }).format(names);
  } catch {
    return names.join(", ");
  }
}

export function LawyerVoiceActions({ clients, tomorrow }: { clients: VoiceClient[]; tomorrow: { name: string; court: string }[] }) {
  const router = useRouter();
  const path = usePathname();
  // On a client's own page, commands are about that client unless another is named.
  const here = /^\/lawyer\/cases\/(\d+)/.exec(path)?.[1];

  const actions = useMemo<RunnableAction[]>(() => {
    const targets: ActionTarget[] = clients.map((c) => ({ id: String(c.id), name: c.name, aliases: [c.title, ...partiesOf(c.title)].slice(0, 4), ...(c.tags?.length ? { tags: c.tags } : {}) }));
    const nameOf = (id?: string) => clients.find((c) => String(c.id) === id)?.name ?? "your client";
    const go = (id: string, label: string, href: string): RunnableAction => ({ id, kind: "go", changes: false, label, run: () => router.push(href) });
    // One client or several ("Ram and Meena", "all my clients", "tomorrow's cases").
    const forClients = { targets, multi: true, ...(here ? { defaultTarget: here } : {}) };
    /** The same change for each client named; what went through and what didn't, said back. */
    const send = async (c: Chosen, lang: Lang, body: (id: string) => unknown, done: (names: string) => string) => {
      const w = LAWYER_VOICE[lang];
      const ids = c.targets?.length ? c.targets : c.target ? [c.target] : [];
      if (!ids.length) throw new Error(w.whichClient);
      const sent: string[] = [];
      const done_: { id: string; out: Sent }[] = [];
      const failed: string[] = [];
      for (const id of ids) {
        try {
          done_.push({ id, out: await postJson(`/api/v1/lawyer/clients/${id}`, body(id)) });
          sent.push(nameOf(id));
        } catch (err) {
          failed.push(`${nameOf(id)} (${err instanceof Error ? err.message : "didn't go through"})`);
        }
      }
      router.refresh();
      if (!sent.length) throw new Error(w.notSent(failed.join("; ")));
      return { say: [done(listOf(sent, lang)), failed.length ? w.notSent(failed.join("; ")) : ""].filter(Boolean).join(" "), undo: undoSent(done_) };
    };
    // The reminder a client gets when nothing more was said: in the client's own language.
    const reminderFor = (id: string) => LAWYER_VOICE[clients.find((x) => String(x.id) === id)?.lang ?? "en"].reminderText;
    return [
      go("lawyer_overview", "Overview", "/lawyer"),
      go("lawyer_cases", "Clients' cases", "/lawyer/cases"),
      go("lawyer_requests", "Updates sent", "/lawyer/requests"),
      go("lawyer_reminders", "Reminders", "/lawyer/reminders"),
      go("lawyer_volunteer", "Volunteer queue", "/lawyer/volunteer"),
      {
        id: "show_tomorrow",
        kind: "read",
        changes: false,
        label: "Tomorrow's hearings",
        say: "show tomorrow's hearings",
        run: (_c, lang) => {
          const w = LAWYER_VOICE[lang];
          return tomorrow.length ? w.hearingsTomorrow(tomorrow.length, tomorrow.map((d) => `${d.name}, ${d.court}`).join("; ")) : w.noHearingsTomorrow;
        },
      },
      {
        id: "open_client",
        kind: "open",
        changes: false,
        label: "Open a client",
        say: "open my client",
        needs: ["target"],
        targets,
        run: (c) => router.push(`/lawyer/cases/${c.target}`),
      },
      {
        id: "update_cases",
        kind: "set",
        changes: true,
        label: "Update cases",
        say: "update Ram Prasad and Meena: next date 20 January, arguments",
        needs: ["target", "update"],
        ...forClients,
        run: (c, lang) => send(c, lang, () => ({ action: "propose", happenedOn: todayIst(), ...(c.stage ? { stage: c.stage } : {}), ...(c.date ? { nextDate: c.date } : {}) }), LAWYER_VOICE[lang].sentToApprove),
      },
      {
        id: "propose_stage",
        kind: "set",
        changes: true,
        label: "Move case to stage",
        say: "move the case to arguments",
        needs: ["target", "stage"],
        ...forClients,
        run: (c, lang) => send(c, lang, () => ({ action: "propose", happenedOn: todayIst(), stage: c.stage, ...(c.date ? { nextDate: c.date } : {}) }), LAWYER_VOICE[lang].sentToApprove),
      },
      {
        id: "propose_next_date",
        kind: "set",
        changes: true,
        label: "Set next date",
        say: "next date is 20 January",
        needs: ["target", "date"],
        ...forClients,
        run: (c, lang) => send(c, lang, () => ({ action: "propose", happenedOn: todayIst(), nextDate: c.date, ...(c.stage ? { stage: c.stage } : {}) }), LAWYER_VOICE[lang].sentToApprove),
      },
      {
        id: "message_client",
        kind: "send",
        changes: true,
        label: "Send a note",
        say: "ask Ram Prasad to bring the sale deed",
        needs: ["target", "text"],
        ...forClients,
        run: (c, lang) => send(c, lang, () => ({ action: "message", kind: "note", text: c.text, sendOn: todayIst() }), LAWYER_VOICE[lang].sent),
      },
      {
        id: "remind_client",
        kind: "send",
        changes: true,
        label: "Send a reminder",
        say: "send them another reminder",
        needs: ["target", "date"],
        // "Send them another reminder": today, unless a day is said.
        dateDefault: "today",
        ...forClients,
        run: (c, lang) =>
          send(c, lang, (id) => ({ action: "message", kind: "reminder", text: c.text ?? reminderFor(id), sendOn: c.date }), c.date && c.date > todayIst() ? LAWYER_VOICE[lang].reminderSet : LAWYER_VOICE[lang].reminderSent),
      },
      // Said on another page: these open the page that has them.
      { ...go("take_next", "Volunteer queue", "/lawyer/volunteer"), run: (_c, lang) => (router.push("/lawyer/volunteer"), LAWYER_VOICE[lang].volunteerHere) },
      { ...go("read_reminders", "Reminders", "/lawyer/reminders"), run: (_c, lang) => (router.push("/lawyer/reminders"), LAWYER_VOICE[lang].remindersHere) },
      { id: "read_page", kind: "read", changes: false, label: "Read this page" },
      { id: "go_back", kind: "go", changes: false, label: "Go back" },
      { id: "what_can_i_say", kind: "read", changes: false, label: "What can I say here" },
      { id: "stop", kind: "go", changes: false, label: "Stop", short: true },
    ];
  }, [clients, here, router, tomorrow]);
  usePageActions(actions, 1);
  return null;
}

/** The volunteer queue: take the request waiting longest. */
export function VolunteerVoiceActions({ next }: { next?: { id: number; said: string } }) {
  const router = useRouter();
  const actions = useMemo<RunnableAction[]>(
    () => [
      next
        ? {
            id: "take_next",
            kind: "set",
            changes: true,
            label: "Take the next volunteer request",
            say: "accept the next request",
            run: async (_c, lang) => {
              await postJson(`/api/v1/lawyer/queue/${next.id}`, { action: "take" });
              router.refresh();
              return next.said ? LAWYER_VOICE[lang].takenSaid(next.said) : LAWYER_VOICE[lang].taken;
            },
          }
        : { id: "take_next", kind: "read", changes: false, label: "Take the next volunteer request", say: "accept the next request", run: (_c, lang) => LAWYER_VOICE[lang].nobodyWaiting },
    ],
    [next, router],
  );
  usePageActions(actions);
  return null;
}

export type ComingReminder = { sendOn: string; clientName: string; text: string };

/** Reminders: read the coming ones aloud, in the language spoken (what each says stays as written). */
export function RemindersVoiceActions({ coming, upcoming, sent, today }: { coming: ComingReminder[]; upcoming: number; sent: number; today: string }) {
  const actions = useMemo<RunnableAction[]>(
    () => [
      {
        id: "read_reminders",
        kind: "read",
        changes: false,
        label: "Read my reminders",
        say: "read my reminders",
        run: (_c, lang) => {
          const w = LAWYER_VOICE[lang];
          if (!coming.length) return w.noReminders(sent);
          const items = coming.map((m) => w.reminderItem(m.sendOn === today ? w.today : longDate(m.sendOn, lang), m.clientName, m.text)).join(". ");
          return w.reminders(upcoming, items).slice(0, 900);
        },
      },
    ],
    [coming, upcoming, sent, today],
  );
  usePageActions(actions);
  return null;
}
