// Chats kept on this device: newest first, at most 20, each with its case,
// and nothing that goes stale (voice clip links) or would break on reload.

import { beforeEach, describe, expect, it } from "vitest";
import { chatForCase, listChats, removeChat, saveChat, titleFor } from "@/components/app/chats";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as Storage;
});

const msg = (id: number, who: "you" | "tareekh", text: string, extra: object = {}) => ({ id, who, text, lang: "en" as const, ...extra });

describe("chat store", () => {
  it("keeps chats newest first, and finds a case's chat", () => {
    saveChat({ id: "a", title: "First", lang: "en", updatedAt: "2026-12-10T10:00:00Z", messages: [msg(1, "you", "hi")] });
    saveChat({ id: "b", title: "Ram Prasad – Shyam Lal", cnr: "BRPT010012342023", lang: "en", updatedAt: "2026-12-11T10:00:00Z", messages: [msg(1, "you", "x")] });
    expect(listChats().map((c) => c.id)).toEqual(["b", "a"]);
    expect(chatForCase("BRPT010012342023")?.id).toBe("b");
    removeChat("b");
    expect(listChats().map((c) => c.id)).toEqual(["a"]);
  });

  it("keeps 20 chats and the last 40 messages of each", () => {
    for (let i = 0; i < 25; i++) saveChat({ id: `c${i}`, title: `${i}`, lang: "en", updatedAt: new Date(2026, 11, 1, i).toISOString(), messages: Array.from({ length: 50 }, (_, j) => msg(j, "you", `${j}`)) });
    const all = listChats();
    expect(all).toHaveLength(20);
    expect(all[0].id).toBe("c24");
    expect(all[0].messages).toHaveLength(40);
  });

  it("drops voice links and one-off flags, which would not work after a reload", () => {
    saveChat({ id: "v", title: "t", lang: "en", updatedAt: "2026-12-11T10:00:00Z", messages: [msg(1, "tareekh", "x", { speech: { engine: "server", url: "/api/v1/audio/abc" }, focus: true, turn: { kind: "answer", text: "x", lang: "en", speech: { engine: "server", url: "/a" } } })] });
    const m = listChats()[0].messages[0];
    expect(m.speech).toBeUndefined();
    expect(m.focus).toBeUndefined();
    expect(m.turn?.speech).toEqual({ engine: "on_request" });
  });

  it("keeps only the newest case card, and the greeting's browser voice", () => {
    const card = (cnr: string) => ({ turn: { kind: "answer", text: "x", lang: "en", speech: { engine: "browser" }, card: { cnr, title: cnr } } });
    saveChat({ id: "k", title: "t", lang: "en", updatedAt: "2026-12-11T10:00:00Z", messages: [msg(1, "tareekh", "hello", { speech: { engine: "browser" } }), msg(2, "tareekh", "a", card("A")), msg(3, "tareekh", "b", card("B")), msg(4, "tareekh", "c", { turn: { kind: "help", text: "c", lang: "en", speech: { engine: "browser" } } })] });
    const [hello, a, b] = listChats()[0].messages;
    expect(hello.speech).toEqual({ engine: "browser" });
    expect(a.turn?.card).toBeUndefined();
    expect(b.turn?.card?.cnr).toBe("B");
  });

  it("survives a damaged store", () => {
    store.set("tareekh.chats", "{not json");
    expect(listChats()).toEqual([]);
  });

  it("names a chat after its case, else its first question", () => {
    expect(titleFor([msg(1, "tareekh", "hello"), msg(2, "you", "when is my next date in the land case?")])).toBe("when is my next date in the land case?");
    expect(titleFor([msg(1, "you", "x"), msg(2, "tareekh", "y", { turn: { card: { title: "Ram Prasad – Shyam Lal" } } })])).toBe("Ram Prasad – Shyam Lal");
  });
});
