import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { apiError } from "@/lib/apiError";
import { getSongRest } from "@/lib/repo";

// Its own route rather than a flag on /api/songs: the songs list is fetched on
// every page that picks a song, and none of them need the join.
export async function GET() {
  try {
    const rest = await getSongRest(await getDb());
    return NextResponse.json({ ok: true, rest });
  } catch (err) {
    return apiError(err);
  }
}
