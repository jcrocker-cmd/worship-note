import { transposeSections } from "@/lib/chords";
import type { ChangeKey, Lineup, Section } from "@/lib/types";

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

/**
 * Splice in the change key block — the last-chorus lift.
 *
 * The repeated sections are transposed from the song's ORIGINAL key, not from
 * the key the set is running in, so the interval is computed once and never
 * chained through an intermediate key.
 *
 * Done here, before anything draws, so the column split, the page height, the
 * PDF and the PNG all see it as an ordinary run of sections and need no
 * knowledge of change keys at all.
 */
export function applyChangeKey(
  sections: Section[],
  originalKey: string,
  change: ChangeKey | null | undefined,
): Section[] {
  if (!change || change.sections.length === 0) return sections;

  const wanted = new Set(change.sections.map((n) => n.toUpperCase()));
  const repeated = sections.filter((sec) =>
    wanted.has(sec.name.trim().toUpperCase()),
  );
  // Asking for a section the song no longer has is a no-op, never an error —
  // the song can be edited long after the lineup was built.
  if (repeated.length === 0) return sections;

  const lifted = transposeSections(repeated, originalKey, change.key).map(
    (sec) => ({ ...sec, keyChange: change.key }),
  );

  const after = change.after.trim().toUpperCase();
  const at = after
    ? sections.findIndex((sec) => sec.name.trim().toUpperCase() === after)
    : -1;
  // No placement, or one naming a section that is gone: print it at the end,
  // which is where a lift almost always goes anyway.
  if (at === -1) return [...sections, ...lifted];

  return [...sections.slice(0, at + 1), ...lifted, ...sections.slice(at + 1)];
}

/** Transpose every song into its lineup key and pre-split it into columns. */
export function buildBlocks(lineup: Lineup): Block[] {
  return lineup.entries.map((entry) => {
    const key = entry.key || entry.song.originalKey;
    const [left, right] = splitColumns(
      applyChangeKey(
        transposeSections(entry.song.sections, entry.song.originalKey, key),
        entry.song.originalKey,
        entry.changeKey,
      ),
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

/** Characters Windows, macOS and Linux all refuse inside a filename. */
const ILLEGAL_IN_FILENAME = /[\\/:*?"<>|]/g;

/**
 * Filename stem shared by both exports, e.g.
 *   "Sunday Worship - John Christian (21-08-2026)"
 *
 * The date follows the viewer's own locale order, so it reads the way dates
 * read everywhere else on their machine. Slashes become hyphens because a
 * filename cannot contain one — it would be taken as a folder separator.
 */
export function lineupFileName(
  name: string,
  leader: string,
  date: string,
  locale?: string,
): string {
  const parsed = new Date(date);
  const when = isNaN(parsed.getTime())
    ? ""
    : parsed
        .toLocaleDateString(locale, {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
        .replace(/\//g, "-");

  const who = leader.trim() ? ` - ${leader.trim()}` : "";
  const stem = `${name.trim() || "Lineup"}${who}${when ? ` (${when})` : ""}`;

  return stem.replace(ILLEGAL_IN_FILENAME, "-").replace(/\s+/g, " ").trim();
}
