import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  lineupAssignments,
  lineups,
  memberRoles,
  members,
} from "@/db/schema";
import type { Db } from "@/lib/db";
import {
  LEADER_ROLE,
  ROLES,
  roleCapacity,
  type Assignment,
  type Member,
  type Rotation,
  type RotationEntry,
} from "@/lib/types";

/**
 * Team members, their roles, and the fair-rotation view.
 *
 * Kept separate from lib/repo.ts because it is a distinct concern with its own
 * tables — songs and lineups know nothing about who plays them.
 */

type MemberInput = Omit<Member, "id">;

/** Trim and validate a member payload. Null when the name is missing. */
export function normaliseMember(body: unknown): MemberInput | null {
  const b = body as Partial<Member> | null;
  if (!b) return null;

  const name = String(b.name ?? "").trim();
  if (!name) return null;

  // Only known roles are stored — a typo would fork the rotation silently.
  const known = new Set<string>(ROLES);
  const roles = Array.isArray(b.roles)
    ? [...new Set(b.roles.map((r) => String(r).trim().toUpperCase()))].filter(
        (r) => known.has(r),
      )
    : [];

  return { name, roles, active: b.active !== false };
}

export async function listMembers(db: Db): Promise<Member[]> {
  const rows = await db.select().from(members).orderBy(asc(members.name));
  if (rows.length === 0) return [];

  const roleRows = await db
    .select()
    .from(memberRoles)
    .where(
      inArray(
        memberRoles.memberId,
        rows.map((r) => r.id),
      ),
    );

  const byMember = new Map<number, string[]>();
  for (const r of roleRows) {
    const list = byMember.get(r.memberId) ?? [];
    list.push(r.role);
    byMember.set(r.memberId, list);
  }

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    active: r.active,
    // Keep the canonical ROLES order rather than insertion order.
    roles: ROLES.filter((role) => (byMember.get(r.id) ?? []).includes(role)),
  }));
}

export async function getMember(db: Db, id: number): Promise<Member | null> {
  const [row] = await db
    .select()
    .from(members)
    .where(eq(members.id, id))
    .limit(1);
  if (!row) return null;

  const roleRows = await db
    .select()
    .from(memberRoles)
    .where(eq(memberRoles.memberId, id));

  return {
    id: row.id,
    name: row.name,
    active: row.active,
    roles: ROLES.filter((role) => roleRows.some((r) => r.role === role)),
  };
}

async function replaceRoles(db: Db, memberId: number, roles: string[]) {
  await db.delete(memberRoles).where(eq(memberRoles.memberId, memberId));
  if (roles.length > 0) {
    await db
      .insert(memberRoles)
      .values(roles.map((role) => ({ memberId, role })));
  }
}

export async function createMember(db: Db, input: MemberInput): Promise<Member> {
  const [row] = await db
    .insert(members)
    .values({ name: input.name, active: input.active })
    .returning();
  await replaceRoles(db, row.id, input.roles);
  return (await getMember(db, row.id))!;
}

export async function updateMember(
  db: Db,
  id: number,
  input: MemberInput,
): Promise<Member | null> {
  const [row] = await db
    .update(members)
    .set({ name: input.name, active: input.active, updatedAt: new Date() })
    .where(eq(members.id, id))
    .returning({ id: members.id });
  if (!row) return null;

  await replaceRoles(db, id, input.roles);
  return getMember(db, id);
}

/**
 * Deleting a member also removes their history, because the assignment rows
 * cascade. Marking them inactive is usually what you want instead.
 */
export async function deleteMember(db: Db, id: number): Promise<boolean> {
  const rows = await db
    .delete(members)
    .where(eq(members.id, id))
    .returning({ id: members.id });
  return rows.length > 0;
}

/* ─── assignments ────────────────────────────────────────────── */

export async function getAssignments(
  db: Db,
  lineupId: number,
): Promise<Assignment[]> {
  const rows = await db
    .select({
      memberId: lineupAssignments.memberId,
      memberName: members.name,
      role: lineupAssignments.role,
    })
    .from(lineupAssignments)
    .innerJoin(members, eq(members.id, lineupAssignments.memberId))
    .where(eq(lineupAssignments.lineupId, lineupId))
    .orderBy(asc(members.name));

  // Present in the canonical role order so the UI never has to sort.
  const order = (role: string) => {
    const i = (ROLES as readonly string[]).indexOf(role);
    return i === -1 ? ROLES.length : i;
  };
  return rows.sort((a, b) => order(a.role) - order(b.role));
}

/** Shape a client payload into storable assignment rows. */
export function normaliseAssignments(
  body: unknown,
): { memberId: number; role: string }[] {
  const raw = (body as { assignments?: unknown })?.assignments;
  if (!Array.isArray(raw)) return [];

  const known = new Set<string>(ROLES);
  const seen = new Set<string>();
  const filled = new Map<string, number>();
  const out: { memberId: number; role: string }[] = [];

  for (const a of raw) {
    const memberId = Number((a as { memberId?: unknown })?.memberId);
    const role = String((a as { role?: unknown })?.role ?? "")
      .trim()
      .toUpperCase();
    if (!Number.isInteger(memberId) || memberId <= 0) continue;
    if (!known.has(role)) continue;

    // The same person cannot hold the same role twice on one service.
    const dedupe = memberId + ":" + role;
    if (seen.has(dedupe)) continue;

    // A service has one drummer and one bass. The picker already swaps rather
    // than stacking, so overflow here means a stale tab or a hand-made request;
    // keep the first people named and drop the rest.
    const taken = filled.get(role) ?? 0;
    if (taken >= roleCapacity(role)) continue;

    seen.add(dedupe);
    filled.set(role, taken + 1);
    out.push({ memberId, role });
  }
  return out;
}

/**
 * The set is always sent whole, so replacing is simpler and safer than diffing —
 * the same approach the song entries use.
 */
export async function replaceAssignments(
  db: Db,
  lineupId: number,
  rows: { memberId: number; role: string }[],
) {
  await db
    .delete(lineupAssignments)
    .where(eq(lineupAssignments.lineupId, lineupId));
  if (rows.length === 0) return;

  // Drop any pointing at a member that no longer exists rather than failing
  // the whole save.
  const ids = [...new Set(rows.map((r) => r.memberId))];
  const existing = await db
    .select({ id: members.id })
    .from(members)
    .where(inArray(members.id, ids));
  const valid = new Set(existing.map((m) => m.id));

  const insertable = rows
    .filter((r) => valid.has(r.memberId))
    .map((r) => ({ lineupId, memberId: r.memberId, role: r.role }));

  if (insertable.length > 0) {
    await db.insert(lineupAssignments).values(insertable);
  }
}

/** The name recorded as song leader for a lineup, or "" when nobody is set. */
export async function getLeaderName(db: Db, lineupId: number): Promise<string> {
  const [row] = await db
    .select({ name: members.name })
    .from(lineupAssignments)
    .innerJoin(members, eq(members.id, lineupAssignments.memberId))
    .where(
      and(
        eq(lineupAssignments.lineupId, lineupId),
        eq(lineupAssignments.role, LEADER_ROLE),
      ),
    )
    .limit(1);
  return row?.name ?? "";
}

/* ─── fair rotation ──────────────────────────────────────────── */

/**
 * Who is due next, per role.
 *
 * Every active member who can serve a role appears in that role's list, ordered
 * longest-waiting first — someone who has never served it sorts to the very top,
 * because they are the most overdue of all.
 */
/** Midnight of the given date, so day counts are calendar days. */
function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export async function getRotation(db: Db): Promise<Rotation> {
  const all = await listMembers(db);
  const active = all.filter((m) => m.active);

  const history = await db
    .select({
      memberId: lineupAssignments.memberId,
      role: lineupAssignments.role,
      lastServed: sql<number>`max(${lineups.date})`,
      timesServed: sql<number>`count(*)`,
    })
    .from(lineupAssignments)
    .innerJoin(lineups, eq(lineups.id, lineupAssignments.lineupId))
    .groupBy(lineupAssignments.memberId, lineupAssignments.role);

  const seen = new Map(
    history.map((h) => [h.memberId + ":" + h.role, h] as const),
  );

  const startOfToday = startOfDay(new Date());

  const rotation: Rotation = {};
  for (const role of ROLES) {
    const entries: RotationEntry[] = active
      .filter((m) => m.roles.includes(role))
      .map((m) => {
        const h = seen.get(m.id + ":" + role);
        // The aggregate comes back as epoch seconds, not a Date.
        const lastMs = h ? Number(h.lastServed) * 1000 : null;
        // Compare midnight to midnight. "40 days ago" is a count of calendar
        // days, so a stored time-of-day must not shave a day off the answer.
        const lastMidnight =
          lastMs === null ? null : startOfDay(new Date(lastMs));
        return {
          memberId: m.id!,
          memberName: m.name,
          lastServed: lastMs === null ? null : new Date(lastMs).toISOString(),
          daysSince:
            lastMidnight === null
              ? null
              : Math.round((startOfToday - lastMidnight) / 86_400_000),
          timesServed: h ? Number(h.timesServed) : 0,
        };
      })
      // Never-served first, then longest ago. Name breaks exact ties so the
      // order is stable between loads.
      .sort((a, b) => {
        if (a.lastServed === null && b.lastServed === null)
          return a.memberName.localeCompare(b.memberName);
        if (a.lastServed === null) return -1;
        if (b.lastServed === null) return 1;
        if (a.lastServed !== b.lastServed)
          return a.lastServed < b.lastServed ? -1 : 1;
        return a.memberName.localeCompare(b.memberName);
      });

    rotation[role] = entries;
  }
  return rotation;
}
