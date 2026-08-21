import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { apiError, badRequest, parseBody } from "@/lib/apiError";
import { createMember, listMembers, normaliseMember } from "@/lib/team";

export async function GET() {
  try {
    const members = await listMembers(await getDb());
    return NextResponse.json({ ok: true, members });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const input = normaliseMember(await parseBody(req));
    if (!input) return badRequest("Name is required");

    const member = await createMember(await getDb(), input);
    return NextResponse.json({ ok: true, member }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
