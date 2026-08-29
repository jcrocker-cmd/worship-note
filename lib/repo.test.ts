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
  getDashboard,
  getLineup,
  getRecentlySung,
  getSongRest,
  getSong,
  listLineups,
  listSongs,
  normaliseChangeKey,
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
  // Every migration, in order — the numeric prefix is what sorts them. Taking
  // only the first silently pinned these tests to the original schema.
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  await client.execute("PRAGMA foreign_keys = ON");
  for (const file of files) {
    const sqlText = fs.readFileSync(path.join(dir, file), "utf8");
    for (const stmt of sqlText.split("--> statement-breakpoint")) {
      const trimmed = stmt.trim();
      if (trimmed) await client.execute(trimmed);
    }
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

describe("getDashboard", () => {
  const dayOffset = (days: number) =>
    new Date(Date.now() + days * 86_400_000).toISOString();

  it("reports empty counts on a fresh database", async () => {
    const d = await getDashboard(db);
    expect(d.songCount).toBe(0);
    expect(d.lineupCount).toBe(0);
    expect(d.mostUsedKey).toBeNull();
    expect(d.chordsMissing).toBe(0);
    expect(d.nextSet).toBeNull();
    expect(d.recentSongs).toEqual([]);
    expect(d.recentLineups).toEqual([]);
  });

  it("counts songs whose sections are all blank", async () => {
    await createSong(db, OCEANS); // has real chords
    await createSong(db, {
      ...OCEANS,
      title: "Skeleton",
      sections: [{ name: "INTRO", rows: [""] }, { name: "VERSE", rows: ["  "] }],
    });
    await createSong(db, { ...OCEANS, title: "No sections", sections: [] });

    const d = await getDashboard(db);
    expect(d.songCount).toBe(3);
    expect(d.chordsMissing).toBe(2);
  });

  it("picks the most common original key", async () => {
    await createSong(db, { ...OCEANS, title: "A", originalKey: "G" });
    await createSong(db, { ...OCEANS, title: "B", originalKey: "G" });
    await createSong(db, { ...OCEANS, title: "C", originalKey: "D" });

    const d = await getDashboard(db);
    expect(d.mostUsedKey).toEqual({ key: "G", count: 2 });
  });

  it("chooses the soonest lineup dated today or later as the next set", async () => {
    const song = await createSong(db, OCEANS);
    const mk = (name: string, date: string) =>
      createLineup(db, {
        name,
        date,
        leader: "",
        entries: [{ songId: song.id!, key: "G" }],
      });

    await mk("Last week", dayOffset(-7));
    await mk("Three weeks out", dayOffset(21));
    await mk("This Sunday", dayOffset(3));

    const d = await getDashboard(db);
    expect(d.nextSet?.name).toBe("This Sunday");
    // It carries the running order, which is what the dashboard renders.
    expect(d.nextSet?.entries).toHaveLength(1);
  });

  it("keeps the featured set in the lineup list", async () => {
    const song = await createSong(db, OCEANS);
    await createLineup(db, {
      name: "Upcoming",
      date: dayOffset(2),
      leader: "",
      entries: [{ songId: song.id!, key: "G" }],
    });
    await createLineup(db, {
      name: "Old",
      date: dayOffset(-9),
      leader: "",
      entries: [],
    });

    const d = await getDashboard(db);
    expect(d.nextSet?.name).toBe("Upcoming");
    // The featured set stays in the list — omitting it reads as a missing row.
    expect(d.recentLineups.map((s) => s.name)).toEqual(["Upcoming", "Old"]);
  });

  it("falls back to the most recent set when nothing is upcoming", async () => {
    await createLineup(db, { name: "Older", date: dayOffset(-9), leader: "", entries: [] });
    await createLineup(db, { name: "Most recent", date: dayOffset(-1), leader: "", entries: [] });

    const d = await getDashboard(db);
    expect(d.nextSet?.name).toBe("Most recent");
    expect(d.recentLineups.map((s) => s.name)).toEqual(["Most recent", "Older"]);
  });

  it("has no featured set only when there are no lineups at all", async () => {
    await createSong(db, OCEANS);
    const d = await getDashboard(db);
    expect(d.nextSet).toBeNull();
  });

  it("caps recent songs and past sets at four", async () => {
    for (let i = 0; i < 6; i++) {
      await createSong(db, { ...OCEANS, title: `Song ${i}` });
      await createLineup(db, {
        name: `Set ${i}`,
        date: dayOffset(-i - 1),
        leader: "",
        entries: [],
      });
    }
    const d = await getDashboard(db);
    expect(d.recentSongs).toHaveLength(4);
    expect(d.recentLineups).toHaveLength(4);
  });

  it("orders recent songs by most recently edited", async () => {
    const first = await createSong(db, { ...OCEANS, title: "First" });
    await createSong(db, { ...OCEANS, title: "Second" });
    // Touching the older song should float it to the top.
    await updateSong(db, first.id!, { ...OCEANS, title: "First (edited)" });

    const d = await getDashboard(db);
    expect(d.recentSongs[0].title).toBe("First (edited)");
  });
});

describe("normaliseLineup", () => {
  it("accepts entries sent as populated songs or bare ids", () => {
    const out = normaliseLineup({
      name: "Mixed",
      entries: [{ song: { id: 3 }, key: "G" }, { song: 7, key: "A" }],
    });
    expect(out?.entries).toEqual([
      { songId: 3, key: "G", changeKey: null },
      { songId: 7, key: "A", changeKey: null },
    ]);
  });

  it("drops entries with no usable song id", () => {
    const out = normaliseLineup({
      name: "Broken",
      entries: [{ song: null, key: "G" }, { song: { id: 5 }, key: "A" }],
    });
    expect(out?.entries).toEqual([{ songId: 5, key: "A", changeKey: null }]);
  });

  it("requires a name", () => {
    expect(normaliseLineup({ entries: [] })).toBeNull();
  });

  it("falls back to now for a missing or unparseable date", () => {
    expect(normaliseLineup({ name: "X" })?.date).toBeTruthy();
    expect(normaliseLineup({ name: "X", date: "nonsense" })?.date).toBeTruthy();
  });
});

describe("getDashboard fallback tie-breaks", () => {
  const dayOffset = (days: number) =>
    new Date(Date.now() + days * 86_400_000).toISOString();

  it("prefers a past set that has songs over an empty one on the same date", async () => {
    const song = await createSong(db, OCEANS);
    const sameDay = dayOffset(-1);

    await createLineup(db, {
      name: "Has songs",
      date: sameDay,
      leader: "",
      entries: [{ songId: song.id!, key: "G" }],
    });
    await createLineup(db, {
      name: "Empty",
      date: sameDay,
      leader: "",
      entries: [],
    });

    const d = await getDashboard(db);
    expect(d.nextSet?.name).toBe("Has songs");
    expect(d.nextSet?.entries).toHaveLength(1);
  });

  it("still shows an empty set when that is all there is", async () => {
    await createLineup(db, {
      name: "Only one",
      date: dayOffset(-3),
      leader: "",
      entries: [],
    });
    const d = await getDashboard(db);
    expect(d.nextSet?.name).toBe("Only one");
    expect(d.nextSet?.entries).toHaveLength(0);
  });

  it("an upcoming set wins even if it is empty and a past one has songs", async () => {
    const song = await createSong(db, OCEANS);
    await createLineup(db, {
      name: "Past with songs",
      date: dayOffset(-2),
      leader: "",
      entries: [{ songId: song.id!, key: "G" }],
    });
    await createLineup(db, {
      name: "Upcoming empty",
      date: dayOffset(4),
      leader: "",
      entries: [],
    });

    const d = await getDashboard(db);
    expect(d.nextSet?.name).toBe("Upcoming empty");
  });
});

describe("same-date tie-breaks", () => {
  const dayOffset = (days: number) =>
    new Date(Date.now() + days * 86_400_000).toISOString();

  it("picks the later-created of two upcoming sets on the same day", async () => {
    const song = await createSong(db, OCEANS);
    const sameDay = dayOffset(4);
    const entries = [{ songId: song.id!, key: "G" }];

    await createLineup(db, { name: "First made", date: sameDay, leader: "", entries });
    await createLineup(db, { name: "Second made", date: sameDay, leader: "", entries });

    const d = await getDashboard(db);
    expect(d.nextSet?.name).toBe("Second made");
  });

  it("picks the later-created of two past sets that both have songs", async () => {
    const song = await createSong(db, OCEANS);
    const sameDay = dayOffset(-2);
    const entries = [{ songId: song.id!, key: "G" }];

    await createLineup(db, { name: "Older entry", date: sameDay, leader: "", entries });
    await createLineup(db, { name: "Newer entry", date: sameDay, leader: "", entries });

    const d = await getDashboard(db);
    expect(d.nextSet?.name).toBe("Newer entry");
  });

  it("orders the lineup list deterministically on equal dates", async () => {
    const sameDay = dayOffset(-5);
    await createLineup(db, { name: "One", date: sameDay, leader: "", entries: [] });
    await createLineup(db, { name: "Two", date: sameDay, leader: "", entries: [] });
    await createLineup(db, { name: "Three", date: sameDay, leader: "", entries: [] });

    // Newest first, every time — not whatever order SQLite happens to return.
    expect((await listLineups(db)).map((l) => l.name)).toEqual([
      "Three",
      "Two",
      "One",
    ]);
  });
});

describe("getRecentlySung", () => {
  const at = (days: number) =>
    new Date(Date.now() + days * 86_400_000).toISOString();

  async function setup() {
    const song = await createSong(db, OCEANS);
    const other = await createSong(db, { ...OCEANS, title: "Other" });
    // The set being edited, dated today.
    const target = await createLineup(db, {
      name: "This Sunday",
      date: at(0),
      leader: "",
      entries: [],
    });
    return { song, other, targetId: target!.id! };
  }

  const past = (songId: number, days: number, name = "Earlier", leader = "") =>
    createLineup(db, {
      name,
      date: at(-days),
      leader,
      entries: [{ songId, key: "G" }],
    });

  it("flags a song sung inside the window, with who led it", async () => {
    const { song, targetId } = await setup();
    await past(song.id!, 12, "Two Sundays Ago", "Rina");

    const out = await getRecentlySung(db, targetId);
    expect(out[song.id!]).toMatchObject({
      lineupName: "Two Sundays Ago",
      leader: "Rina",
      daysAgo: 12,
    });
  });

  it("returns an empty leader when none was recorded", async () => {
    const { song, targetId } = await setup();
    await past(song.id!, 3, "No leader set");
    const out = await getRecentlySung(db, targetId);
    expect(out[song.id!].leader).toBe("");
  });

  it("ignores a song sung outside the window", async () => {
    const { song, targetId } = await setup();
    await past(song.id!, 45);

    expect(await getRecentlySung(db, targetId)).toEqual({});
  });

  it("treats the boundary day as inside the window", async () => {
    const { song, targetId } = await setup();
    await past(song.id!, 30);

    const out = await getRecentlySung(db, targetId);
    expect(out[song.id!]).toBeDefined();
    expect(out[song.id!].daysAgo).toBe(30);
  });

  it("reports the most recent use when there are several", async () => {
    const { song, targetId } = await setup();
    await past(song.id!, 28, "Older");
    await past(song.id!, 7, "Most recent");

    const out = await getRecentlySung(db, targetId);
    expect(out[song.id!].lineupName).toBe("Most recent");
    expect(out[song.id!].daysAgo).toBe(7);
  });

  it("never flags the lineup being edited against itself", async () => {
    const song = await createSong(db, OCEANS);
    const target = await createLineup(db, {
      name: "This Sunday",
      date: at(0),
      leader: "",
      entries: [{ songId: song.id!, key: "G" }],
    });

    expect(await getRecentlySung(db, target!.id!)).toEqual({});
  });

  // The rule is about what was already sung, not what is booked next.
  it("ignores a song scheduled for a FUTURE service", async () => {
    const { song, targetId } = await setup();
    await createLineup(db, {
      name: "Next month",
      date: at(14),
      leader: "",
      entries: [{ songId: song.id!, key: "G" }],
    });

    expect(await getRecentlySung(db, targetId)).toEqual({});
  });

  it("keys every recently sung song separately", async () => {
    const { song, other, targetId } = await setup();
    await past(song.id!, 5, "A");
    await past(other.id!, 9, "B");

    const out = await getRecentlySung(db, targetId);
    expect(Object.keys(out).map(Number).sort()).toEqual(
      [song.id!, other.id!].sort(),
    );
  });

  it("returns nothing for a lineup that does not exist", async () => {
    expect(await getRecentlySung(db, 9999)).toEqual({});
  });
});

describe("getSongRest", () => {
  const at = (days: number) =>
    new Date(Date.now() + days * 86_400_000).toISOString();

  const sing = async (songId: number, days: number) => {
    const set = await createLineup(db, {
      name: "Service",
      date: at(days),
      leader: "",
      entries: [{ songId, key: "G" }],
    });
    return set!;
  };

  it("puts a song nobody has sung above every song that has been", async () => {
    const old = await createSong(db, { ...OCEANS, title: "Old" });
    await createSong(db, { ...OCEANS, title: "Fresh" });
    await sing(old.id!, -200);

    const rest = await getSongRest(db);
    expect(rest.map((r) => r.title)).toEqual(["Fresh", "Old"]);
    expect(rest[0].lastSung).toBeNull();
    expect(rest[0].daysSince).toBeNull();
    expect(rest[0].timesSung).toBe(0);
  });

  it("orders longest rested first", async () => {
    const a = await createSong(db, { ...OCEANS, title: "A" });
    const b = await createSong(db, { ...OCEANS, title: "B" });
    const c = await createSong(db, { ...OCEANS, title: "C" });
    await sing(a.id!, -10);
    await sing(b.id!, -120);
    await sing(c.id!, -60);

    const rest = await getSongRest(db);
    expect(rest.map((r) => r.title)).toEqual(["B", "C", "A"]);
    expect(rest[0].daysSince).toBe(120);
    expect(rest[2].daysSince).toBe(10);
  });

  it("reports the most recent service, not the first", async () => {
    const song = await createSong(db, OCEANS);
    await sing(song.id!, -300);
    await sing(song.id!, -14);

    const [rest] = await getSongRest(db);
    expect(rest.daysSince).toBe(14);
    expect(rest.timesSung).toBe(2);
  });

  it("counts one service once, even when a song sits in it twice", async () => {
    const song = await createSong(db, OCEANS);
    await createLineup(db, {
      name: "Two keys",
      date: at(-30),
      leader: "",
      entries: [
        { songId: song.id!, key: "G" },
        { songId: song.id!, key: "A" },
      ],
    });

    const [rest] = await getSongRest(db);
    expect(rest.timesSung).toBe(1);
  });

  it("breaks exact ties by title so the order is stable", async () => {
    const z = await createSong(db, { ...OCEANS, title: "Zion" });
    const a = await createSong(db, { ...OCEANS, title: "Abide" });
    const set = await sing(z.id!, -45);
    await db
      .insert(lineupEntries)
      .values({ lineupId: set.id!, songId: a.id!, position: 1, key: "G" });

    const rest = await getSongRest(db);
    expect(rest.map((r) => r.title)).toEqual(["Abide", "Zion"]);
  });

  it("carries the fields the suggestion list shows", async () => {
    await createSong(db, OCEANS);
    const [rest] = await getSongRest(db);
    expect(rest.artist).toBe("Hillsong United");
    expect(rest.originalKey).toBe("G");
    expect(rest.timeSignature).toBe("6/8");
  });
});

describe("normaliseChangeKey", () => {
  it("keeps a usable block", () => {
    expect(
      normaliseChangeKey(
        { key: "E", sections: ["chorus"], after: "bridge" },
        "D",
      ),
    ).toEqual({ key: "E", sections: ["CHORUS"], after: "BRIDGE" });
  });

  it("drops a block with no sections — that is not a change key", () => {
    expect(normaliseChangeKey({ key: "E", sections: [] }, "D")).toBeNull();
  });

  it("drops a change into the key the song already runs in", () => {
    expect(
      normaliseChangeKey({ key: "D", sections: ["CHORUS"] }, "D"),
    ).toBeNull();
  });

  it("rejects a key that is not a key", () => {
    expect(
      normaliseChangeKey({ key: "H", sections: ["CHORUS"] }, "D"),
    ).toBeNull();
  });

  it("tolerates missing and malformed blocks", () => {
    expect(normaliseChangeKey(null, "D")).toBeNull();
    expect(normaliseChangeKey(undefined, "D")).toBeNull();
    expect(normaliseChangeKey({}, "D")).toBeNull();
  });

  it("deduplicates section names", () => {
    const out = normaliseChangeKey(
      { key: "E", sections: ["CHORUS", "chorus"], after: "" },
      "D",
    );
    expect(out?.sections).toEqual(["CHORUS"]);
  });
});

describe("change key round trip", () => {
  it("survives save and reload", async () => {
    const song = await createSong(db, OCEANS);
    const made = await createLineup(db, {
      name: "Sunday",
      date: new Date().toISOString(),
      leader: "",
      entries: [
        {
          songId: song.id!,
          key: "D",
          changeKey: { key: "E", sections: ["CHORUS"], after: "" },
        },
      ],
    });

    const back = await getLineup(db, made!.id!);
    expect(back!.entries[0].changeKey).toEqual({
      key: "E",
      sections: ["CHORUS"],
      after: "",
    });
  });

  it("leaves an entry without one as null", async () => {
    const song = await createSong(db, OCEANS);
    const made = await createLineup(db, {
      name: "Sunday",
      date: new Date().toISOString(),
      leader: "",
      entries: [{ songId: song.id!, key: "D" }],
    });

    const back = await getLineup(db, made!.id!);
    expect(back!.entries[0].changeKey).toBeNull();
  });
});
