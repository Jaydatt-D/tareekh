import Link from "next/link";
import { ArrowUpRight, Globe, MessageCircle, Phone, Send } from "lucide-react";
import { turns, type TurnLog } from "@/platform/repositories/turns";
import { cases } from "@/platform/repositories/cases";
import { LANGS, isLang } from "@/core/i18n/languages";
import { todayIst } from "@/core/speech/format";
import { SearchBox } from "@/components/console/filters";
import { btn, Seg, Tag } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { Empty, fmtClock, istDay } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

/** The five timed steps, in the order a turn runs them, with the colour each gets in the bar. */
const STEPS = [
  { key: "stt", label: "Listen", cls: "bg-forest", provider: "stt" },
  { key: "understand", label: "Understand", cls: "bg-marigold", provider: "understand" },
  { key: "lookup", label: "Look up", cls: "bg-ink2", provider: "cases" },
  { key: "compose", label: "Compose", cls: "bg-verm", provider: "compose" },
  { key: "tts", label: "Speak", cls: "bg-forest/45", provider: "tts" },
] as const;

const CHANNELS = [
  { key: "", label: "All" },
  { key: "web", label: "Web" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "voice", label: "Phone" },
  { key: "telegram", label: "Telegram" },
] as const;
const CHANNEL_NAME: Record<string, string> = { web: "Web", whatsapp: "WhatsApp", voice: "Phone call", telegram: "Telegram" };
const CHANNEL_ICON: Record<string, typeof Send> = { web: Globe, whatsapp: MessageCircle, voice: Phone, telegram: Send };

const REDIRECTED = new Set(["advice", "legal_help"]);
const VOLUNTEER = new Set(["assist", "volunteer", "find_case_help"]);

const ms = (n?: number) => (n === undefined ? "—" : n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(1)} s`);
const langName = (l: string) => (isLang(l) ? LANGS[l].english : l);
const langNative = (l: string) => (isLang(l) ? LANGS[l].native : l);

type Session = { id: string; turns: TurnLog[]; channel: string; lang: string; cnr?: string; start: string; end: string };

/** Turns grouped into conversations by their hashed session id, newest conversation first; turns oldest first. */
function group(log: TurnLog[]): Session[] {
  const map = new Map<string, TurnLog[]>();
  for (const t of log) {
    const list = map.get(t.sessionId);
    if (list) list.push(t);
    else map.set(t.sessionId, [t]);
  }
  const out: Session[] = [];
  for (const [id, list] of map) {
    const asc = [...list].sort((a, b) => a.id - b.id);
    out.push({
      id,
      turns: asc,
      channel: asc[0].channel,
      lang: asc[asc.length - 1].lang,
      cnr: asc.findLast((t) => t.cnr)?.cnr,
      start: asc[0].createdAt,
      end: asc[asc.length - 1].createdAt,
    });
  }
  return out.sort((a, b) => b.end.localeCompare(a.end));
}

function median(values: number[]): number | undefined {
  if (!values.length) return undefined;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/** m:ss from the first turn of the conversation. */
function stamp(start: string, at: string): string {
  const sec = Math.max(0, Math.round((Date.parse(at) - Date.parse(start)) / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

function href(params: { ch?: string; q?: string; s?: string }): string {
  const sp = new URLSearchParams();
  if (params.ch) sp.set("ch", params.ch);
  if (params.q) sp.set("q", params.q);
  if (params.s) sp.set("s", params.s);
  const qs = sp.toString();
  return `/console/conversations${qs ? `?${qs}` : ""}`;
}

export default async function ConsoleConversations({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await consoleAllowed())) return null;
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const ch = one("ch");
  const q = one("q").trim().toLowerCase();

  const log = await turns.list({ limit: 400 });
  const today = todayIst();
  const all = group(log);
  const titles = new Map<string, string>();
  for (const s of all) {
    if (s.cnr && !titles.has(s.cnr)) {
      const c = await cases.get(s.cnr).catch(() => undefined);
      if (c) titles.set(s.cnr, `${c.record.petitioners[0]?.name ?? "Unknown"} v. ${c.record.respondents[0]?.name ?? "Unknown"}`);
    }
  }
  const titleOf = (s: Session) => (s.cnr ? titles.get(s.cnr) ?? s.cnr : s.turns.find((t) => t.transcript)?.transcript?.slice(0, 60) ?? "A conversation with no words");

  const shown = all.filter((s) => (!ch || s.channel === ch) && (!q || [titleOf(s), s.cnr ?? "", ...s.turns.map((t) => `${t.transcript ?? ""} ${t.replyText}`)].join(" ").toLowerCase().includes(q)));
  const todays = all.filter((s) => istDay(s.end) === today);
  const todayTurns = todays.flatMap((s) => s.turns);
  const grounded = todayTurns.filter((t) => t.groundedBy).length;
  const med = median(todayTurns.map((t) => t.timings.total).filter((n): n is number => typeof n === "number"));

  const selected = shown.find((s) => s.id === one("s")) ?? shown[0];
  const sumBy = (key: (typeof STEPS)[number]["key"]) => selected?.turns.reduce((n, t) => n + (t.timings[key] ?? 0), 0) ?? 0;
  const parts = STEPS.map((s) => ({ ...s, ms: sumBy(s.key) })).filter((p) => p.ms > 0);
  const totalMs = parts.reduce((n, p) => n + p.ms, 0);
  const redirected = selected?.turns.some((t) => REDIRECTED.has(t.replyKind));
  const askedAdvice = redirected;
  const readBack = selected?.turns.some((t) => t.inputKind === "audio" && t.cnr);
  const allGrounded = selected ? selected.turns.filter((t) => t.cnr).every((t) => t.groundedBy) && selected.turns.some((t) => t.groundedBy) : false;

  return (
    <>
      <h1 className="sr-only">Conversations</h1>
      <TopActions>
        <Seg label="Channel" items={CHANNELS.map((c) => ({ href: href({ ch: c.key, q: one("q") }), label: c.label, active: ch === c.key }))} />
      </TopActions>

      {log.length === 0 ? (
        <div className="rounded-2xl border border-rule bg-sheet">
          <Empty>No conversations yet. Ask Tareekh something in the voice app and it shows up here, step by step.</Empty>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
          {/* The list */}
          <section aria-labelledby="conv-list" className="enter min-w-0 rounded-2xl border border-rule bg-sheet">
            <div className="border-b border-rule p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="conv-list" className="display text-[1.75rem] leading-none">
                  Conversations
                </h2>
                <span className="label tnum text-ink2">{todays.length} today</span>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2">
                {[
                  { k: "Total", v: String(todays.length) },
                  { k: "Grounded", v: todayTurns.length ? `${Math.round((grounded / todayTurns.length) * 100)}%` : "—" },
                  { k: "Median", v: ms(med) },
                ].map((m) => (
                  <div key={m.k} className="rounded-lg bg-ledger/60 px-2.5 py-2">
                    <dt className="label text-ink2">{m.k}</dt>
                    <dd className="tnum display mt-0.5 text-[1.375rem] leading-none">{m.v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4">
                <SearchBox name="q" placeholder="Search what people said" label="Search conversations" />
              </div>
            </div>
            {shown.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink2">No conversation matches.</p>
            ) : (
              <ul className="max-h-[70vh] overflow-y-auto">
                {shown.slice(0, 80).map((s) => {
                  const Icon = CHANNEL_ICON[s.channel] ?? Globe;
                  const first = s.turns.find((t) => t.transcript);
                  const active = s.id === selected?.id;
                  return (
                    <li key={s.id} className="border-b border-rule last:border-0">
                      <Link
                        href={href({ ch, q: one("q"), s: s.id })}
                        scroll={false}
                        aria-current={active ? "true" : undefined}
                        className={cn("block border-l-[3px] px-4 py-3 transition-colors duration-220", active ? "border-l-forest bg-forest-soft/60" : "border-l-transparent hover:bg-ledger/40")}
                      >
                        <span className="flex items-center gap-2 text-[0.8125rem] text-ink2">
                          <Icon className="size-3.5" aria-hidden />
                          <span>{CHANNEL_NAME[s.channel] ?? s.channel}</span>
                          <span aria-hidden>·</span>
                          <span lang={s.lang}>{langNative(s.lang)}</span>
                          <span className="tnum ml-auto">{fmtClock(s.end)}</span>
                        </span>
                        {first?.transcript && (
                          <span className="mt-1 line-clamp-2 block text-[0.9375rem] text-ink" lang={first.lang}>
                            “{first.transcript}”
                          </span>
                        )}
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {s.cnr && <span className="tnum truncate text-[0.8125rem] text-ink2">{titleOf(s)}</span>}
                          {s.turns.some((t) => REDIRECTED.has(t.replyKind)) && <Tag tone="marigold">Redirected</Tag>}
                          {s.turns.some((t) => VOLUNTEER.has(t.replyKind)) && <Tag tone="verm">Volunteer</Tag>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* The selected conversation */}
          {selected && (
            <article aria-labelledby="conv-title" className="enter min-w-0 space-y-5" key={selected.id}>
              <div className="rounded-2xl border border-rule bg-sheet p-5">
                <p className="label tnum text-ink2">
                  {CHANNEL_NAME[selected.channel] ?? selected.channel} · {langName(selected.lang)} · {selected.turns.length} {selected.turns.length === 1 ? "turn" : "turns"} · {fmtClock(selected.start)} · #{selected.id}
                </p>
                <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                  <h2 id="conv-title" className="display min-w-0 text-[2rem] leading-tight">
                    {titleOf(selected)}
                  </h2>
                  {selected.cnr && (
                    <Link href={`/case/${selected.cnr}`} className={btn.outline}>
                      Open case <ArrowUpRight aria-hidden />
                    </Link>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {allGrounded && <Tag tone="soft" dot>Grounded</Tag>}
                  {readBack && <Tag tone="ledger">Read back, yes</Tag>}
                  <Tag tone={askedAdvice ? "marigold" : "outline"}>{askedAdvice ? "Advice asked, redirected" : "No advice asked"}</Tag>
                </div>

                {totalMs > 0 && (
                  <div className="mt-5">
                    <h3 className="text-[0.9375rem] font-semibold">
                      Where the <span className="tnum">{ms(totalMs)}</span> went
                    </h3>
                    <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-ledger" role="img" aria-label={parts.map((p) => `${p.label} ${ms(p.ms)}`).join(", ")}>
                      {parts.map((p, i) => (
                        <span key={p.key} className={cn("bar-grow-x h-full", p.cls)} style={{ width: `${(p.ms / totalMs) * 100}%`, animationDelay: `${i * 60}ms` }} />
                      ))}
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5" aria-hidden>
                      {parts.map((p) => (
                        <li key={p.key} className="flex items-center gap-1.5 text-[0.8125rem] text-ink2">
                          <span className={cn("size-2.5 rounded-[3px]", p.cls)} />
                          {p.label} <span className="tnum font-mono text-ink">{ms(p.ms)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <ol className="relative space-y-4 border-l border-rule pl-6" aria-label="Transcript">
                {selected.turns.map((t) => (
                  <li key={t.id} className="relative space-y-2.5">
                    <span className="absolute top-1 -left-[1.95rem] grid h-5 min-w-10 place-items-center rounded-md bg-paper px-1 font-mono text-[0.6875rem] text-ink2 tnum ring-1 ring-rule" aria-hidden>
                      {stamp(selected.start, t.createdAt)}
                    </span>
                    <div className="rounded-xl border border-rule bg-sheet p-4">
                      <p className="label text-ink2">They said · {t.inputKind === "audio" ? "voice" : t.inputKind}</p>
                      <p className="mt-1.5 text-[1.0625rem]" lang={t.lang}>
                        {t.transcript ?? <span className="text-ink2">({t.inputKind === "image" ? "a photo" : t.inputKind === "action" ? "a button" : "nothing heard"})</span>}
                      </p>
                      {t.intent && (
                        <p className="mt-1 text-[0.8125rem] text-ink2">
                          Understood as <span className="font-medium text-ink">{t.intent.replace(/_/g, " ")}</span>
                          {t.understoodBy ? ` by ${t.understoodBy}` : ""}
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl border border-forest/25 bg-forest-soft/50 p-4">
                      <p className="label flex items-center gap-2 text-forest">
                        Tareekh <span className="tnum text-ink2">· {ms(t.timings.total)}</span>
                      </p>
                      <p className="mt-1.5 text-[1.0625rem]" lang={t.lang}>
                        {t.replyText}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {t.cnr && <Tag tone="outline" className="tnum">{t.cnr}</Tag>}
                        {t.groundedBy && <Tag tone="soft" dot>Grounded · {t.groundedBy}</Tag>}
                        {t.providers.cases && <Tag tone="ledger">{t.providers.cases}</Tag>}
                        {REDIRECTED.has(t.replyKind) && <Tag tone="marigold">Redirected</Tag>}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </article>
          )}
        </div>
      )}
    </>
  );
}
