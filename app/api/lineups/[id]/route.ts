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
  deleteLineup,
  getLineup,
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

    const lineup = await getLineup(await getDb(), id);
    if (!lineup) return notFound("Lineup");
    return NextResponse.json({ ok: true, lineup });
  } catch (err) {
    return apiError(err);
  }
}

export async function PUT(req: Request, { params }: RouteContext) {
  try {
    const id = parseId((await params).id);
    if (id === null) return badRequest("Invalid lineup id");

    const input = normaliseLineup(await parseBody(req));
    if (!input) return badRequest("Name is required");

    const lineup = await updateLineup(await getDb(), id, input);
    if (!lineup) return notFound("Lineup");
    return NextResponse.json({ ok: true, lineup });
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
