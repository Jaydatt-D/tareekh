// POST /api/v1/command: rules first, then the model, whose pick must be one
// of the page's own actions and targets; a change always comes back as a
// read-back waiting for a yes.

import { beforeEach, describe, expect, it, vi } from "vitest";

const { pickAction } = vi.hoisted(() => ({ pickAction: vi.fn() }));
vi.mock("@/adapters", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/adapters")>();
  return { ...real, llm: { ...real.llm, available: () => true, pickAction } };
});

import { POST } from "@/app/api/v1/command/route";
import type { CommandReply, PageAction } from "@/core/voice-commands/types";

const clients = [
  { id: "3", name: "Meena Devi" },
  { id: "1", name: "Ram Prasad" },
];
const ACTIONS: PageAction[] = [
  { id: "read_next", kind: "read", changes: false, label: "Next date", answer: "Your next date is 13 December." },
  { id: "message_client", kind: "send", changes: true, label: "Send a note", targets: clients, needs: ["target", "text"] },
  { id: "lawyer_cases", kind: "go", changes: false, label: "Clients' cases" },
];

let n = 0;
async function command(fields: Record<string, string>): Promise<{ status: number; body: CommandReply }> {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  // A fresh address each time: the rate limit is per address.
  const req = new Request("http://x/api/v1/command", { method: "POST", body: f, headers: { "x-forwarded-for": `10.0.0.${++n}` } });
  const res = await POST(req, {});
  return { status: res.status, body: (await res.json()) as CommandReply };
}
const withPage = (text: string, more: Record<string, string> = {}) => command({ text, lang: "en", page: "/lawyer", actions: JSON.stringify(ACTIONS), ...more });

beforeEach(() => pickAction.mockReset());

describe("the command route", () => {
  it("refuses a page with no actions", async () => {
    expect((await command({ text: "hello", lang: "en" })).status).toBe(400);
  });

  it("nothing heard: says so, and runs nothing", async () => {
    const { body } = await withPage("   ");
    expect(body).toMatchObject({ heard: "", via: "none" });
    expect(body.do).toBeUndefined();
  });

  it("a read runs at once and says the page's answer", async () => {
    const { body } = await withPage("when is my next date");
    expect(body).toMatchObject({ do: { id: "read_next" }, say: "Your next date is 13 December.", via: "rules" });
    expect(pickAction).not.toHaveBeenCalled();
  });

  it("a change is read back and waits for a yes", async () => {
    const { body } = await withPage("Message Meena: bring the sale deed");
    expect(body).toMatchObject({ confirm: true, do: { id: "message_client", target: "3", text: "bring the sale deed" } });
    expect(body.say).toContain("Meena Devi");
    const yes = await withPage("yes", { pending: JSON.stringify(body.do) });
    expect(yes.body).toMatchObject({ confirmed: true, do: body.do });
  });

  it("what the rules miss goes to the model, still read back before a change", async () => {
    pickAction.mockResolvedValue({ action: "message_client", target: "1", date: null, stage: null, text: "please come at ten", provider: "test" });
    const { body } = await withPage("Ram Prasad ji ko kehna das baje aa jaana");
    expect(pickAction).toHaveBeenCalledOnce();
    expect(pickAction.mock.calls[0][0].actions.map((a: { id: string }) => a.id)).toEqual(["read_next", "message_client", "lawyer_cases"]);
    expect(body).toMatchObject({ via: "model", confirm: true, do: { id: "message_client", target: "1", text: "please come at ten" } });
  });

  it("the model can't pick an action the page doesn't have", async () => {
    pickAction.mockResolvedValue({ action: "delete_everything", target: null, date: null, stage: null, text: null });
    const { body } = await withPage("sab kuch mita do");
    expect(body.do).toBeUndefined();
    expect(body.via).toBe("none");
  });

  it("nor a target that isn't on screen", async () => {
    pickAction.mockResolvedValue({ action: "message_client", target: "99", date: null, stage: null, text: "hello" });
    const { body } = await withPage("kisi ko hello bhejo");
    expect(body.do).toBeUndefined();
    expect(body.chips?.map((c) => c.label)).toEqual(["Meena Devi", "Ram Prasad"]);
  });
});
