import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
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
    /**
     * The change key block: {key, sections, after}, or null when the song runs
     * in one key. JSON rather than its own table for the same reason sections
     * are — it is only ever read and written with the entry.
     */
    changeKey: text("change_key", { mode: "json" }).$type<{
      key: string;
      sections: string[];
      after: string;
    } | null>(),
  },
  (t) => [index("lineup_entries_lineup_idx").on(t.lineupId, t.position)],
);

export type SongRow = typeof songs.$inferSelect;
export type LineupRow = typeof lineups.$inferSelect;
export type LineupEntryRow = typeof lineupEntries.$inferSelect;

/**
 * Everyone who serves on the team. Kept rather than deleted when they stop
 * serving — `active` hides them from pickers while their history stays intact,
 * which is what the rotation is counted from.
 */
export const members = sqliteTable("members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

/** What a member is able to do. One row per role — people multi-task. */
export const memberRoles = sqliteTable(
  "member_roles",
  {
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.role] })],
);

/**
 * Who actually served, in which role, on which service. This is the table the
 * fair-rotation view reads: the newest row per (member, role) is their last turn.
 *
 * The song leader is stored here too, under LEADER_ROLE, so leaders rotate by
 * the same rule as everyone else instead of being a special case.
 */
export const lineupAssignments = sqliteTable(
  "lineup_assignments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    lineupId: integer("lineup_id")
      .notNull()
      .references(() => lineups.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
  },
  (t) => [
    index("lineup_assignments_lineup_idx").on(t.lineupId),
    // The rotation query groups by these two, newest first.
    index("lineup_assignments_member_role_idx").on(t.memberId, t.role),
  ],
);
