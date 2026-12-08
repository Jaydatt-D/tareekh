// Slow speech providers must not keep a person waiting in silence.

import { beforeEach, describe, expect, it } from "vitest";
import { isOpen, recordFailure, registerProvider, resetRegistryStats, runHedged } from "@/platform/registry";

for (const id of ["a", "b"]) registerProvider({ id, label: id, capability: "stt", keys: [], configured: () => true });

const opts = { hedgeMs: 40, deadlineMs: 200 };

/** Answers after ms; stops when aborted. */
const after = <T>(ms: number, value: T, signal: AbortSignal, aborted?: () => void) =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => resolve(value), ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      aborted?.();
      reject(new Error("aborted"));
    });
  });

describe("hedged provider walk", () => {
  beforeEach(() => resetRegistryStats());

  it("a quick first provider answers alone", async () => {
    const asked: string[] = [];
    const r = await runHedged("stt", ["a", "b"], (id, s) => (asked.push(id), after(5, id, s)), opts);
    expect(r?.provider).toBe("a");
    expect(asked).toEqual(["a"]);
  });

  it("a silent provider is overtaken by the next one, and its request is aborted", async () => {
    let aborted = false;
    const r = await runHedged("stt", ["a", "b"], (id, s) => after(id === "a" ? 5_000 : 5, id, s, () => (aborted = id === "a" || aborted)), opts);
    expect(r?.provider).toBe("b");
    expect(r!.ms).toBeLessThan(opts.deadlineMs);
    expect(aborted).toBe(true);
  });

  it("the slower provider can still win after the next one has started", async () => {
    const r = await runHedged("stt", ["a", "b"], (id, s) => after(id === "a" ? 70 : 5_000, id, s), opts);
    expect(r?.provider).toBe("a");
  });

  it("with one provider, a stuck request is sent again", async () => {
    let n = 0;
    const r = await runHedged("stt", ["a"], (_id, s) => after(++n === 1 ? 5_000 : 5, n, s), opts);
    expect(r?.value).toBe(2);
    expect(isOpen("stt", "a")).toBe(false);
  });

  it("a failure or an empty answer moves on at once", async () => {
    const started = Date.now();
    const failed = await runHedged("stt", ["a", "b"], async (id) => { if (id === "a") throw new Error("503"); return id; }, { hedgeMs: 5_000, deadlineMs: 9_000 });
    const empty = await runHedged<string>("stt", ["a", "b"], async (id) => (id === "a" ? null : id), { hedgeMs: 5_000, deadlineMs: 9_000 });
    expect([failed?.provider, empty?.provider]).toEqual(["b", "b"]);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it("gives up at the deadline, and does not ask a failed provider twice", async () => {
    const started = Date.now();
    expect(await runHedged("stt", ["a", "b"], (id, s) => after(5_000, id, s), opts)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1_000);
    let n = 0;
    expect(await runHedged("stt", ["a"], async () => { n += 1; throw new Error("401"); }, opts)).toBeNull();
    expect(n).toBe(1);
  });

  it("a provider that is overtaken three times is skipped", async () => {
    for (let i = 0; i < 3; i++) await runHedged("stt", ["a", "b"], (id, s) => after(id === "a" ? 5_000 : 5, id, s), opts);
    expect(isOpen("stt", "a")).toBe(true);
    const asked: string[] = [];
    await runHedged("stt", ["a", "b"], async (id) => (asked.push(id), id), opts);
    expect(asked).toEqual(["b"]);
  });

  it("when every provider is being skipped, the first is tried anyway", async () => {
    for (const id of ["a", "b"]) for (let i = 0; i < 3; i++) recordFailure("stt", id, new Error("down"));
    expect((await runHedged("stt", ["a", "b"], async (id) => id, opts))?.provider).toBe("a");
  });
});
