import { requireConsole, route } from "@/platform/http";
import { caseRows, filterRows, type CaseView } from "@/services/console-cases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = v === undefined || v === null ? "" : String(v);
  // Quote everything; a leading = + - @ could run as a formula in a spreadsheet.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** The Cases table as CSV, with the same filters as the page. Contacts are never included. */
export const GET = route("console.cases.csv", async (req) => {
  requireConsole(req);
  const u = new URL(req.url);
  const rows = filterRows(await caseRows(), {
    view: (u.searchParams.get("view") as CaseView) ?? "all",
    q: u.searchParams.get("q") ?? undefined,
    stage: u.searchParams.get("stage") ?? undefined,
    lang: u.searchParams.get("lang") ?? undefined,
  });
  const head = ["CNR", "Case", "Court", "Stage", "Next hearing", "Tracked", "Reminder channel", "People with reminders", "Languages", "Source"];
  const body = rows.map((x) => [x.cnr, x.title, x.court, x.stage, x.next ?? "", x.tracked ? "yes" : "no", x.channel ?? "", x.people, x.langs.join(" "), x.source].map(cell).join(","));
  return new Response([head.map(cell).join(","), ...body].join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="tareekh-cases-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
});
