import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { apiError } from "@/lib/apiError";
import { getDashboard } from "@/lib/repo";

export async function GET() {
  try {
    const dashboard = await getDashboard(await getDb());
    return NextResponse.json({ ok: true, dashboard });
  } catch (err) {
    return apiError(err);
  }
}
