/**
 * The PDF and PNG exports share this module. If it drifts, the two exports stop
 * matching — which is exactly the bug extracting it was meant to prevent.
 */
import { describe, it, expect } from "vitest";
import { buildBlocks, lineupFileName, splitColumns } from "./lineupLayout";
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

describe("splitColumns", () => {
  it("keeps every section whole — never splits one across columns", () => {
    const sections = [sec("A", 4), sec("B", 4), sec("C", 4), sec("D", 4)];
    const [left, right] = splitColumns(sections);
    expect([...left, ...right]).toEqual(sections);
  });

  it("puts a lone section in the left column", () => {
    const [left, right] = splitColumns([sec("Only", 3)]);
    expect(left).toHaveLength(1);
    expect(right).toHaveLength(0);
  });

  it("balances roughly evenly", () => {
    const [left, right] = splitColumns([
      sec("A", 4),
      sec("B", 4),
      sec("C", 4),
      sec("D", 4),
    ]);
    expect(left).toHaveLength(2);
    expect(right).toHaveLength(2);
  });

  it("handles an empty section list", () => {
    expect(splitColumns([])).toEqual([[], []]);
  });

  it("never loses a section, whatever the shape", () => {
    const sections = [sec("A", 1), sec("B", 9), sec("C", 1), sec("D", 1)];
    const [left, right] = splitColumns(sections);
    expect(left.length + right.length).toBe(4);
  });
});

describe("buildBlocks", () => {
  it("transposes each song into its lineup key", () => {
    const [block] = buildBlocks(lineup([{ song: song(), key: "A" }]));
    expect(block.key).toBe("A");
    // G -> A is +2, and the columns come back already split.
    expect([...block.left, ...block.right][0].rows[0]).toBe("A    E    F#m  D");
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

describe("lineupFileName", () => {
  // Pinned to en-GB so the assertions do not depend on the test machine's locale.
  const GB = "en-GB";
  const AUG21 = "2026-08-21T00:00:00.000Z";

  it("reads as name - leader (date)", () => {
    expect(lineupFileName("Sunday Worship", "John Christian", AUG21, GB)).toBe(
      "Sunday Worship - John Christian (21-08-2026)",
    );
  });

  it("drops the leader clause when nobody is set", () => {
    expect(lineupFileName("Sunday Worship", "", AUG21, GB)).toBe(
      "Sunday Worship (21-08-2026)",
    );
    expect(lineupFileName("Sunday Worship", "   ", AUG21, GB)).toBe(
      "Sunday Worship (21-08-2026)",
    );
  });

  it("follows the locale's own date order", () => {
    // Same day, month-first — proves the order is not hard-coded.
    expect(lineupFileName("Set", "", AUG21, "en-US")).toBe("Set (08-21-2026)");
  });

  // A slash would be read as a folder separator and the download would fail.
  it("strips characters a filesystem refuses", () => {
    expect(lineupFileName('A/B:C*D?E"F<G>H|I', "", AUG21, GB)).toBe(
      "A-B-C-D-E-F-G-H-I (21-08-2026)",
    );
  });

  it("never leaves a slash in, whatever the locale", () => {
    for (const loc of ["en-GB", "en-US", "de-DE", "ja-JP"]) {
      expect(lineupFileName("Set", "Ann", AUG21, loc)).not.toContain("/");
    }
  });

  it("collapses the whitespace left behind by stripping", () => {
    expect(lineupFileName("Sunday   Worship", "Ann", AUG21, GB)).toBe(
      "Sunday Worship - Ann (21-08-2026)",
    );
  });

  it("falls back when the name is empty", () => {
    expect(lineupFileName("", "", AUG21, GB)).toBe("Lineup (21-08-2026)");
    expect(lineupFileName("   ", "", AUG21, GB)).toBe("Lineup (21-08-2026)");
  });

  it("omits the date rather than printing Invalid Date", () => {
    expect(lineupFileName("Sunday Worship", "Ann", "nonsense", GB)).toBe(
      "Sunday Worship - Ann",
    );
  });
});

