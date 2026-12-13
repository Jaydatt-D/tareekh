// Pages stay current without a reload: the live version changes when a lawyer
// sends an update or the person answers it; an accepted update shows on the
// case as "From your lawyer" and stays listed on the lawyer tab.

import crypto from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { liveVersion, resetLive } from "@/platform/repositories/live";
import { todayIst, addDays } from "@/core/speech/format";
import { clientSide, lawyerAccounts, lawyerSide } from "@/services/lawyer-service";
import { signedIn } from "./support/sign-in";
import * as lawyerRoute from "@/app/api/v1/cases/[cnr]/lawyer/route";
import * as diaryRoute from "@/app/api/v1/cases/[cnr]/diary/route";
import * as liveRoute from "@/app/api/v1/live/route";

const CNR = "BRPT010012342023";
const ctx = { params: Promise.resolve({ cnr: CNR }) };

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
  resetLive();
});

async function linked(owner: string) {
  const l = await lawyerAccounts.create({ name: "Adv. Live", enrolment: `L/${crypto.randomInt(1e6)}/2020` });
  const { code } = await clientSide.shareCode(owner, CNR, "en");
  return { l, link: await lawyerSide.addClient(l.id, code) };
}

describe("live version", () => {
  it("changes when the client opens a reminder, so the lawyer's pages say Seen", async () => {
    const { owner } = await signedIn("live-seen");
    const { l, link } = await linked(owner);
    await lawyerSide.message(l.id, link.id, { kind: "reminder", text: "Hearing tomorrow." });
    resetLive();
    const before = await liveVersion("lawyer");
    await clientSide.messages(CNR); // the client's case page: marks it seen
    resetLive();
    expect(await liveVersion("lawyer")).not.toBe(before);
  });


  it("changes when a lawyer sends an update and when it is answered, for every kind of page", async () => {
    const { owner } = await signedIn("live-1");
    const { l, link } = await linked(owner);
    resetLive();
    const before = { person: await liveVersion("person"), lawyer: await liveVersion("lawyer"), console: await liveVersion("console") };
    const req = await lawyerSide.propose(l.id, link.id, { happenedOn: todayIst(), note: "Bring the original papers." });
    resetLive();
    const sent = { person: await liveVersion("person"), lawyer: await liveVersion("lawyer"), console: await liveVersion("console") };
    for (const k of ["person", "lawyer", "console"] as const) expect(sent[k], k).not.toBe(before[k]);
    await clientSide.decide(owner, CNR, req.id, true);
    resetLive();
    expect(await liveVersion("lawyer")).not.toBe(sent.lawyer);
    // Nothing changed: the same answer.
    resetLive();
    expect(await liveVersion("person")).toBe(await liveVersion("person"));
  });

  it("the endpoint answers with a version only", async () => {
    const res = await liveRoute.GET(new Request("http://localhost/api/v1/live?scope=lawyer"), undefined as never);
    const body = await res.json();
    expect(Object.keys(body)).toEqual(["v"]);
    expect(body.v).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("an accepted update is visible", () => {
  it("in the case as 'From your lawyer', and on the lawyer tab as added", async () => {
    const { owner, cookie } = await signedIn("live-2");
    const { l, link } = await linked(owner);
    const req = await lawyerSide.propose(l.id, link.id, { happenedOn: addDays(todayIst(), -1), stage: "evidence", note: "Witness examined." });
    const post = await lawyerRoute.POST(new Request(`http://localhost/api/v1/cases/${CNR}/lawyer?lang=en`, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ action: "accept", id: req.id }) }), ctx);
    const view = await post.json();
    expect(view.pending).toHaveLength(0);
    expect(view.answered).toMatchObject([{ id: req.id, accepted: true, lawyer: "Adv. Live", draft: { note: "Witness examined." } }]);

    const g = await diaryRoute.GET(new Request(`http://localhost/api/v1/cases/${CNR}/diary?lang=en`, { headers: { cookie } }), ctx);
    const { card } = await g.json();
    expect(card.diary[0]).toMatchObject({ by: "lawyer", note: "Witness examined." });
    const day = card.timeline.find((t: { entryId?: number }) => t.entryId === card.diary[0].id);
    expect(day.from).toBe("From your lawyer");
  });
});

describe("a case they added themselves (PAPER-…)", () => {
  it("can have a lawyer: code, update, notes and reminders all reach it", async () => {
    const { caseService } = await import("@/services/case-service");
    const { myCases } = await import("@/platform/repositories/my-cases");
    const { owner, cookie } = await signedIn("live-paper");
    const base = (await caseService.get(CNR))!.record;
    const PAPER = "PAPER-ABCDEF0123";
    await myCases.put(owner, { ...base, cnr: PAPER }, "paper");
    const pctx = { params: Promise.resolve({ cnr: PAPER }) };
    const call = (body?: object) =>
      lawyerRoute[body ? "POST" : "GET"](
        new Request(`http://localhost/api/v1/cases/${PAPER}/lawyer?lang=en`, body ? { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) } : { headers: { cookie } }),
        pctx,
      );
    expect((await call()).status).toBe(200);
    const share = await call({ action: "share" });
    expect(share.status).toBe(200);
    const { code } = await share.json();

    const l = await lawyerAccounts.create({ name: "Adv. Paper", enrolment: `P/${crypto.randomInt(1e6)}/2020` });
    const link = await lawyerSide.addClient(l.id, code);
    const seen = await lawyerSide.client(l.id, link.id);
    expect(seen.link.title).toBe(`${base.petitioners[0].name} vs ${base.respondents[0].name}`);
    await lawyerSide.message(l.id, link.id, { kind: "note", text: "Bring your Aadhaar card." });
    await lawyerSide.message(l.id, link.id, { kind: "reminder", text: "Hearing tomorrow." });
    await lawyerSide.message(l.id, link.id, { kind: "reminder", text: "Hearing tomorrow." });
    const view = await (await call()).json();
    expect(view.messages.map((m: { text: string }) => m.text).sort()).toEqual(["Bring your Aadhaar card.", "Hearing tomorrow.", "Hearing tomorrow."]);
  });
});
