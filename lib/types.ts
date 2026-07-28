export const TIME_SIGNATURES = ["3/4", "4/4", "6/8"] as const;
export type TimeSignature = (typeof TIME_SIGNATURES)[number];

/**
 * The only section names offered. Picked from a dropdown — never typed.
 *
 * VERSE and STANZA mean the same section. VERSE is the standard musical term and
 * the default; STANZA stays available because songs saved before 2026-07-27 use
 * it, and dropping it would strand them.
 */
export const SECTION_NAMES = [
  "INTRO",
  "VERSE",
  "STANZA",
  "PRE CHORUS",
  "CHORUS",
  "BRIDGE",
  "ENDING",
] as const;

/** Sections a brand-new song starts with. Unused ones get deleted. */
export const DEFAULT_SECTION_NAMES = [
  "INTRO",
  "VERSE",
  "PRE CHORUS",
  "CHORUS",
  "BRIDGE",
] as const;

/**
 * Maps a stored name onto its dropdown option. Older songs saved names in mixed
 * case ("Intro", "CHORUS"), so match case-insensitively rather than rewriting
 * their data. Returns null for anything genuinely unrecognised.
 */
export function canonicalSectionName(name: string): string | null {
  const upper = name.trim().toUpperCase();
  return SECTION_NAMES.find((n) => n === upper) ?? null;
}

export interface Section {
  name: string;
  rows: string[];
}

export interface Song {
  id?: number;
  title: string;
  artist: string;
  originalKey: string;
  /** Property of the song itself — does not change per service. */
  timeSignature: string;
  sections: Section[];
  /** Set by the database; absent on a song the client has just built. */
  updatedAt?: string;
}

export interface LineupEntry {
  song: Song;
  /** Target key for this lineup only. */
  key: string;
}

export interface Lineup {
  id?: number;
  name: string;
  date: string;
  /** Who leads this whole set. */
  leader: string;
  entries: LineupEntry[];
}

/** Row shape for the lineups index, which only needs a count. */
export interface LineupSummary {
  id: number;
  name: string;
  date: string;
  leader: string;
  songCount: number;
}

/** Everything the dashboard shows, assembled in one request. */
export interface Dashboard {
  songCount: number;
  lineupCount: number;
  songsAddedThisMonth: number;
  /** Null when there are no songs yet. */
  mostUsedKey: { key: string; count: number } | null;
  /** Songs whose sections are all still empty — the one actionable number. */
  chordsMissing: number;
  /**
   * The set the dashboard leads with: the soonest lineup dated today or later,
   * or the most recent one when nothing is scheduled ahead.
   */
  nextSet: Lineup | null;
  recentSongs: Song[];
  /**
   * Newest lineups, featured one included. Deliberately not filtered — a list
   * that silently omits a lineup reads as a bug.
   */
  recentLineups: LineupSummary[];
}
