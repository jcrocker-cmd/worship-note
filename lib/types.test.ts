import { describe, it, expect } from "vitest";
import {
  DEFAULT_SECTION_NAMES,
  SECTION_NAMES,
  canonicalSectionName,
} from "./types";

describe("canonicalSectionName", () => {
  it("matches the canonical names exactly", () => {
    for (const n of SECTION_NAMES) expect(canonicalSectionName(n)).toBe(n);
  });

  // Songs saved before the dropdown existed used mixed case. Those must still
  // land on the right option instead of appearing unrecognised.
  it("matches legacy mixed-case names from existing songs", () => {
    expect(canonicalSectionName("Intro")).toBe("INTRO");
    expect(canonicalSectionName("Stanza")).toBe("STANZA");
    expect(canonicalSectionName("Chorus")).toBe("CHORUS");
    expect(canonicalSectionName("CHORUS")).toBe("CHORUS");
    expect(canonicalSectionName("Bridge")).toBe("BRIDGE");
  });

  it("ignores surrounding whitespace", () => {
    expect(canonicalSectionName("  chorus  ")).toBe("CHORUS");
  });

  it("matches multi-word names", () => {
    expect(canonicalSectionName("pre chorus")).toBe("PRE CHORUS");
  });

  it("returns null for names it does not know, so they are preserved", () => {
    expect(canonicalSectionName("Verse 1")).toBeNull();
    expect(canonicalSectionName("Instrumental")).toBeNull();
    expect(canonicalSectionName("")).toBeNull();
  });
});

describe("DEFAULT_SECTION_NAMES", () => {
  it("gives a new song the usual skeleton in playing order", () => {
    expect(DEFAULT_SECTION_NAMES).toEqual([
      "INTRO",
      "VERSE",
      "PRE CHORUS",
      "CHORUS",
      "BRIDGE",
    ]);
  });

  // VERSE is the standard musical term, so new songs use it. STANZA must stay
  // selectable or the three songs saved before the dropdown would be stranded.
  it("defaults to VERSE but keeps STANZA available", () => {
    expect(DEFAULT_SECTION_NAMES).toContain("VERSE");
    expect(DEFAULT_SECTION_NAMES).not.toContain("STANZA");
    expect(SECTION_NAMES).toContain("STANZA");
    expect(canonicalSectionName("Stanza")).toBe("STANZA");
  });

  it("only contains names the dropdown actually offers", () => {
    for (const n of DEFAULT_SECTION_NAMES) {
      expect(SECTION_NAMES).toContain(n);
    }
  });
});
