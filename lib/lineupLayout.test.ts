/**
 * The PDF and PNG exports share this module. If it drifts, the two exports stop
 * matching — which is exactly the bug extracting it was meant to prevent.
 */
import { describe, it, expect } from "vitest";
import { buildBlocks, lineupSlug } from "./lineupLayout";
import type { Lineup, Section, Song } from "./types";

const sec = (name: string, rows: number): Section => ({
  name,
  rows: Array.from({ length: rows }, () => "G    D    Em   C"),
});

function song(overrides: Partial<Song> = {}): Song {
  return {
    id: 1,
    title: "Oceans",
    artist: "Hillsong United",
    originalKey: "G",
    timeSignature: "4/4",
    sections: [sec("Intro", 1), sec("Verse", 2)],
    ...overrides,
  };
}

function lineup(entries: Lineup["entries"]): Lineup {
  return {
    id: 1,
    name: "Sunday Worship",
    date: "2026-07-27T00:00:00.000Z",
    leader: "John",
    entries,
  };
}

describe("buildBlocks", () => {
  it("transposes each song into its lineup key", () => {
    const [block] = buildBlocks(lineup([{ song: song(), key: "A" }]));
    expect(block.key).toBe("A");
    // G -> A is +2, in one flat list — the export is single column.
    expect(block.sections[0].rows[0]).toBe("A    E    F#m  D");
  });

  it("falls back to the song's own key when no override is set", () => {
    const [block] = buildBlocks(lineup([{ song: song(), key: "" }]));
    expect(block.key).toBe("G");
  });

  it("carries the song's time signature, defaulting to 4/4", () => {
    const [a] = buildBlocks(
      lineup([{ song: song({ timeSignature: "6/8" }), key: "G" }]),
    );
    expect(a.timeSignature).toBe("6/8");

    const [b] = buildBlocks(
      lineup([{ song: song({ timeSignature: "" }), key: "G" }]),
    );
    expect(b.timeSignature).toBe("4/4");
  });

  it("leaves the stored song untouched", () => {
    const s = song();
    buildBlocks(lineup([{ song: s, key: "A" }]));
    expect(s.sections[0].rows[0]).toBe("G    D    Em   C");
    expect(s.originalKey).toBe("G");
  });

  it("produces one block per entry, in order", () => {
    const blocks = buildBlocks(
      lineup([
        { song: song({ title: "First" }), key: "G" },
        { song: song({ title: "Second" }), key: "G" },
      ]),
    );
    expect(blocks.map((b) => b.title)).toEqual(["First", "Second"]);
  });
});

describe("lineupSlug", () => {
  it("makes a filename-safe stem", () => {
    expect(lineupSlug("Sunday Worship")).toBe("Sunday-Worship");
    expect(lineupSlug("Sunday AM — 8/3")).toBe("Sunday-AM-8-3");
  });

  it("falls back when the name yields nothing usable", () => {
    expect(lineupSlug("")).toBe("lineup");
    expect(lineupSlug("   ")).toBe("lineup");
    expect(lineupSlug("!!!")).toBe("lineup");
  });
});

describe("single-column output", () => {
  it("keeps every section, in the song's own order", () => {
    const s = song({
      sections: [sec("Intro", 1), sec("Verse", 2), sec("Chorus", 2)],
    });
    const [block] = buildBlocks(lineup([{ song: s, key: "G" }]));
    expect(block.sections.map((x) => x.name)).toEqual([
      "Intro",
      "Verse",
      "Chorus",
    ]);
  });

  it("handles a song with no sections", () => {
    const [block] = buildBlocks(
      lineup([{ song: song({ sections: [] }), key: "G" }]),
    );
    expect(block.sections).toEqual([]);
  });
});
