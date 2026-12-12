"use client";

// What a lawyer can say. The layout registers going to pages, opening a
// client, tomorrow's hearings, and the commands that change a client's case:
// a stage or next date sent for the client's approval, a note, a reminder.
// Each change is read back and waits for a yes (the command route sees
// changes: true). The volunteer and reminders pages add their own.

import { useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { todayIst } from "@/core/speech/format";
import type { ActionTarget } from "@/core/voice-commands/types";
import { partiesOf } from "@/components/voice/app-actions";
import { usePageActions, type RunnableAction } from "@/components/voice/page-actions";

export type VoiceClient = { id: number; name: string; title: string };

async function postJson(url: string, body: unknown): Promise<void> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(j?.error?.message ?? `That didn't go through (${res.status}). Please try again.`);
  }
}

const REMINDER_TEXT = "A reminder from your lawyer about your case.";

export function LawyerVoiceActions({ clients, tomorrow }: { clients: VoiceClient[]; tomorrow: string }) {
  const router = useRouter();
  const path = usePathname();
  // On a client's own page, commands are about that client unless another is named.
  const here = /^\/lawyer\/cases\/(\d+)/.exec(path)?.[1];

  const actions = useMemo<RunnableAction[]>(() => {
    const targets: ActionTarget[] = clients.map((c) => ({ id: String(c.id), name: c.name, aliases: [c.title, ...partiesOf(c.title)].slice(0, 4) }));
    const nameOf = (id?: string) => clients.find((c) => String(c.id) === id)?.name ?? "your client";
    const go = (id: string, label: string, href: string): RunnableAction => ({ id, kind: "go", changes: false, label, run: () => router.push(href) });
    const forClient = { targets, ...(here ? { defaultTarget: here } : {}) };
    const send = async (id: string | undefined, body: unknown, done: string) => {
      if (!id) throw new Error("Which client? Say their name.");
      await postJson(`/api/v1/lawyer/clients/${id}`, body);
      router.refresh();
      return done;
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
        id: "propose_stage",
        kind: "set",
        changes: true,
        label: "Move case to stage",
        say: "move the case to arguments",
        needs: ["target", "stage"],
        ...forClient,
        run: (c) => send(c.target, { action: "propose", happenedOn: todayIst(), stage: c.stage }, `Sent to ${nameOf(c.target)} to approve.`),
      },
      {
        id: "propose_next_date",
        kind: "set",
        changes: true,
        label: "Set next date",
        say: "next date is 20 January",
        needs: ["target", "date"],
        ...forClient,
        run: (c) => send(c.target, { action: "propose", happenedOn: todayIst(), nextDate: c.date }, `Sent to ${nameOf(c.target)} to approve.`),
      },
      {
        id: "message_client",
        kind: "send",
        changes: true,
        label: "Send a note",
        say: "message my client",
        needs: ["target", "text"],
        ...forClient,
        run: (c) => send(c.target, { action: "message", kind: "note", text: c.text, sendOn: todayIst() }, `Sent to ${nameOf(c.target)}.`),
      },
      {
        id: "remind_client",
        kind: "send",
        changes: true,
        label: "Set a reminder",
        say: "remind my client on Friday",
        needs: ["target", "date"],
        ...forClient,
        run: (c) => send(c.target, { action: "message", kind: "reminder", text: c.text ?? REMINDER_TEXT, sendOn: c.date }, `Reminder set for ${nameOf(c.target)}.`),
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
