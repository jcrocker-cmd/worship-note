import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { apiError, badRequest, parseBody } from "@/lib/apiError";
import { createSong, listSongs, normaliseSong } from "@/lib/repo";

export async function GET() {
  try {
    const songs = await listSongs(await getDb());
    return NextResponse.json({ ok: true, songs });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const input = normaliseSong(await parseBody(req));
    if (!input) return badRequest("Title and original key are required");

    const song = await createSong(await getDb(), input);
    return NextResponse.json({ ok: true, song }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
