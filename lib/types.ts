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
  "INSTRUMENTAL",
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
  /**
   * Set only on the repeated block a change key produces, and only ever by the
   * layout — never stored on a song. Holds the new key so the chart can flag it.
   */
  keyChange?: string;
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

/**
 * The last-chorus lift: a section sung again in a higher key. Additive — the
 * song still runs in the entry's own key, then this block repeats after it.
 */
export interface ChangeKey {
  /** The new key the repeated block is sung in. */
  key: string;
  /** Which of the song's sections come back. Matched by name. */
  sections: string[];
  /**
   * Name of the section the block is printed after. Empty means the end of the
   * song, which is where a lift almost always goes.
   */
  after: string;
}

export interface LineupEntry {
  song: Song;
  /** Target key for this lineup only. */
  key: string;
  /** Absent unless the leader asked for a lift on this song. */
  changeKey?: ChangeKey | null;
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

/**
 * How recently a song may be repeated. The team's rule: don't sing anything
 * that was sung inside this window.
 */
export const REPEAT_WINDOW_DAYS = 30;

/** The most recent time a song was sung before the lineup being edited. */
export interface RecentUse {
  lineupId: number;
  lineupName: string;
  /** Who led that earlier service. Empty when none was recorded. */
  leader: string;
  /** ISO date of that earlier service. */
  date: string;
  /** Whole days between that service and the one being edited. */
  daysAgo: number;
}

/** Keyed by song id — every song sung within the window, excluding this lineup. */
export type RecentlySung = Record<number, RecentUse>;

/**
 * Team roles. A fixed list on purpose: the fair-rotation view counts "who has
 * drummed least recently", which only works if DRUMS is always spelled the same.
 * Edit this list to change what the pickers offer.
 */
export const ROLES = [
  "WORSHIP LEADER",
  // One role, several people. Splitting it into "back up 1/2" would split the
  // rotation too, so someone who always sings second would read as never having
  // sung at all.
  "BACK UP",
  "ACOUSTIC GUITAR",
  "ELECTRIC GUITAR",
  "BASS",
  "KEYS",
  "DRUMS",
  "SOUND",
  "MULTIMEDIA",
  "COOK",
] as const;

export type Role = (typeof ROLES)[number];

/**
 * How many people a role may hold on one service. One each, because a service
 * has one drummer and one bass — except the two back up singers.
 *
 * Anything absent from this map uses DEFAULT_ROLE_CAPACITY.
 */
export const ROLE_CAPACITY: Readonly<Record<string, number>> = {
  "BACK UP": 2,
};

export const DEFAULT_ROLE_CAPACITY = 1;

export function roleCapacity(role: string): number {
  return ROLE_CAPACITY[role] ?? DEFAULT_ROLE_CAPACITY;
}

/** The role a lineup's song leader is recorded under. */
export const LEADER_ROLE: Role = "WORSHIP LEADER";

export interface Member {
  id?: number;
  name: string;
  /** Roles this person can serve in. Many, because people multi-task. */
  roles: string[];
  /** Inactive members stay in history but drop out of the pickers. */
  active: boolean;
}

/** One person serving in one role on one lineup. */
export interface Assignment {
  memberId: number;
  memberName: string;
  role: string;
}

/** A member's standing in the rotation for a single role. */
export interface RotationEntry {
  memberId: number;
  memberName: string;
  /** ISO date of the last service they served this role, or null if never. */
  lastServed: string | null;
  /** Whole days since that service. Null when they have never served it. */
  daysSince: number | null;
  /** How many times they have served this role, all time. */
  timesServed: number;
}

/** Rotation for every role, each list ordered longest-waiting first. */
export type Rotation = Record<string, RotationEntry[]>;

/**
 * How long a song has been resting. The song-side twin of RotationEntry: the
 * 30-day repeat warning only says "too soon", this says "this one is due".
 */
export interface SongRest {
  songId: number;
  title: string;
  artist: string;
  originalKey: string;
  timeSignature: string;
  /** ISO date of the last service it was sung at, or null if never. */
  lastSung: string | null;
  /** Whole calendar days since that service. Null when never sung. */
  daysSince: number | null;
  /** How many services it has been sung at, all time. */
  timesSung: number;
}
