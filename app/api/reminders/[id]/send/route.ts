// "Send now" on the dashboard, so a demo does not have to wait two days.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendReminder } from "@/lib/reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const r = db.getReminder(id);
  if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const updated = await sendReminder(r);
  return NextResponse.json({ reminder: updated });
}
