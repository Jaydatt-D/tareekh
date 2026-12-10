import { turns } from "@/platform/repositories/turns";
import { LANGS } from "@/core/i18n/languages";
import { isLang } from "@/core/i18n/languages";
import { Empty, fmtTime, PageTitle, Panel, Pill, td, th } from "@/components/console/ui";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const STEP_ORDER = ["stt", "understand", "lookup", "compose", "tts"] as const;

export default async function ConsoleConversations() {
  if (!(await consoleAllowed())) return null;
  const log = await turns.list({ limit: 150 });
  return (
    <>
      <PageTitle
        title="Conversations"
        description="Every turn: what was said, how it was understood, what Tareekh answered, which provider handled each step and how long it took. Session ids are hashed."
      />
      <Panel>
        {log.length === 0 ? (
          <Empty>No conversations yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[64rem] text-sm">
              <thead>
                <tr className="border-b">
                  <th className={th}>Time</th>
                  <th className={th}>Heard</th>
                  <th className={th}>Understood</th>
                  <th className={th}>Replied</th>
                  <th className={th}>Steps</th>
                </tr>
              </thead>
              <tbody>
                {log.map((t) => (
                  <tr key={t.id} className="border-b align-top last:border-0">
                    <td className={`${td} tnum text-xs whitespace-nowrap text-muted-foreground`}>
                      {fmtTime(t.createdAt)}
                      <div>{t.channel}</div>
                      <div>#{t.sessionId}</div>
                    </td>
                    <td className={`${td} max-w-56`} lang={t.lang}>
                      {t.transcript ?? <span className="text-muted-foreground">—</span>}
                      <div className="text-xs text-muted-foreground">
                        {t.inputKind}
                        {isLang(t.lang) ? ` · ${LANGS[t.lang].english}` : ""}
                      </div>
                    </td>
                    <td className={td}>
                      <span className="font-medium">{t.intent ?? "—"}</span>
                      <div className="text-xs text-muted-foreground">by {t.understoodBy ?? "—"}</div>
                    </td>
                    <td className={`${td} max-w-md`} lang={t.lang}>
                      <Pill value={t.replyKind === "answer" ? "resolved" : "cancelled"} label={t.replyKind} />
                      <p className="mt-1">{t.replyText}</p>
                      {t.cnr && <div className="tnum text-xs text-muted-foreground">{t.cnr}</div>}
                    </td>
                    <td className={`${td} text-xs`}>
                      <dl className="tnum grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5">
                        {STEP_ORDER.filter((s) => t.timings[s] !== undefined || t.providers[s === "lookup" ? "cases" : (s as "stt")]).map((s) => (
                          <div key={s} className="contents">
                            <dt className="text-muted-foreground">{s}</dt>
                            <dd>
                              {t.timings[s] !== undefined ? `${t.timings[s]} ms` : ""} <span className="text-muted-foreground">{t.providers[s === "lookup" ? "cases" : (s as "stt")] ?? ""}</span>
                            </dd>
                          </div>
                        ))}
                        <dt className="font-semibold">total</dt>
                        <dd className="font-semibold">{t.timings.total ?? "—"} ms</dd>
                      </dl>
                      {t.groundedBy && <div className="mt-1 text-muted-foreground">grounded: {t.groundedBy}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
