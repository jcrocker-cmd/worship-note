import { transposeSections } from "@/lib/chords";
import type { Lineup, Section } from "@/lib/types";

/**
 * Layout shared by both exporters. The PDF and the PNG must lay songs out
 * identically, so transposition lives here rather than being duplicated in
 * each renderer — only the drawing differs.
 */

export interface Block {
  key: string;
  title: string;
  artist: string;
  timeSignature: string;
  sections: Section[];
}

/** Transpose every song into the key its lineup calls for. */
export function buildBlocks(lineup: Lineup): Block[] {
  return lineup.entries.map((entry) => {
    const key = entry.key || entry.song.originalKey;
    return {
      key,
      title: entry.song.title,
      artist: entry.song.artist,
      timeSignature: entry.song.timeSignature || "4/4",
      sections: transposeSections(
        entry.song.sections,
        entry.song.originalKey,
        key,
      ),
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
