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
  deleteMember,
  getMember,
  normaliseMember,
  updateMember,
} from "@/lib/team";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, { params }: RouteContext) {
  try {
    const id = parseId((await params).id);
    if (id === null) return badRequest("Invalid member id");

    const member = await getMember(await getDb(), id);
    if (!member) return notFound("Member");
    return NextResponse.json({ ok: true, member });
  } catch (err) {
    return apiError(err);
  }
}

export async function PUT(req: Request, { params }: RouteContext) {
  try {
    const id = parseId((await params).id);
    if (id === null) return badRequest("Invalid member id");

    const input = normaliseMember(await parseBody(req));
    if (!input) return badRequest("Name is required");

    const member = await updateMember(await getDb(), id, input);
    if (!member) return notFound("Member");
    return NextResponse.json({ ok: true, member });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(req: Request, { params }: RouteContext) {
  try {
    const id = parseId((await params).id);
    if (id === null) return badRequest("Invalid member id");

    // Their assignment history cascades away with them — the UI steers people
    // toward marking someone inactive instead.
    const deleted = await deleteMember(await getDb(), id);
    if (!deleted) return notFound("Member");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
