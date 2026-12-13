// The sign-in pages show the demo logins to judges only while SHOW_JUDGE_LOGINS=1,
// and DEMO_LAWYER_PASSWORD becomes the demo lawyer's password.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { DEMO_LAWYER, demoLawyerLogin, ensureLawyerDemo } from "@/services/lawyer-demo";
import { lawyerAccounts } from "@/services/lawyer-service";
import { accounts } from "@/services/accounts";
import { caseFile } from "@/platform/repositories/case-file";
import { DEMO_PERSON, demoPersonLogin } from "@/services/judge-demo";

const PW = "judges-try-this-1";

beforeEach(async () => {
  await useMemoryDbForTests();
});
afterEach(() => {
  delete process.env.SHOW_JUDGE_LOGINS;
  delete process.env.DEMO_LAWYER_PASSWORD;
  reloadConfig();
});

describe("logins for judges", () => {
  it("are hidden unless switched on", () => {
    process.env.DEMO_LAWYER_PASSWORD = PW;
    reloadConfig();
    expect(demoLawyerLogin()).toBeUndefined();
    process.env.SHOW_JUDGE_LOGINS = "1";
    reloadConfig();
    expect(demoLawyerLogin()).toEqual({ enrolment: DEMO_LAWYER.enrolment, password: PW });
  });

  it("the demo lawyer signs in with DEMO_LAWYER_PASSWORD", async () => {
    await ensureLawyerDemo();
    expect(await lawyerAccounts.signIn(DEMO_LAWYER.enrolment, PW)).toBeNull();
    process.env.DEMO_LAWYER_PASSWORD = PW;
    reloadConfig();
    await ensureLawyerDemo();
    expect(await lawyerAccounts.signIn(DEMO_LAWYER.enrolment, PW)).toMatch(/^[A-Za-z0-9_-]{20,}$/);
  });

  it("a demo person: shown only when switched on, signs in with the ID and name, and has cases", async () => {
    expect(await demoPersonLogin()).toBeUndefined();
    expect(await accounts.get(DEMO_PERSON.id)).toBeUndefined();
    process.env.SHOW_JUDGE_LOGINS = "1";
    reloadConfig();
    expect(await demoPersonLogin()).toEqual(DEMO_PERSON);
    const r = await accounts.signIn(DEMO_PERSON.id, DEMO_PERSON.name);
    expect("user" in r && r.user.id).toBe(DEMO_PERSON.id);
    expect((await caseFile.list(`u:${DEMO_PERSON.id}`)).length).toBe(3);
    // Again: nothing doubled.
    await demoPersonLogin();
    expect((await caseFile.list(`u:${DEMO_PERSON.id}`)).length).toBe(3);
  });
});
