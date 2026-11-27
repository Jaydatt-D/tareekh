import Link from "next/link";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/languages";
import SendNow from "./SendNow";

export const dynamic = "force-dynamic";

function istDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}

function daysUntil(date: string) {
  const ms = new Date(`${date}T00:00:00+05:30`).getTime() - Date.now();
  return Math.ceil(ms / 86_400_000);
}

export default function Dashboard() {
  const cases = db.listCases();
  const reminders = db.listReminders();

  return (
    <main className="app dash">
      <header className="top">
        <Link href="/" className="brand">
          <span className="logo" aria-hidden>
            ⚖
          </span>
          <span>Tareekh</span>
        </Link>
        <Link href="/" className="nav-link">
          ← 🎙
        </Link>
      </header>

      <h1>Tracked cases</h1>
      {cases.length === 0 && <p className="muted">No cases yet. Ask about a case on the home screen and it will appear here.</p>}
      <div className="cards">
        {cases.map((c) => {
          const days = c.nextDate ? daysUntil(c.nextDate) : undefined;
          return (
            <article key={c.cnr} className="card">
              <div className="card-head">
                <div>
                  <div className="case-title">{c.title}</div>
                  <div className="muted small">{c.court}</div>
                </div>
                {c.source === "sample" && <span className="badge">Sample data</span>}
              </div>
              <div className="card-date">
                <span className="date">{c.nextDate ? formatDate(c.nextDate, c.lang) : "—"}</span>
                {days !== undefined && <span className="muted small">{days >= 0 ? `in ${days} day${days === 1 ? "" : "s"}` : "past"}</span>}
              </div>
              {c.lastSummary && (
                <p className="small" lang={c.lang}>
                  {c.lastSummary}
                </p>
              )}
              <div className="muted small">
                CNR {c.cnr} · {c.channel}
                {c.phone ? ` · ${c.phone.replace(/(\+91)(\d{2})\d{5}(\d{3})/, "$1 $2•••••$3")}` : ""}
              </div>
            </article>
          );
        })}
      </div>

      <h1>Reminders</h1>
      {reminders.length === 0 && <p className="muted">No reminders yet. Tap “Remind me” after an answer, or ask on WhatsApp.</p>}
      {reminders.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Case</th>
                <th>Hearing</th>
                <th>Send at (IST)</th>
                <th>Channel</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {reminders.map((r) => (
                <tr key={r.id}>
                  <td>{r.cnr}</td>
                  <td>{formatDate(r.hearingDate, "en")}</td>
                  <td>{istDateTime(r.sendAt)}</td>
                  <td>{r.channel === "call" ? "📞 Call" : "💬 WhatsApp"}</td>
                  <td>
                    <span className={`status-${r.status}`}>{r.status === "scheduled" ? "Scheduled" : r.status === "sent" ? "Sent" : "Failed"}</span>
                    {r.error && <div className="muted small">{r.error}</div>}
                  </td>
                  <td>{r.status !== "sent" && <SendNow id={r.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
