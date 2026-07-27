import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  apiError,
  badRequest,
  notFound,
  parseBody,
  parseId,
} from "@/lib/apiError";
import { deleteSong, getSong, normaliseSong, updateSong } from "@/lib/repo";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, { params }: RouteContext) {
  try {
    const id = parseId((await params).id);
    if (id === null) return badRequest("Invalid song id");

    const song = await getSong(await getDb(), id);
    if (!song) return notFound("Song");
    return NextResponse.json({ ok: true, song });
  } catch (err) {
    return apiError(err);
  }
}

export async function PUT(req: Request, { params }: RouteContext) {
  try {
    const id = parseId((await params).id);
    if (id === null) return badRequest("Invalid song id");

    const input = normaliseSong(await parseBody(req));
    if (!input) return badRequest("Title and original key are required");

    const song = await updateSong(await getDb(), id, input);
    if (!song) return notFound("Song");
    return NextResponse.json({ ok: true, song });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(req: Request, { params }: RouteContext) {
  try {
    const id = parseId((await params).id);
    if (id === null) return badRequest("Invalid song id");

    // The lineup_entries foreign key cascades, so no manual cleanup here.
    const deleted = await deleteSong(await getDb(), id);
    if (!deleted) return notFound("Song");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
