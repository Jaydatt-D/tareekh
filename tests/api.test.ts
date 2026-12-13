// Route handlers called directly: validation, the error envelope, request
// ids, and the WhatsApp webhook with signatures off (no Twilio keys → the
// reply is "simulated", never sent).

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ after: (fn: () => unknown) => void Promise.resolve().then(fn) }));

import { useMemoryDbForTests } from "@/platform/db";
import { reloadConfig } from "@/platform/config";
import { POST as turn } from "@/app/api/v1/turn/route";
import { GET as status } from "@/app/api/v1/status/route";
import { GET as caseGet } from "@/app/api/v1/cases/[cnr]/route";
import { POST as whatsapp } from "@/app/api/twilio/whatsapp/route";
import { turns } from "@/platform/repositories/turns";
import { signedIn } from "./support/sign-in";

function form(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

let cookie = "";
beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_|^CONSOLE_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
  cookie = (await signedIn("api-tester")).cookie;
});

describe("POST /api/v1/turn", () => {
  it("refuses a turn from someone not signed in, with the error envelope and a request id", async () => {
    const res = await turn(new Request("http://x/api/v1/turn", { method: "POST", body: form({ sessionId: "abcdefgh-1234", text: "hi" }) }), {});
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("UNAUTHORIZED");
    expect(body.error.requestId).toBeTruthy();
    expect(res.headers.get("x-request-id")).toBe(body.error.requestId);
  });

  it("rejects an empty turn", async () => {
    const res = await turn(new Request("http://x/api/v1/turn", { method: "POST", body: form({ sessionId: "abcdefgh-1234" }), headers: { cookie } }), {});
    expect(res.status).toBe(400);
  });

  it("runs a turn and returns a confirm prompt", async () => {
    const res = await turn(
      new Request("http://x/api/v1/turn", { method: "POST", body: form({ sessionId: "abcdefgh-1234", text: "Ram Prasad vs Shyam Lal Patna", source: "typed" }), headers: { cookie } }),
      {},
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.kind).toBe("confirm");
    // Typed: answered in text, spoken only if the person taps Listen.
    expect(body.speech.engine).toBe("on_request");
  });

  it("opens a case's chat: needs a real CNR, then answers about it", async () => {
    const post = (f: Record<string, string>) => turn(new Request("http://x/api/v1/turn", { method: "POST", body: form({ sessionId: "abcdefgh-5678", ...f }), headers: { cookie } }), {});
    expect((await post({ action: "open_case" })).status).toBe(400);
    expect((await post({ action: "open_case", cnr: "BRPT0100" })).status).toBe(400);
    const res = await post({ action: "open_case", cnr: "BRPU020045672022", lang: "en" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.kind).toBe("answer");
    expect(body.card.cnr).toBe("BRPU020045672022");
  });
});

describe("GET routes", () => {
  it("reports every key as not set, without values", async () => {
    const body = await (await status(new Request("http://x/api/v1/status"), {})).json();
    expect(Object.values(body.keys).every((v) => v === false)).toBe(true);
    expect(JSON.stringify(body)).not.toMatch(/sk-ant|Bearer/);
    // The first call in this file loads the route and opens the database: slow on a busy laptop.
  }, 30_000);

  it("returns a case card and 404s an unknown CNR", async () => {
    const ok = await caseGet(new Request("http://x/api/v1/cases/BRPT010012342023?lang=en"), { params: Promise.resolve({ cnr: "BRPT010012342023" }) });
    expect((await ok.json()).card.journey.steps.length).toBe(8);
    const missing = await caseGet(new Request("http://x/api/v1/cases/BRPT019999992023"), { params: Promise.resolve({ cnr: "BRPT019999992023" }) });
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("CASE_NOT_FOUND");
  });
});

describe("WhatsApp webhook", () => {
  it("rejects unsigned requests when signatures are required", async () => {
    const res = await whatsapp(new Request("http://x/api/twilio/whatsapp", { method: "POST", body: form({ From: "whatsapp:+919876543210", Body: "hi" }) }));
    expect(res.status).toBe(403);
  });

  it("acknowledges at once and runs the turn afterwards", async () => {
    process.env.TWILIO_VALIDATE_SIGNATURE = "false";
    reloadConfig();
    const res = await whatsapp(
      new Request("http://x/api/twilio/whatsapp", { method: "POST", body: form({ From: "whatsapp:+919876543210", Body: "Sita Devi vs Mohan Yadav Purnia" }) }),
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("<Response>");
    // The turn runs after the reply; on a real Postgres it can take a moment.
    const log = await vi.waitFor(async () => {
      const [first] = await turns.list({ limit: 1 });
      if (!first) throw new Error("not logged yet");
      return first;
    }, { timeout: 5_000, interval: 50 });
    expect(log.channel).toBe("whatsapp");
    expect(log.replyKind).toBe("confirm");
  });
});
