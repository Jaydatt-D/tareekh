// The sign-in pages show the demo logins to judges only while SHOW_JUDGE_LOGINS=1,
// and DEMO_LAWYER_PASSWORD becomes the demo lawyer's password.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { DEMO_LAWYER, demoLawyerLogin, ensureLawyerDemo } from "@/services/lawyer-demo";
import { lawyerAccounts } from "@/services/lawyer-service";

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
});
