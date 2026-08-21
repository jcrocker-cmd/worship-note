import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  apiError,
  badRequest,
  notFound,
  parseBody,
  parseId,
} from "@/lib/apiError";
import {
  getAssignments,
  getLeaderName,
  normaliseAssignments,
  replaceAssignments,
} from "@/lib/team";
import {
  deleteLineup,
  getLineup,
  getRecentlySung,
  normaliseLineup,
  updateLineup,
} from "@/lib/repo";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, { params }: RouteContext) {
  try {
    const id = parseId((await params).id);
    if (id === null) return badRequest("Invalid lineup id");

    const db = await getDb();
    const lineup = await getLineup(db, id);
    if (!lineup) return notFound("Lineup");

    // Sent alongside the lineup so the builder can warn the moment a song is
    // picked, without a second round trip per song.
    const recentlySung = await getRecentlySung(db, id);
    const assignments = await getAssignments(db, id);

    // The song leader is just an assignment now. Older lineups still carry a
    // typed name, so fall back to that until someone picks a member.
    const leaderName = await getLeaderName(db, id);
    if (leaderName) lineup.leader = leaderName;

    return NextResponse.json({
      ok: true,
      lineup,
      recentlySung,
      assignments,
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function PUT(req: Request, { params }: RouteContext) {
  try {
    const id = parseId((await params).id);
    if (id === null) return badRequest("Invalid lineup id");

    const body = await parseBody(req);
    const input = normaliseLineup(body);
    if (!input) return badRequest("Name is required");

    const db = await getDb();
    const lineup = await updateLineup(db, id, input);
    if (!lineup) return notFound("Lineup");

    await replaceAssignments(db, id, normaliseAssignments(body));

    const leaderName = await getLeaderName(db, id);
    if (leaderName) lineup.leader = leaderName;

    return NextResponse.json({
      ok: true,
      lineup,
      assignments: await getAssignments(db, id),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(req: Request, { params }: RouteContext) {
  try {
    const id = parseId((await params).id);
    if (id === null) return badRequest("Invalid lineup id");

    const deleted = await deleteLineup(await getDb(), id);
    if (!deleted) return notFound("Lineup");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
