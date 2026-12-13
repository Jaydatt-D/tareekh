"use client";

// What a lawyer can say. The layout registers going to pages, opening a
// client, tomorrow's hearings, and the commands that change a client's case:
// a stage or next date sent for the client's approval, a note, a reminder.
// Each change is read back and waits for a yes (the command route sees
// changes: true). The volunteer and reminders pages add their own.

import { useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { todayIst } from "@/core/speech/format";
import type { ActionTarget, Chosen } from "@/core/voice-commands/types";
import { partiesOf } from "@/components/voice/app-actions";
import { usePageActions, type RunnableAction } from "@/components/voice/page-actions";

export type VoiceClient = { id: number; name: string; title: string; tags?: string[] };

async function postJson(url: string, body: unknown): Promise<void> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(j?.error?.message ?? `That didn't go through (${res.status}). Please try again.`);
  }
}

const REMINDER_TEXT = "A reminder from your lawyer about your case.";

/** "Ram, Meena and Sita". */
function listOf(names: string[]): string {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function LawyerVoiceActions({ clients, tomorrow }: { clients: VoiceClient[]; tomorrow: string }) {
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
    const send = async (c: Chosen, body: unknown, done: (names: string) => string) => {
      const ids = c.targets?.length ? c.targets : c.target ? [c.target] : [];
      if (!ids.length) throw new Error("Which client? Say their name.");
      const sent: string[] = [];
      const failed: string[] = [];
      for (const id of ids) {
        try {
          await postJson(`/api/v1/lawyer/clients/${id}`, body);
          sent.push(nameOf(id));
        } catch (err) {
          failed.push(`${nameOf(id)} (${err instanceof Error ? err.message : "didn't go through"})`);
        }
      }
      router.refresh();
      if (!sent.length) throw new Error(`Not sent: ${failed.join("; ")}`);
      return [done(listOf(sent)), failed.length ? `Not sent to ${failed.join("; ")}.` : ""].filter(Boolean).join(" ");
    };
    return [
      go("lawyer_overview", "Overview", "/lawyer"),
      go("lawyer_cases", "Clients' cases", "/lawyer/cases"),
      go("lawyer_requests", "Updates sent", "/lawyer/requests"),
      go("lawyer_reminders", "Reminders", "/lawyer/reminders"),
      go("lawyer_volunteer", "Volunteer queue", "/lawyer/volunteer"),
      { id: "show_tomorrow", kind: "read", changes: false, label: "Tomorrow's hearings", say: "show tomorrow's hearings", answer: tomorrow },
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
        run: (c) => send(c, { action: "propose", happenedOn: todayIst(), ...(c.stage ? { stage: c.stage } : {}), ...(c.date ? { nextDate: c.date } : {}) }, (n) => `Sent to ${n} to approve.`),
      },
      {
        id: "propose_stage",
        kind: "set",
        changes: true,
        label: "Move case to stage",
        say: "move the case to arguments",
        needs: ["target", "stage"],
        ...forClients,
        run: (c) => send(c, { action: "propose", happenedOn: todayIst(), stage: c.stage, ...(c.date ? { nextDate: c.date } : {}) }, (n) => `Sent to ${n} to approve.`),
      },
      {
        id: "propose_next_date",
        kind: "set",
        changes: true,
        label: "Set next date",
        say: "next date is 20 January",
        needs: ["target", "date"],
        ...forClients,
        run: (c) => send(c, { action: "propose", happenedOn: todayIst(), nextDate: c.date, ...(c.stage ? { stage: c.stage } : {}) }, (n) => `Sent to ${n} to approve.`),
      },
      {
        id: "message_client",
        kind: "send",
        changes: true,
        label: "Send a note",
        say: "ask Ram Prasad to bring the sale deed",
        needs: ["target", "text"],
        ...forClients,
        run: (c) => send(c, { action: "message", kind: "note", text: c.text, sendOn: todayIst() }, (n) => `Sent to ${n}.`),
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
        run: (c) =>
          send(c, { action: "message", kind: "reminder", text: c.text ?? REMINDER_TEXT, sendOn: c.date }, (n) => (c.date && c.date > todayIst() ? `Reminder set for ${n}.` : `Reminder sent to ${n}.`)),
      },
      // Said on another page: these open the page that has them.
      { ...go("take_next", "Volunteer queue", "/lawyer/volunteer"), answer: "Here is the volunteer queue. Say: accept the next request." },
      { ...go("read_reminders", "Reminders", "/lawyer/reminders"), answer: "Here are your reminders. Say: read my reminders." },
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
            run: async () => {
              await postJson(`/api/v1/lawyer/queue/${next.id}`, { action: "take" });
              router.refresh();
              return next.said ? `It's yours now. They said: ${next.said}` : "It's yours now.";
            },
          }
        : { id: "take_next", kind: "read", changes: false, label: "Take the next volunteer request", say: "accept the next request", answer: "Nobody is waiting right now." },
    ],
    [next, router],
  );
  usePageActions(actions);
  return null;
}

/** Reminders: read the coming ones aloud. */
export function RemindersVoiceActions({ answer }: { answer: string }) {
  const actions = useMemo<RunnableAction[]>(() => [{ id: "read_reminders", kind: "read", changes: false, label: "Read my reminders", say: "read my reminders", answer }], [answer]);
  usePageActions(actions);
  return null;
}
