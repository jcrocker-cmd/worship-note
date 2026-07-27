import type { Section } from "@/lib/types";

export interface Chord {
  root: string;
  quality: string;
  bass: string | null;
}

/** Keys offered in the UI — the twelve pitch classes in their practical spellings. */
export const KEYS = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

const SHARP_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

const FLAT_NAMES = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];

const LETTER_PITCH: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

// root, then everything up to a slash, then an optional bass note.
const CHORD_RE = /^([A-G][#b]?)([^/\s]*)(?:\/([A-G][#b]?))?$/;

/** Pitch class 0–11 for a note name, or null if it isn't a note. */
function pitchClass(note: string): number | null {
  const base = LETTER_PITCH[note[0]];
  if (base === undefined) return null;
  const accidental = note[1] === "#" ? 1 : note[1] === "b" ? -1 : 0;
  return (base + accidental + 12) % 12;
}

function spell(pc: number, useFlats: boolean): string {
  return (useFlats ? FLAT_NAMES : SHARP_NAMES)[pc];
}

/** Split a chord token into root / quality / bass. Returns null for non-chords. */
export function parseChord(token: string): Chord | null {
  const m = CHORD_RE.exec(token);
  if (!m) return null;
  return { root: m[1], quality: m[2] ?? "", bass: m[3] ?? null };
}

/** Semitones to climb from one key to another. Unknown keys yield 0. */
export function intervalBetween(fromKey: string, toKey: string): number {
  const from = pitchClass(fromKey);
  const to = pitchClass(toKey);
  if (from === null || to === null) return 0;
  return (to - from + 12) % 12;
}

/**
 * Whether chords in this key should be spelled with flats.
 * Driven by the key's own spelling; F is the one natural key that takes flats.
 */
export function keyUsesFlats(key: string): boolean {
  const root = /^([A-G][#b]?)/.exec(key)?.[1];
  if (!root) return false;
  if (root.endsWith("b")) return true;
  if (root.endsWith("#")) return false;
  return root === "F";
}

/** Transpose one chord. Anything that isn't a chord passes through untouched. */
function transposeSingle(
  token: string,
  semitones: number,
  useFlats: boolean,
): string {
  const chord = parseChord(token);
  if (!chord) return token;

  const rootPc = pitchClass(chord.root);
  if (rootPc === null) return token;

  let out = spell((rootPc + semitones + 12) % 12, useFlats) + chord.quality;

  if (chord.bass) {
    const bassPc = pitchClass(chord.bass);
    if (bassPc !== null) {
      out += "/" + spell((bassPc + semitones + 12) % 12, useFlats);
    }
  }

  return out;
}

/**
 * Transpose a chord token. Non-chords pass through untouched.
 *
 * A hyphen joins chords played in quick succession — `C#m-D#m-E` is one run,
 * not one chord. Without splitting here the regex would swallow `-D#m-E` as the
 * first chord's quality and carry it through unchanged, so only the leading
 * chord would move. No standard chord notation contains a hyphen (flats are
 * `b`, slash chords use `/`), so the split is unambiguous.
 */
export function transposeToken(
  token: string,
  semitones: number,
  useFlats: boolean,
): string {
  if (!token.includes("-")) return transposeSingle(token, semitones, useFlats);

  return token
    .split("-")
    .map((part) => transposeSingle(part, semitones, useFlats))
    .join("-");
}

/**
 * Transpose a whole row, holding each chord on its original column.
 * A token only shifts right when the one before it grew enough to collide —
 * without this, charts drift a little further right on every transpose.
 */
export function transposeRow(
  row: string,
  semitones: number,
  useFlats: boolean,
): string {
  const matches = [...row.matchAll(/\S+/g)];
  if (matches.length === 0) return row;

  let out = "";

  for (const match of matches) {
    const text = transposeToken(match[0], semitones, useFlats);

    // Hold the original column unless we've already written past it.
    let column = match.index;
    if (out.length > 0 && out.length >= column) column = out.length + 1;

    out = out.padEnd(column, " ") + text;
  }

  return out;
}

/** Transpose every row of every section from one key to another. Never mutates the input. */
export function transposeSections(
  sections: Section[],
  fromKey: string,
  toKey: string,
): Section[] {
  const semitones = intervalBetween(fromKey, toKey);
  const useFlats = keyUsesFlats(toKey);

  return sections.map((section) => ({
    name: section.name,
    rows: section.rows.map((row) => transposeRow(row, semitones, useFlats)),
  }));
}
