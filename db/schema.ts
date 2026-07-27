import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

/**
 * Sections stay JSON on the song rather than becoming their own table.
 * They are never queried independently — a chart is always read and written
 * whole — so a table would buy joins we'd never use.
 */
export const songs = sqliteTable("songs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  artist: text("artist").notNull().default(""),
  originalKey: text("original_key").notNull(),
  timeSignature: text("time_signature").notNull().default("4/4"),
  sections: text("sections", { mode: "json" })
    .notNull()
    .$type<{ name: string; rows: string[] }[]>()
    .default([]),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export const lineups = sqliteTable("lineups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  date: integer("date", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  leader: text("leader").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

/**
 * The join table Mongo couldn't give us. `onDelete: "cascade"` replaces the
 * hand-written $pull that used to run after deleting a song, and the null-entry
 * filter that guarded it — the database now guarantees no orphan can exist.
 *
 * `position` keeps the set order explicit; a song may appear twice in one
 * lineup at different keys, so (lineup, song) is deliberately not unique.
 */
export const lineupEntries = sqliteTable(
  "lineup_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    lineupId: integer("lineup_id")
      .notNull()
      .references(() => lineups.id, { onDelete: "cascade" }),
    songId: integer("song_id")
      .notNull()
      .references(() => songs.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    /** Target key for this lineup only — the song's own key is never touched. */
    key: text("key").notNull().default(""),
  },
  (t) => [index("lineup_entries_lineup_idx").on(t.lineupId, t.position)],
);

export type SongRow = typeof songs.$inferSelect;
export type LineupRow = typeof lineups.$inferSelect;
export type LineupEntryRow = typeof lineupEntries.$inferSelect;
