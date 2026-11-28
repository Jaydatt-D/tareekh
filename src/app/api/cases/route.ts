import { NextResponse } from "next/server";
import { db } from "@/server/data/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ cases: db.listCases(), reminders: db.listReminders() });
}
