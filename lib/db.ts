// A tiny JSON-file store: sessions, tracked cases and reminders. The app runs
// as a single Node process, so synchronous read-modify-write is safe. Writes
// go to a temp file first and are renamed into place so a crash never leaves
// half a file behind.

import fs from "node:fs";
import path from "node:path";
import { config } from "./config";
import type { Lang } from "./languages";

export type Channel = "web" | "whatsapp" | "voice";

export type Stage = "idle" | "confirm" | "choose" | "advice" | "await_phone" | "await_cnr_rest";

export type Session = {
  id: string;
  channel: Channel;
  phone?: string;
  lang: Lang;
  stage: Stage;
  /** CNR waiting for a yes/no, or the candidates waiting for a choice. */
  pendingCnr?: string;
  candidates?: string[];
  partialCnr?: string;
  lastCnr?: string;
  failures: number;
  updatedAt: string;
};

export type TrackedCase = {
  cnr: string;
  title: string;
  court: string;
  nextDate?: string;
  lang: Lang;
  phone?: string;
  channel: Channel;
  lastSummary: string;
  source: "sample" | "live";
  updatedAt: string;
};

export type ReminderStatus = "scheduled" | "sent" | "failed";

export type Reminder = {
  id: string;
  cnr: string;
  phone: string;
  channel: "whatsapp" | "call";
  lang: Lang;
  court: string;
  hearingDate: string;
  sendAt: string;
  status: ReminderStatus;
  error?: string;
  sentAt?: string;
  createdAt: string;
};

type Data = {
  sessions: Record<string, Session>;
  cases: Record<string, TrackedCase>;
  reminders: Reminder[];
};

const EMPTY: Data = { sessions: {}, cases: {}, reminders: [] };

let cache: Data | null = null;

function dbFile(): string {
  return path.join(config.dataDir, "tareekh.json");
}

function load(): Data {
  if (cache) return cache;
  try {
    const raw = fs.readFileSync(dbFile(), "utf8");
    const parsed = JSON.parse(raw) as Partial<Data>;
    cache = { ...structuredClone(EMPTY), ...parsed } as Data;
  } catch {
    cache = structuredClone(EMPTY);
  }
  return cache;
}

function save(data: Data) {
  cache = data;
  try {
    fs.mkdirSync(config.dataDir, { recursive: true });
    const file = dbFile();
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, file);
  } catch (err) {
    // Keep working in memory if the disk is read-only.
    console.error("[db] could not write data file:", err);
  }
}

export const db = {
  getSession(id: string, init: () => Session): Session {
    const data = load();
    return data.sessions[id] ?? init();
  },
  saveSession(session: Session) {
    const data = load();
    data.sessions[session.id] = { ...session, updatedAt: new Date().toISOString() };
    save(data);
  },
  listCases(): TrackedCase[] {
    return Object.values(load().cases).sort((a, b) => (a.nextDate ?? "9999").localeCompare(b.nextDate ?? "9999"));
  },
  upsertCase(c: TrackedCase) {
    const data = load();
    const existing = data.cases[c.cnr];
    data.cases[c.cnr] = { ...existing, ...c, phone: c.phone ?? existing?.phone };
    save(data);
  },
  listReminders(): Reminder[] {
    return [...load().reminders].sort((a, b) => a.sendAt.localeCompare(b.sendAt));
  },
  getReminder(id: string): Reminder | undefined {
    return load().reminders.find((r) => r.id === id);
  },
  /** One reminder per case, phone and hearing date. */
  upsertReminder(r: Reminder): Reminder {
    const data = load();
    const idx = data.reminders.findIndex(
      (x) => x.cnr === r.cnr && x.phone === r.phone && x.hearingDate === r.hearingDate,
    );
    if (idx >= 0) {
      const existing = data.reminders[idx];
      if (existing.status === "sent") return existing;
      data.reminders[idx] = { ...r, id: existing.id, createdAt: existing.createdAt };
    } else {
      data.reminders.push(r);
    }
    save(data);
    return data.reminders[idx >= 0 ? idx : data.reminders.length - 1];
  },
  updateReminder(id: string, patch: Partial<Reminder>) {
    const data = load();
    const r = data.reminders.find((x) => x.id === id);
    if (!r) return;
    Object.assign(r, patch);
    save(data);
  },
  /** For tests. */
  reset() {
    cache = structuredClone(EMPTY);
  },
};
