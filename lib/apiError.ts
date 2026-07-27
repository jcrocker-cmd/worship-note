import { NextResponse } from "next/server";
import { errorMessage } from "@/lib/errors";

/** Unexpected failure — the client can't fix it, so 500. */
export function apiError(err: unknown) {
  console.error(err);
  return NextResponse.json(
    { ok: false, error: errorMessage(err) },
    { status: 500 },
  );
}

export function badRequest(message: string) {
  return NextResponse.json({ ok: false, error: message }, { status: 400 });
}

export function notFound(what: string) {
  return NextResponse.json(
    { ok: false, error: `${what} not found` },
    { status: 404 },
  );
}

/** Route ids are integers now; anything else is a client mistake, not a 500. */
export function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * An unparseable body is the client's fault, so it must not surface as a 500.
 * Returns undefined on malformed JSON — callers treat that as a 400.
 */
export async function parseBody(req: Request): Promise<unknown | undefined> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}
