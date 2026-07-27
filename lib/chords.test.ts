import { describe, it, expect } from "vitest";
import {
  KEYS,
  parseChord,
  intervalBetween,
  keyUsesFlats,
  transposeToken,
  transposeRow,
  transposeSections,
} from "./chords";

describe("parseChord", () => {
  it("parses a bare root", () => {
    expect(parseChord("A")).toEqual({ root: "A", quality: "", bass: null });
  });

  it("parses accidentals", () => {
    expect(parseChord("F#")).toMatchObject({ root: "F#" });
    expect(parseChord("Bb")).toMatchObject({ root: "Bb" });
  });

  it("parses quality suffixes", () => {
    expect(parseChord("Cmaj7")).toEqual({
      root: "C",
      quality: "maj7",
      bass: null,
    });
    expect(parseChord("F#m7b5")).toEqual({
      root: "F#",
      quality: "m7b5",
      bass: null,
    });
    expect(parseChord("Asus4")).toEqual({
      root: "A",
      quality: "sus4",
      bass: null,
    });
  });

  it("parses slash chords", () => {
    expect(parseChord("D/F#")).toEqual({ root: "D", quality: "", bass: "F#" });
    expect(parseChord("Am7/G")).toEqual({
      root: "A",
      quality: "m7",
      bass: "G",
    });
  });

  it("rejects non-chords", () => {
    expect(parseChord("N.C.")).toBeNull();
    expect(parseChord("x4")).toBeNull();
    expect(parseChord("(hold)")).toBeNull();
    expect(parseChord("")).toBeNull();
    expect(parseChord("H")).toBeNull();
  });
});

describe("intervalBetween", () => {
  it("computes ascending intervals", () => {
    expect(intervalBetween("G", "A")).toBe(2);
    expect(intervalBetween("C", "F")).toBe(5);
  });

  it("wraps around the octave", () => {
    expect(intervalBetween("A", "G")).toBe(10);
    expect(intervalBetween("B", "C")).toBe(1);
  });

  it("treats enharmonic keys as equal", () => {
    expect(intervalBetween("A#", "Bb")).toBe(0);
    expect(intervalBetween("C", "B#")).toBe(0);
  });

  it("returns 0 for unknown keys rather than throwing", () => {
    expect(intervalBetween("H", "G")).toBe(0);
  });
});

describe("keyUsesFlats", () => {
  it("flags flat keys", () => {
    for (const k of ["F", "Bb", "Eb", "Ab", "Db", "Gb"]) {
      expect(keyUsesFlats(k)).toBe(true);
    }
  });

  it("flags sharp and natural keys", () => {
    for (const k of ["C", "G", "D", "A", "E", "B", "F#"]) {
      expect(keyUsesFlats(k)).toBe(false);
    }
  });

  it("respects minor keys by their spelling", () => {
    expect(keyUsesFlats("Bbm")).toBe(true);
    expect(keyUsesFlats("F#m")).toBe(false);
  });
});

describe("transposeToken", () => {
  it("transposes a bare root", () => {
    expect(transposeToken("G", 2, false)).toBe("A");
  });

  it("preserves quality", () => {
    expect(transposeToken("Am7", 3, false)).toBe("Cm7");
    expect(transposeToken("Csus4", 2, false)).toBe("Dsus4");
  });

  it("transposes the bass of a slash chord", () => {
    expect(transposeToken("D/F#", 2, false)).toBe("E/G#");
  });

  it("spells with sharps for sharp keys", () => {
    expect(transposeToken("A", 1, false)).toBe("A#");
  });

  it("spells with flats for flat keys", () => {
    expect(transposeToken("A", 1, true)).toBe("Bb");
    expect(transposeToken("E", 1, true)).toBe("F");
  });

  it("wraps past B to C", () => {
    expect(transposeToken("B", 2, false)).toBe("C#");
  });

  it("is identity at zero semitones", () => {
    expect(transposeToken("F#m7b5", 0, false)).toBe("F#m7b5");
  });

  it("passes non-chords through untouched", () => {
    expect(transposeToken("N.C.", 5, false)).toBe("N.C.");
    expect(transposeToken("x4", 5, false)).toBe("x4");
    expect(transposeToken("(hold)", 5, false)).toBe("(hold)");
  });
});

describe("transposeToken — hyphen groups", () => {
  // "-" joins chords played in quick succession (the author's own notation).
  // Every chord in the group must move, not just the first.
  it("transposes every chord in a group", () => {
    expect(transposeToken("C#m-D#m-E", 1, false)).toBe("Dm-Em-F");
    expect(transposeToken("F-Em-D", 2, false)).toBe("G-F#m-E");
  });

  it("handles a three-chord group with mixed qualities", () => {
    expect(transposeToken("Am-C-G", 2, false)).toBe("Bm-D-A");
  });

  it("keeps flat spelling across the whole group", () => {
    expect(transposeToken("A-B-C#", 1, true)).toBe("Bb-C-D");
  });

  it("survives a dangling hyphen at either end", () => {
    expect(transposeToken("C-", 2, false)).toBe("D-");
    expect(transposeToken("-C", 2, false)).toBe("-D");
  });

  it("transposes slash chords inside a group", () => {
    expect(transposeToken("D/F#-E", 2, false)).toBe("E/G#-F#");
  });

  it("leaves a group of non-chords alone", () => {
    expect(transposeToken("x4-x2", 2, false)).toBe("x4-x2");
  });

  it("transposes only the chord parts of a mixed group", () => {
    expect(transposeToken("C-x2", 2, false)).toBe("D-x2");
  });

  it("still treats a trailing period as a suffix, not a joiner", () => {
    expect(transposeToken("D.", 2, false)).toBe("E.");
    expect(transposeToken("Am-D.", 2, false)).toBe("Bm-E.");
  });
});

describe("transposeRow", () => {
  it("transposes every token in a row", () => {
    expect(transposeRow("A E F#m D", 2, false)).toBe("B F# G#m E");
  });

  it("preserves column positions when widths are unchanged", () => {
    const row = "A    E    F#m   D";
    expect(transposeRow(row, 2, false)).toBe("B    F#   G#m   E");
  });

  it("keeps later tokens on their original columns when one grows", () => {
    //          col 0     col 5     col 10
    const row = "A    E    D";
    const out = transposeRow(row, 1, true); // A→Bb (grows), E→F, D→Eb
    expect(out.indexOf("F")).toBe(5);
    expect(out.indexOf("Eb")).toBe(10);
  });

  it("pushes right only when a grown token would collide", () => {
    const row = "A B"; // adjacent, single space
    const out = transposeRow(row, 1, true); // Bb C
    expect(out).toBe("Bb C");
  });

  it("preserves leading indentation", () => {
    expect(transposeRow("   A    E", 2, false)).toBe("   B    F#");
  });

  it("returns empty rows unchanged", () => {
    expect(transposeRow("", 3, false)).toBe("");
    expect(transposeRow("    ", 3, false)).toBe("    ");
  });

  it("leaves non-chord tokens in place", () => {
    expect(transposeRow("A    N.C.    D", 2, false)).toBe("B    N.C.    E");
  });

  // Real rows from the author's charts — these were silently wrong.
  it("transposes a real row containing a hyphen group", () => {
    expect(transposeRow("B  F#  C#m-D#m-E", 1, false)).toBe("C  G   Dm-Em-F");
  });

  it("transposes every chord of a real Give Thanks row", () => {
    const out = transposeRow("G D Em Bm C G F-Em-D", 2, false);
    expect(out).toContain("G-F#m-E");
    expect(out).not.toContain("-Em-D");
  });

  it("does not drag later tokens left when a group shrinks", () => {
    //          group spans cols 0–8, next token at col 11
    const row = "C#m-D#m-E  B";
    const out = transposeRow(row, 1, false); // group 9 chars → 7 chars
    expect(out.startsWith("Dm-Em-F")).toBe(true);
    expect(out.indexOf("C", 1)).toBe(11);
  });
});

describe("transposeSections", () => {
  const sections = [
    { name: "Intro", rows: ["G    D    Em   C"] },
    { name: "Verse 1", rows: ["G    D", "Em   C"] },
  ];

  it("transposes every row of every section", () => {
    const out = transposeSections(sections, "G", "A");
    expect(out[0].rows[0]).toBe("A    E    F#m  D");
    expect(out[1].rows).toEqual(["A    E", "F#m  D"]);
  });

  it("preserves section names and order", () => {
    const out = transposeSections(sections, "G", "A");
    expect(out.map((s) => s.name)).toEqual(["Intro", "Verse 1"]);
  });

  it("is identity when the keys match", () => {
    expect(transposeSections(sections, "G", "G")).toEqual(sections);
  });

  it("uses flat spelling when the target key is flat", () => {
    const out = transposeSections(
      [{ name: "Intro", rows: ["A"] }],
      "A",
      "Bb",
    );
    expect(out[0].rows[0]).toBe("Bb");
  });

  it("does not mutate the input", () => {
    const input = [{ name: "Intro", rows: ["G"] }];
    transposeSections(input, "G", "A");
    expect(input[0].rows[0]).toBe("G");
  });
});

describe("KEYS", () => {
  it("offers twelve selectable keys", () => {
    expect(KEYS).toHaveLength(12);
  });

  it("every key is parseable as a chord root", () => {
    for (const k of KEYS) expect(parseChord(k)).not.toBeNull();
  });
});
