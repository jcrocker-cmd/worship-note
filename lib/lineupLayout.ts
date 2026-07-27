import { transposeSections } from "@/lib/chords";
import type { Lineup, Section } from "@/lib/types";

/**
 * Layout shared by both exporters. The PDF and the PNG must lay songs out
 * identically, so the transposition and column split live here rather than
 * being duplicated in each renderer — only the drawing differs.
 */

export interface Block {
  key: string;
  title: string;
  artist: string;
  timeSignature: string;
  left: Section[];
  right: Section[];
}

/**
 * Split sections across two columns by estimated height, keeping every section
 * whole — a section never breaks across the column gap.
 */
export function splitColumns(sections: Section[]): [Section[], Section[]] {
  const weight = (sec: Section) => sec.rows.length + 2; // +2 for the label and gap
  const total = sections.reduce((n, sec) => n + weight(sec), 0);
  const half = total / 2;

  const left: Section[] = [];
  const right: Section[] = [];
  let used = 0;

  for (const sec of sections) {
    const w = weight(sec);
    if (left.length === 0 || used + w / 2 <= half) {
      left.push(sec);
      used += w;
    } else {
      right.push(sec);
    }
  }

  return [left, right];
}

/** Transpose every song into its lineup key and pre-split it into columns. */
export function buildBlocks(lineup: Lineup): Block[] {
  return lineup.entries.map((entry) => {
    const key = entry.key || entry.song.originalKey;
    const [left, right] = splitColumns(
      transposeSections(entry.song.sections, entry.song.originalKey, key),
    );
    return {
      key,
      title: entry.song.title,
      artist: entry.song.artist,
      timeSignature: entry.song.timeSignature || "4/4",
      left,
      right,
    };
  });
}

export function formatLineupDate(date: string): string {
  return new Date(date).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Filename stem shared by both exports. */
export function lineupSlug(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "") || "lineup"
  );
}
