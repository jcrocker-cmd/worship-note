import { asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { lineupEntries, lineups, songs } from "@/db/schema";
import type { Db } from "@/lib/db";
import type {
  Dashboard,
  Lineup,
  LineupSummary,
  Section,
  Song,
} from "@/lib/types";

/**
 * All database access lives here so the route handlers stay thin and the same
 * functions can be exercised in tests against a local SQLite file.
 */

// updatedAt is the database's to set, never the client's to send.
type SongInput = Omit<Song, "id" | "updatedAt">;

function toSong(row: typeof songs.$inferSelect): Song {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    originalKey: row.originalKey,
    timeSignature: row.timeSignature,
    sections: row.sections as Section[],
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** A song counts as needing chords when no section has a single non-blank row. */
function hasNoChords(sections: Section[]): boolean {
  return !sections.some((s) => s.rows.some((r) => r.trim() !== ""));
}

/** Trim and default the client payload; returns null when required fields are missing. */
export function normaliseSong(body: unknown): SongInput | null {
  const b = body as Partial<Song> | null;
  if (!b) return null;

  const title = String(b.title ?? "").trim();
  const originalKey = String(b.originalKey ?? "").trim();
  if (!title || !originalKey) return null;

  const sections = Array.isArray(b.sections) ? b.sections : [];
  return {
    title,
    artist: String(b.artist ?? "").trim(),
    originalKey,
    timeSignature: String(b.timeSignature ?? "4/4").trim() || "4/4",
    sections: sections.map((s) => ({
      name: String(s?.name ?? ""),
      rows: Array.isArray(s?.rows) ? s.rows.map((r) => String(r)) : [],
    })),
  };
}

export async function listSongs(db: Db): Promise<Song[]> {
  const rows = await db.select().from(songs).orderBy(asc(songs.title));
  return rows.map(toSong);
}

export async function getSong(db: Db, id: number): Promise<Song | null> {
  const [row] = await db.select().from(songs).where(eq(songs.id, id)).limit(1);
  return row ? toSong(row) : null;
}

export async function createSong(db: Db, input: SongInput): Promise<Song> {
  const [row] = await db.insert(songs).values(input).returning();
  return toSong(row);
}

export async function updateSong(
  db: Db,
  id: number,
  input: SongInput,
): Promise<Song | null> {
  const [row] = await db
    .update(songs)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(songs.id, id))
    .returning();
  return row ? toSong(row) : null;
}

/** FK cascade removes the song from every lineup — no manual cleanup needed. */
export async function deleteSong(db: Db, id: number): Promise<boolean> {
  const rows = await db.delete(songs).where(eq(songs.id, id)).returning({
    id: songs.id,
  });
  return rows.length > 0;
}

export async function listLineups(db: Db): Promise<LineupSummary[]> {
  const rows = await db
    .select({
      id: lineups.id,
      name: lineups.name,
      date: lineups.date,
      leader: lineups.leader,
      songCount: sql<number>`count(${lineupEntries.id})`,
    })
    .from(lineups)
    .leftJoin(lineupEntries, eq(lineupEntries.lineupId, lineups.id))
    .groupBy(lineups.id)
    // The date picker stores midnight, so two sets on the same day are exactly
    // equal — id descending breaks the tie by "created later" and, more
    // importantly, makes the order stable instead of whatever SQLite returns.
    .orderBy(desc(lineups.date), desc(lineups.id));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    date: r.date.toISOString(),
    leader: r.leader,
    songCount: Number(r.songCount),
  }));
}

export async function getLineup(db: Db, id: number): Promise<Lineup | null> {
  const [head] = await db
    .select()
    .from(lineups)
    .where(eq(lineups.id, id))
    .limit(1);
  if (!head) return null;

  const rows = await db
    .select({ entry: lineupEntries, song: songs })
    .from(lineupEntries)
    .innerJoin(songs, eq(songs.id, lineupEntries.songId))
    .where(eq(lineupEntries.lineupId, id))
    .orderBy(asc(lineupEntries.position));

  return {
    id: head.id,
    name: head.name,
    date: head.date.toISOString(),
    leader: head.leader,
    entries: rows.map((r) => ({ song: toSong(r.song), key: r.entry.key })),
  };
}

/**
 * Everything the dashboard needs, in one round trip.
 *
 * Counts that SQL can do are done in SQL. `chordsMissing` and `mostUsedKey`
 * need the sections JSON, so those read the songs table once — fine at this
 * scale, and it is the same read the library page already does.
 */
export async function getDashboard(db: Db): Promise<Dashboard> {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const allSongs = await db.select().from(songs);

  const keyTally = new Map<string, number>();
  let chordsMissing = 0;
  for (const row of allSongs) {
    keyTally.set(row.originalKey, (keyTally.get(row.originalKey) ?? 0) + 1);
    if (hasNoChords(row.sections as Section[])) chordsMissing++;
  }

  const mostUsedKey =
    [...keyTally.entries()].sort((a, b) => b[1] - a[1]).map(([key, count]) => ({
      key,
      count,
    }))[0] ?? null;

  const recentSongs = [...allSongs]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, 4)
    .map(toSong);

  const [upcoming] = await db
    .select({ id: lineups.id })
    .from(lineups)
    .where(gte(lineups.date, startOfToday))
    // Soonest date wins; on the same day, the one created later.
    .orderBy(asc(lineups.date), desc(lineups.id))
    .limit(1);

  // Already newest-first, so it doubles as the fallback source — no second query.
  const summaries = await listLineups(db);

  /*
   * Nothing scheduled ahead? Show the most recent set instead. Prefer one that
   * actually has songs: two lineups can share a date, and leading the dashboard
   * with an empty running order defeats the point of the fallback.
   */
  const featuredId =
    upcoming?.id ??
    (summaries.find((s) => s.songCount > 0) ?? summaries[0])?.id;

  return {
    songCount: allSongs.length,
    lineupCount: summaries.length,
    songsAddedThisMonth: allSongs.filter((s) => s.createdAt >= startOfMonth)
      .length,
    mostUsedKey,
    chordsMissing,
    nextSet: featuredId ? await getLineup(db, featuredId) : null,
    recentSongs,
    // Already newest-first. The featured set stays in — when it is a past set,
    // leaving it out makes the list look like it is missing a lineup.
    recentLineups: summaries.slice(0, 4),
  };
}

interface LineupInput {
  name: string;
  date: string;
  leader: string;
  entries: { songId: number; key: string }[];
}

/** Shapes a client payload, tolerating entries sent as either an id or a populated song. */
export function normaliseLineup(body: unknown): LineupInput | null {
  const b = body as Partial<Lineup> | null;
  if (!b) return null;

  const name = String(b.name ?? "").trim();
  if (!name) return null;

  const rawEntries = Array.isArray(b.entries) ? b.entries : [];
  const entries = rawEntries
    .map((e) => {
      const raw = e?.song as unknown;
      const songId =
        typeof raw === "number"
          ? raw
          : Number((raw as { id?: number } | null)?.id);
      return { songId, key: String(e?.key ?? "") };
    })
    .filter((e) => Number.isInteger(e.songId) && e.songId > 0);

  const parsed = b.date ? new Date(b.date) : new Date();
  return {
    name,
    date: (isNaN(parsed.getTime()) ? new Date() : parsed).toISOString(),
    leader: String(b.leader ?? "").trim(),
    entries,
  };
}

export async function createLineup(db: Db, input: LineupInput) {
  const [row] = await db
    .insert(lineups)
    .values({
      name: input.name,
      date: new Date(input.date),
      leader: input.leader,
    })
    .returning();
  await replaceEntries(db, row.id, input.entries);
  return getLineup(db, row.id);
}

export async function updateLineup(
  db: Db,
  id: number,
  input: LineupInput,
): Promise<Lineup | null> {
  const [row] = await db
    .update(lineups)
    .set({
      name: input.name,
      date: new Date(input.date),
      leader: input.leader,
      updatedAt: new Date(),
    })
    .where(eq(lineups.id, id))
    .returning({ id: lineups.id });
  if (!row) return null;

  await replaceEntries(db, id, input.entries);
  return getLineup(db, id);
}

export async function deleteLineup(db: Db, id: number): Promise<boolean> {
  const rows = await db.delete(lineups).where(eq(lineups.id, id)).returning({
    id: lineups.id,
  });
  return rows.length > 0;
}

/**
 * The set is always sent whole, so replacing is simpler and safer than diffing.
 * Entries referencing a song that no longer exists are dropped rather than
 * failing the whole save.
 */
async function replaceEntries(
  db: Db,
  lineupId: number,
  entries: { songId: number; key: string }[],
) {
  await db.delete(lineupEntries).where(eq(lineupEntries.lineupId, lineupId));
  if (entries.length === 0) return;

  const ids = [...new Set(entries.map((e) => e.songId))];
  const existing = await db
    .select({ id: songs.id })
    .from(songs)
    .where(inArray(songs.id, ids));
  const valid = new Set(existing.map((s) => s.id));

  const rows = entries
    .filter((e) => valid.has(e.songId))
    .map((e, i) => ({ lineupId, songId: e.songId, position: i, key: e.key }));

  if (rows.length > 0) await db.insert(lineupEntries).values(rows);
}
