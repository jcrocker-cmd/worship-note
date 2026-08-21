import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { apiError } from "@/lib/apiError";
import { getRotation } from "@/lib/team";

export async function GET() {
  try {
    const rotation = await getRotation(await getDb());
    return NextResponse.json({ ok: true, rotation });
  } catch (err) {
    return apiError(err);
  }
}
