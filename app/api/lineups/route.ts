import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { apiError, badRequest, parseBody } from "@/lib/apiError";
import { createLineup, listLineups, normaliseLineup } from "@/lib/repo";

export async function GET() {
  try {
    const lineups = await listLineups(await getDb());
    return NextResponse.json({ ok: true, lineups });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const input = normaliseLineup(await parseBody(req));
    if (!input) return badRequest("Name is required");

    const lineup = await createLineup(await getDb(), input);
    return NextResponse.json({ ok: true, lineup }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
