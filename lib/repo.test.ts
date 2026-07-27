/**
 * Exercises the repository against a real SQLite database using the exact
 * migration D1 will run, so foreign keys and cascades are genuinely tested
 * rather than mocked.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "@/db/schema";
import { lineupEntries } from "@/db/schema";
import type { Db } from "@/lib/db";
import {
  createLineup,
  createSong,
  deleteLineup,
  deleteSong,
  getLineup,
  getSong,
  listLineups,
  listSongs,
  normaliseLineup,
  normaliseSong,
  updateLineup,
  updateSong,
} from "@/lib/repo";

let client: Client;
let db: Db;

const OCEANS = {
  title: "Oceans",
  artist: "Hillsong United",
  originalKey: "G",
  timeSignature: "6/8",
  sections: [
    { name: "Intro", rows: ["G    D    Em   C"] },
    { name: "Verse 1", rows: ["G    D", "Em   C"] },
  ],
};

beforeEach(async () => {
  client = createClient({ url: ":memory:" });
  // Same SQL D1 will run — not a hand-written copy that could drift.
  const dir = path.join(process.cwd(), "db", "migrations");
  const file = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()[0];
  const sqlText = fs.readFileSync(path.join(dir, file), "utf8");

  await client.execute("PRAGMA foreign_keys = ON");
  for (const stmt of sqlText.split("--> statement-breakpoint")) {
    const trimmed = stmt.trim();
    if (trimmed) await client.execute(trimmed);
  }
  db = drizzle(client, { schema }) as unknown as Db;
});

afterEach(() => client.close());

describe("songs", () => {
  it("rejects a payload with no title or key", () => {
    expect(normaliseSong({ originalKey: "G" })).toBeNull();
    expect(normaliseSong({ title: "No Key" })).toBeNull();
    expect(normaliseSong(null)).toBeNull();
  });

  it("defaults the time signature to 4/4", () => {
    const input = normaliseSong({ title: "T", originalKey: "D" });
    expect(input?.timeSignature).toBe("4/4");
  });

  it("round-trips sections through JSON storage", async () => {
    const created = await createSong(db, OCEANS);
    const found = await getSong(db, created.id!);
    expect(found?.title).toBe("Oceans");
    expect(found?.timeSignature).toBe("6/8");
    expect(found?.sections).toHaveLength(2);
    expect(found?.sections[1].rows).toEqual(["G    D", "Em   C"]);
  });

  it("returns null for a missing song", async () => {
    expect(await getSong(db, 9999)).toBeNull();
  });

  it("lists songs alphabetically", async () => {
    await createSong(db, { ...OCEANS, title: "Zion" });
    await createSong(db, { ...OCEANS, title: "Abide" });
    expect((await listSongs(db)).map((s) => s.title)).toEqual(["Abide", "Zion"]);
  });

  it("updates in place", async () => {
    const song = await createSong(db, OCEANS);
    const updated = await updateSong(db, song.id!, {
      ...OCEANS,
      title: "Oceans (Reprise)",
      originalKey: "A",
    });
    expect(updated?.title).toBe("Oceans (Reprise)");
    expect(updated?.originalKey).toBe("A");
    expect(await listSongs(db)).toHaveLength(1);
  });

  it("reports whether a delete hit anything", async () => {
    const song = await createSong(db, OCEANS);
    expect(await deleteSong(db, song.id!)).toBe(true);
    expect(await deleteSong(db, song.id!)).toBe(false);
  });
});

describe("lineups", () => {
  it("keeps the per-entry key without touching the song", async () => {
    const song = await createSong(db, OCEANS);
    const lineup = await createLineup(db, {
      name: "Sunday AM",
      date: "2026-08-02T00:00:00.000Z",
      leader: "John",
      entries: [{ songId: song.id!, key: "A" }],
    });

    expect(lineup?.leader).toBe("John");
    expect(lineup?.entries[0].key).toBe("A");
    expect(lineup?.entries[0].song.originalKey).toBe("G");
    expect(lineup?.entries[0].song.timeSignature).toBe("6/8");
  });

  it("preserves set order, not insertion id order", async () => {
    const a = await createSong(db, { ...OCEANS, title: "A" });
    const b = await createSong(db, { ...OCEANS, title: "B" });
    const lineup = await createLineup(db, {
      name: "Ordered",
      date: new Date().toISOString(),
      leader: "",
      entries: [
        { songId: b.id!, key: "G" },
        { songId: a.id!, key: "G" },
      ],
    });
    expect(lineup?.entries.map((e) => e.song.title)).toEqual(["B", "A"]);
  });

  it("allows the same song twice at different keys", async () => {
    const song = await createSong(db, OCEANS);
    const lineup = await createLineup(db, {
      name: "Reprise",
      date: new Date().toISOString(),
      leader: "",
      entries: [
        { songId: song.id!, key: "G" },
        { songId: song.id!, key: "Bb" },
      ],
    });
    expect(lineup?.entries.map((e) => e.key)).toEqual(["G", "Bb"]);
  });

  it("counts songs on the index without loading them", async () => {
    const song = await createSong(db, OCEANS);
    await createLineup(db, {
      name: "Counted",
      date: new Date().toISOString(),
      leader: "Ann",
      entries: [{ songId: song.id!, key: "G" }],
    });
    const [row] = await listLineups(db);
    expect(row.songCount).toBe(1);
    expect(row.leader).toBe("Ann");
  });

  it("replaces entries wholesale on update", async () => {
    const a = await createSong(db, { ...OCEANS, title: "A" });
    const b = await createSong(db, { ...OCEANS, title: "B" });
    const lineup = await createLineup(db, {
      name: "Set",
      date: new Date().toISOString(),
      leader: "",
      entries: [{ songId: a.id!, key: "G" }],
    });

    const updated = await updateLineup(db, lineup!.id!, {
      name: "Set",
      date: new Date().toISOString(),
      leader: "",
      entries: [{ songId: b.id!, key: "D" }],
    });
    expect(updated?.entries).toHaveLength(1);
    expect(updated?.entries[0].song.title).toBe("B");
  });

  it("silently drops entries pointing at a deleted song", async () => {
    const song = await createSong(db, OCEANS);
    const lineup = await createLineup(db, {
      name: "Stale",
      date: new Date().toISOString(),
      leader: "",
      entries: [
        { songId: song.id!, key: "G" },
        { songId: 4242, key: "G" },
      ],
    });
    expect(lineup?.entries).toHaveLength(1);
  });
});

describe("foreign key cascade", () => {
  it("removes a deleted song from every lineup automatically", async () => {
    const doomed = await createSong(db, { ...OCEANS, title: "Doomed" });
    const keeper = await createSong(db, { ...OCEANS, title: "Keeper" });
    const lineup = await createLineup(db, {
      name: "Cascade",
      date: new Date().toISOString(),
      leader: "",
      entries: [
        { songId: doomed.id!, key: "G" },
        { songId: keeper.id!, key: "G" },
      ],
    });

    // No manual cleanup — the database does it.
    await deleteSong(db, doomed.id!);

    const after = await getLineup(db, lineup!.id!);
    expect(after?.entries).toHaveLength(1);
    expect(after?.entries[0].song.title).toBe("Keeper");
  });

  it("removes entries when the lineup itself is deleted", async () => {
    const song = await createSong(db, OCEANS);
    const lineup = await createLineup(db, {
      name: "Doomed set",
      date: new Date().toISOString(),
      leader: "",
      entries: [{ songId: song.id!, key: "G" }],
    });

    await deleteLineup(db, lineup!.id!);

    expect(await db.select().from(lineupEntries)).toHaveLength(0);
    // The song survives — only the set was deleted.
    expect(await listSongs(db)).toHaveLength(1);
  });
});

describe("normaliseLineup", () => {
  it("accepts entries sent as populated songs or bare ids", () => {
    const out = normaliseLineup({
      name: "Mixed",
      entries: [{ song: { id: 3 }, key: "G" }, { song: 7, key: "A" }],
    });
    expect(out?.entries).toEqual([
      { songId: 3, key: "G" },
      { songId: 7, key: "A" },
    ]);
  });

  it("drops entries with no usable song id", () => {
    const out = normaliseLineup({
      name: "Broken",
      entries: [{ song: null, key: "G" }, { song: { id: 5 }, key: "A" }],
    });
    expect(out?.entries).toEqual([{ songId: 5, key: "A" }]);
  });

  it("requires a name", () => {
    expect(normaliseLineup({ entries: [] })).toBeNull();
  });

  it("falls back to now for a missing or unparseable date", () => {
    expect(normaliseLineup({ name: "X" })?.date).toBeTruthy();
    expect(normaliseLineup({ name: "X", date: "nonsense" })?.date).toBeTruthy();
  });
});
