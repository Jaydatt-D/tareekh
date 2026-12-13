// The lawyer console: a lawyer sees a case only after the client gives them a
// code; an update waits for the client's yes before it reaches their diary;
// reminders stay in the app; the volunteer queue can be claimed.

import crypto from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { reloadConfig } from "@/platform/config";
import { store, useMemoryDbForTests } from "@/platform/db";
import { caseDiary } from "@/platform/repositories/case-diary";
import { assist } from "@/platform/repositories/assist";
import { todayIst, addDays } from "@/core/speech/format";
import { clientSide, lawyerAccounts, lawyerOverview, lawyerQueue, lawyerSide, checkPassword, hashPassword } from "@/services/lawyer-service";
import { DEMO_LAWYER, ensureLawyerDemo } from "@/services/lawyer-demo";
import { signedIn } from "./support/sign-in";

const CNR = "BRPT010012342023";
const owner = () => crypto.randomUUID();
const today = () => todayIst();

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
});

async function lawyerWithPassword() {
  const l = await lawyerAccounts.create({ name: "Adv. Test", enrolment: `T/${crypto.randomInt(1e6)}/2020` });
  const { code } = await lawyerAccounts.invite(l.id);
  await lawyerAccounts.join(code, "a-long-password");
  return l;
}

describe("accounts", () => {
  it("hashes passwords and checks them", () => {
    const h = hashPassword("correct horse");
    expect(checkPassword("correct horse", h)).toBe(true);
    expect(checkPassword("wrong", h)).toBe(false);
    expect(checkPassword("x", null)).toBe(false);
  });

  it("makes codes that can't be misread, and takes them typed with a dash, spaces or in small letters", async () => {
    const l = await lawyerAccounts.create({ name: "Adv. B", enrolment: "b/2/2021" });
    for (let i = 0; i < 20; i++) {
      const { code } = await lawyerAccounts.invite(l.id);
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    }
    const { code } = await lawyerAccounts.invite(l.id);
    await lawyerAccounts.join(` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `, "a-long-password");
    expect(await lawyerAccounts.signIn("b/2/2021", "a-long-password")).toBeTruthy();
  });

  it("sets a password from an invite code once, then signs in", async () => {
    const l = await lawyerAccounts.create({ name: "Adv. A", enrolment: "a/1/2020" });
    expect(l.hasPassword).toBe(false);
    const { code } = await lawyerAccounts.invite(l.id);
    await lawyerAccounts.join(code, "a-long-password");
    await expect(lawyerAccounts.join(code, "another-password")).rejects.toThrow(/wrong or has expired/);
    expect(await lawyerAccounts.signIn("A/1/2020", "nope")).toBeNull();
    const token = await lawyerAccounts.signIn("a/1/2020", "a-long-password");
    expect((await lawyerAccounts.fromToken(token))?.id).toBe(l.id);
    await lawyerAccounts.signOut(token!);
    expect(await lawyerAccounts.fromToken(token)).toBeNull();
  });
});

describe("clients by consent", () => {
  it("links a client only from the code they gave, once", async () => {
    const l = await lawyerWithPassword();
    const me = owner();
    expect(await lawyerSide.cases(l.id)).toHaveLength(0);
    const { code } = await clientSide.shareCode(me, CNR, "hi", "Ram Prasad");
    const link = await lawyerSide.addClient(l.id, code);
    expect(link).toMatchObject({ ownerId: me, cnr: CNR, clientName: "Ram Prasad", status: "active" });
    await expect(lawyerSide.addClient(l.id, code)).rejects.toThrow(/wrong or has expired/);
    const cases = await lawyerSide.cases(l.id);
    expect(cases[0]).toMatchObject({ cnr: CNR, title: "Ram Prasad vs Shyam Lal" });
    expect((await clientSide.lawyers(CNR))[0].lawyerName).toBe("Adv. Test");
  });

  it("a client who shares from their account is shown by the account's name", async () => {
    const l = await lawyerWithPassword();
    const { owner: me, cookie } = await signedIn("asha.lawyer", "Asha Devi");
    const { POST } = await import("@/app/api/v1/cases/[cnr]/lawyer/route");
    const res = await POST(new Request(`http://x/api/v1/cases/${CNR}/lawyer?lang=hi`, { method: "POST", headers: { cookie }, body: JSON.stringify({ action: "share" }) }), { params: Promise.resolve({ cnr: CNR }) });
    expect(res.status).toBe(200);
    const { code } = (await res.json()) as { code: string };
    expect(await lawyerSide.addClient(l.id, code)).toMatchObject({ ownerId: me, clientName: "Asha Devi" });
  });

  it("a lawyer cannot touch another lawyer's client", async () => {
    const a = await lawyerWithPassword();
    const b = await lawyerWithPassword();
    const { code } = await clientSide.shareCode(owner(), CNR, "hi");
    const link = await lawyerSide.addClient(a.id, code);
    await expect(lawyerSide.propose(b.id, link.id, { happenedOn: today(), note: "x" })).rejects.toThrow(/not linked/);
    await expect(lawyerSide.message(b.id, link.id, { kind: "reminder", text: "x" })).rejects.toThrow(/not linked/);
  });
});

describe("updates need the client's yes", () => {
  it("writes to the client's diary only after they accept", async () => {
    const l = await lawyerWithPassword();
    const me = owner();
    const { code } = await clientSide.shareCode(me, CNR, "hi");
    const link = await lawyerSide.addClient(l.id, code);
    const req = await lawyerSide.propose(l.id, link.id, { happenedOn: addDays(today(), -1), stage: "evidence", nextDate: addDays(today(), 20), note: "Witness examined." });
    expect(await caseDiary.list(me, CNR)).toHaveLength(0);
    expect((await clientSide.pending(CNR)).map((r) => r.id)).toEqual([req.id]);
    await clientSide.decide(me, CNR, req.id, true);
    const diary = await caseDiary.list(me, CNR);
    expect(diary).toHaveLength(1);
    expect(diary[0]).toMatchObject({ by: "lawyer", note: "Witness examined.", nextDate: addDays(today(), 20) });
    await expect(clientSide.decide(me, CNR, req.id, true)).rejects.toThrow(/already answered/);
  });

  it("a declined update changes nothing, and is answered only on its own case", async () => {
    const l = await lawyerWithPassword();
    const me = owner();
    const { code } = await clientSide.shareCode(me, CNR, "hi");
    const link = await lawyerSide.addClient(l.id, code);
    const req = await lawyerSide.propose(l.id, link.id, { happenedOn: today(), note: "Settlement talks." });
    await expect(clientSide.decide(me, "DLND010009872019", req.id, true)).rejects.toThrow();
    await clientSide.decide(me, CNR, req.id, false);
    expect(await caseDiary.list(me, CNR)).toHaveLength(0);
    expect((await lawyerSide.requests(l.id))[0].status).toBe("declined");
  });

  it("a lawyer can take back an update only while it waits", async () => {
    const l = await lawyerWithPassword();
    const me = owner();
    const { code } = await clientSide.shareCode(me, CNR, "hi");
    const link = await lawyerSide.addClient(l.id, code);
    const first = await lawyerSide.propose(l.id, link.id, { happenedOn: today(), note: "Wrong client." });
    await lawyerSide.withdraw(l.id, link.id, first.id);
    expect(await lawyerSide.requests(l.id)).toHaveLength(0);
    const second = await lawyerSide.propose(l.id, link.id, { happenedOn: today(), note: "Settlement talks." });
    await clientSide.decide(me, CNR, second.id, false);
    await expect(lawyerSide.withdraw(l.id, link.id, second.id)).rejects.toThrow(/already answered/);
    const other = await lawyerWithPassword();
    await expect(lawyerSide.withdraw(other.id, link.id, second.id)).rejects.toThrow();
  });

  it("a lawyer can take back a note only before the client has seen it", async () => {
    const l = await lawyerWithPassword();
    const me = owner();
    const { code } = await clientSide.shareCode(me, CNR, "hi");
    const link = await lawyerSide.addClient(l.id, code);
    const wrong = await lawyerSide.message(l.id, link.id, { kind: "note", text: "Meant for someone else." });
    await lawyerSide.unsend(l.id, link.id, wrong.id);
    expect(await lawyerSide.messages(l.id)).toHaveLength(0);
    const note = await lawyerSide.message(l.id, link.id, { kind: "note", text: "Bring your Aadhaar." });
    const other = await lawyerWithPassword();
    await expect(lawyerSide.unsend(other.id, link.id, note.id)).rejects.toThrow();
    // Opening the case page marks it seen: from then on it stays.
    await clientSide.messages(CNR);
    await expect(lawyerSide.unsend(l.id, link.id, note.id)).rejects.toThrow(/already seen/);
    expect(await lawyerSide.messages(l.id)).toHaveLength(1);
  });

  it("refuses an update that makes no sense", async () => {
    const l = await lawyerWithPassword();
    const { code } = await clientSide.shareCode(owner(), CNR, "hi");
    const link = await lawyerSide.addClient(l.id, code);
    await expect(lawyerSide.propose(l.id, link.id, { happenedOn: addDays(today(), 3), note: "x" })).rejects.toThrow(/future/);
    await expect(lawyerSide.propose(l.id, link.id, { happenedOn: today() })).rejects.toThrow(/stage, a next date or a note/);
  });

  it("removing the lawyer ends their access and drops what was waiting", async () => {
    const l = await lawyerWithPassword();
    const me = owner();
    const { code } = await clientSide.shareCode(me, CNR, "hi");
    const link = await lawyerSide.addClient(l.id, code);
    await lawyerSide.propose(l.id, link.id, { happenedOn: today(), note: "x" });
    expect(await clientSide.remove(CNR, link.id)).toBe(true);
    expect(await clientSide.pending(CNR)).toHaveLength(0);
    expect(await lawyerSide.cases(l.id)).toHaveLength(0);
    await expect(lawyerSide.propose(l.id, link.id, { happenedOn: today(), note: "y" })).rejects.toThrow(/not linked/);
  });
});

describe("a lawyer follows the case, not the person", () => {
  it("anyone who opens the case sees its lawyer, updates and reminders", async () => {
    const l = await lawyerWithPassword();
    const sharer = owner();
    const { code } = await clientSide.shareCode(sharer, CNR, "hi");
    const link = await lawyerSide.addClient(l.id, code);
    const accepted = await lawyerSide.propose(l.id, link.id, { happenedOn: addDays(today(), -1), stage: "evidence", nextDate: addDays(today(), 20), note: "Witness examined." });
    await clientSide.decide(sharer, CNR, accepted.id, true);
    const waiting = await lawyerSide.propose(l.id, link.id, { happenedOn: today(), note: "Certified copy applied for." });
    await lawyerSide.message(l.id, link.id, { kind: "reminder", text: "Bring your Aadhaar." });

    const other = owner();
    expect((await clientSide.lawyers(CNR)).map((x) => x.lawyerName)).toEqual(["Adv. Test"]);
    expect((await clientSide.pending(CNR)).map((r) => r.id)).toEqual([waiting.id]);
    expect((await clientSide.messages(CNR)).map((m) => m.text)).toEqual(["Bring your Aadhaar."]);
    const diary = await caseDiary.list(other, CNR);
    expect(diary).toHaveLength(1);
    expect(diary[0]).toMatchObject({ by: "lawyer", note: "Witness examined." });
    // Their own notes stay their own.
    await caseDiary.add(sharer, CNR, { happenedOn: today(), note: "My own note." }, "typed");
    expect((await caseDiary.list(other, CNR)).map((e) => e.note)).toEqual(["Witness examined."]);

    // They can answer the update and remove the lawyer's entry, on this case only.
    await clientSide.decide(other, CNR, waiting.id, false);
    expect(await caseDiary.remove(other, diary[0].id)).toBe(false);
    expect(await caseDiary.remove(other, diary[0].id, "DLND010009872019")).toBe(false);
    expect(await caseDiary.remove(other, diary[0].id, CNR)).toBe(true);
  });

  it("a second code for the same case does not link the lawyer twice", async () => {
    const l = await lawyerWithPassword();
    const first = await lawyerSide.addClient(l.id, (await clientSide.shareCode(owner(), CNR, "hi")).code);
    const again = await lawyerSide.addClient(l.id, (await clientSide.shareCode(owner(), CNR, "hi")).code);
    expect(again.id).toBe(first.id);
    expect(await clientSide.lawyers(CNR)).toHaveLength(1);
  });

  it("the starting data's cases show their lawyer to whoever opens them", async () => {
    const id = await ensureLawyerDemo();
    const cnrs = (await lawyerSide.cases(id)).map((c) => c.cnr);
    for (const cnr of cnrs) expect((await clientSide.lawyers(cnr)).map((x) => x.lawyerName)).toContain(DEMO_LAWYER.name);
    const someone = owner();
    const diaries = await Promise.all(cnrs.map((cnr) => caseDiary.list(someone, cnr)));
    expect(diaries.some((d) => d.some((e) => e.by === "lawyer"))).toBe(true);
  });
});

describe("reminders and the queue", () => {
  it("shows a reminder on the client's case page on its day, and marks it seen", async () => {
    const l = await lawyerWithPassword();
    const me = owner();
    const { code } = await clientSide.shareCode(me, CNR, "hi");
    const link = await lawyerSide.addClient(l.id, code);
    await lawyerSide.message(l.id, link.id, { kind: "reminder", text: "Bring your Aadhaar." });
    await lawyerSide.message(l.id, link.id, { kind: "reminder", text: "Later one.", sendOn: addDays(today(), 3) });
    const shown = await clientSide.messages(CNR);
    expect(shown.map((m) => m.text)).toEqual(["Bring your Aadhaar."]);
    expect((await lawyerSide.messages(l.id)).find((m) => m.text === "Bring your Aadhaar.")?.seenAt).toBeTruthy();
  });

  it("lets a lawyer take an open request; another lawyer's claim stands", async () => {
    const a = await lawyerWithPassword();
    const b = await lawyerWithPassword();
    const r = await assist.create({ kind: "find_case", lang: "hi", details: { said: "x" } });
    await lawyerQueue.claim(a.id, r.id, true);
    await expect(lawyerQueue.claim(b.id, r.id, true)).rejects.toThrow(/Someone else/);
    expect((await lawyerQueue.list()).find((q) => q.id === r.id)?.claimedByName).toBe("Adv. Test");
    await lawyerQueue.claim(a.id, r.id, false);
    await lawyerQueue.claim(b.id, r.id, true);
  });
});

describe("starting data", () => {
  it("is laid down once, with clients, updates, reminders and queue requests", async () => {
    const id = await ensureLawyerDemo();
    expect(await ensureLawyerDemo()).toBe(id);
    const db = await store();
    expect((await db.all("SELECT 1 FROM lawyers WHERE enrolment = ?", DEMO_LAWYER.enrolment)).length).toBe(1);
    const cases = await lawyerSide.cases(id);
    expect(cases.length).toBe(9);
    expect(cases.every((c) => c.title.includes(" vs "))).toBe(true);
    const o = await lawyerOverview(id);
    expect(o.clients).toBe(9);
    expect(o.pending).toBeGreaterThan(0);
    expect(o.accepted30 + o.declined30).toBeGreaterThan(0);
    expect(o.messages7).toBeGreaterThan(0);
    expect(o.queueOpen).toBe(3);
    expect(o.week).toHaveLength(7);
    // Nothing that could be sent outside the app: no phone numbers anywhere.
    expect((await db.all("SELECT 1 FROM assist_requests WHERE contact IS NOT NULL")).length).toBe(0);
    expect((await db.all("SELECT 1 FROM outbox")).length).toBe(0);
  });
});
