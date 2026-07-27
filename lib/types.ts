export const TIME_SIGNATURES = ["3/4", "4/4", "6/8"] as const;
export type TimeSignature = (typeof TIME_SIGNATURES)[number];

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
