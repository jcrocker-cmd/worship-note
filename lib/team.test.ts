/**
 * Team roster, assignments, and the fair-rotation ordering — exercised against
 * a real SQLite database running the same migrations D1 does.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "@/db/schema";
import type { Db } from "@/lib/db";
import { createLineup } from "@/lib/repo";
import {
  createMember,
  deleteMember,
  getAssignments,
  getLeaderName,
  getMember,
  getRotation,
  listMembers,
  normaliseAssignments,
  normaliseMember,
  replaceAssignments,
  updateMember,
} from "@/lib/team";
import { ROLES } from "@/lib/types";

let client: Client;
let db: Db;

beforeEach(async () => {
  client = createClient({ url: ":memory:" });
  const dir = path.join(process.cwd(), "db", "migrations");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  await client.execute("PRAGMA foreign_keys = ON");
  for (const file of files) {
    const sqlText = fs.readFileSync(path.join(dir, file), "utf8");
    for (const stmt of sqlText.split("--> statement-breakpoint")) {
      const trimmed = stmt.trim();
      if (trimmed) await client.execute(trimmed);
    }
  }
  db = drizzle(client, { schema }) as unknown as Db;
});

afterEach(() => client.close());

const at = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

const serviceOn = (days: number, name = "Service") =>
  createLineup(db, { name, date: at(days), leader: "", entries: [] });

describe("normaliseMember", () => {
  it("requires a name", () => {
    expect(normaliseMember({ roles: ["DRUMS"] })).toBeNull();
    expect(normaliseMember({ name: "   " })).toBeNull();
    expect(normaliseMember(null)).toBeNull();
  });

  it("keeps only known roles, so the rotation cannot fork", () => {
    const out = normaliseMember({
      name: "Rina",
      roles: ["DRUMS", "Kazoo", "back up"],
    });
    expect(out?.roles.sort()).toEqual(["BACK UP", "DRUMS"]);
  });

  it("drops duplicate roles", () => {
    const out = normaliseMember({ name: "R", roles: ["BASS", "bass", "BASS"] });
    expect(out?.roles).toEqual(["BASS"]);
  });

  it("defaults to active", () => {
    expect(normaliseMember({ name: "R" })?.active).toBe(true);
    expect(normaliseMember({ name: "R", active: false })?.active).toBe(false);
  });
});

describe("members", () => {
  it("round-trips a member with several roles", async () => {
    const m = await createMember(db, {
      name: "Rina",
      roles: ["BACK UP", "KEYS"],
      active: true,
    });
    const found = await getMember(db, m.id!);
    expect(found?.name).toBe("Rina");
    expect(found?.roles).toEqual(["BACK UP", "KEYS"]);
  });

  it("returns roles in the canonical order, not the order given", async () => {
    const m = await createMember(db, {
      name: "Marlon",
      roles: ["DRUMS", "WORSHIP LEADER", "BASS"],
      active: true,
    });
    // ROLES declares leader first, then bass, then drums.
    expect(m.roles).toEqual(["WORSHIP LEADER", "BASS", "DRUMS"]);
  });

  it("replaces roles wholesale on update", async () => {
    const m = await createMember(db, {
      name: "Rina",
      roles: ["BACK UP", "KEYS"],
      active: true,
    });
    const updated = await updateMember(db, m.id!, {
      name: "Rina",
      roles: ["DRUMS"],
      active: true,
    });
    expect(updated?.roles).toEqual(["DRUMS"]);
  });

  it("lists alphabetically", async () => {
    await createMember(db, { name: "Zoe", roles: [], active: true });
    await createMember(db, { name: "Abel", roles: [], active: true });
    expect((await listMembers(db)).map((m) => m.name)).toEqual(["Abel", "Zoe"]);
  });

  it("reports whether a delete hit anything", async () => {
    const m = await createMember(db, { name: "R", roles: [], active: true });
    expect(await deleteMember(db, m.id!)).toBe(true);
    expect(await deleteMember(db, m.id!)).toBe(false);
  });
});

describe("assignments", () => {
  it("stores who served in which role", async () => {
    const rina = await createMember(db, {
      name: "Rina",
      roles: ["BACK UP"],
      active: true,
    });
    const set = await serviceOn(-7);
    await replaceAssignments(db, set!.id!, [
      { memberId: rina.id!, role: "BACK UP" },
    ]);

    const out = await getAssignments(db, set!.id!);
    expect(out).toEqual([
      { memberId: rina.id!, memberName: "Rina", role: "BACK UP" },
    ]);
  });

  it("drops rows pointing at a member who no longer exists", async () => {
    const rina = await createMember(db, {
      name: "Rina",
      roles: ["BACK UP"],
      active: true,
    });
    const set = await serviceOn(-7);
    await replaceAssignments(db, set!.id!, [
      { memberId: rina.id!, role: "BACK UP" },
      { memberId: 4242, role: "DRUMS" },
    ]);
    expect(await getAssignments(db, set!.id!)).toHaveLength(1);
  });

  it("removes a member's history when they are deleted", async () => {
    const rina = await createMember(db, {
      name: "Rina",
      roles: ["BACK UP"],
      active: true,
    });
    const set = await serviceOn(-7);
    await replaceAssignments(db, set!.id!, [
      { memberId: rina.id!, role: "BACK UP" },
    ]);

    await deleteMember(db, rina.id!);
    expect(await getAssignments(db, set!.id!)).toEqual([]);
  });

  it("reads the song leader out of the WORSHIP LEADER row", async () => {
    const john = await createMember(db, {
      name: "John",
      roles: ["WORSHIP LEADER"],
      active: true,
    });
    const set = await serviceOn(0);
    await replaceAssignments(db, set!.id!, [
      { memberId: john.id!, role: "WORSHIP LEADER" },
    ]);

    expect(await getLeaderName(db, set!.id!)).toBe("John");
  });

  it("reports no leader when none is assigned", async () => {
    const set = await serviceOn(0);
    expect(await getLeaderName(db, set!.id!)).toBe("");
  });
});

describe("normaliseAssignments", () => {
  it("rejects unknown roles and bad ids", () => {
    expect(
      normaliseAssignments({
        assignments: [
          { memberId: 1, role: "DRUMS" },
          { memberId: 2, role: "Kazoo" },
          { memberId: 0, role: "BASS" },
          { memberId: "x", role: "BASS" },
        ],
      }),
    ).toEqual([{ memberId: 1, role: "DRUMS" }]);
  });

  it("deduplicates the same person in the same role", () => {
    expect(
      normaliseAssignments({
        assignments: [
          { memberId: 1, role: "BACK UP" },
          { memberId: 1, role: "back up" },
        ],
      }),
    ).toEqual([{ memberId: 1, role: "BACK UP" }]);
  });

  it("allows one person in two different roles", () => {
    const out = normaliseAssignments({
      assignments: [
        { memberId: 1, role: "BACK UP" },
        { memberId: 1, role: "KEYS" },
      ],
    });
    expect(out).toHaveLength(2);
  });

  it("keeps only the first person in a single-slot role", () => {
    expect(
      normaliseAssignments({
        assignments: [
          { memberId: 1, role: "ACOUSTIC GUITAR" },
          { memberId: 2, role: "ACOUSTIC GUITAR" },
        ],
      }),
    ).toEqual([{ memberId: 1, role: "ACOUSTIC GUITAR" }]);
  });

  it("caps every role at one, except the two back up singers", () => {
    for (const role of ROLES) {
      const out = normaliseAssignments({
        assignments: [
          { memberId: 1, role },
          { memberId: 2, role },
          { memberId: 3, role },
        ],
      });
      expect(out).toHaveLength(role === "BACK UP" ? 2 : 1);
    }
  });

  it("tolerates a missing or malformed list", () => {
    expect(normaliseAssignments({})).toEqual([]);
    expect(normaliseAssignments({ assignments: "nope" })).toEqual([]);
  });
});

describe("getRotation", () => {
  it("orders longest-waiting first", async () => {
    const a = await createMember(db, {
      name: "Ann",
      roles: ["DRUMS"],
      active: true,
    });
    const b = await createMember(db, {
      name: "Ben",
      roles: ["DRUMS"],
      active: true,
    });

    const old = await serviceOn(-40, "Old");
    const recent = await serviceOn(-5, "Recent");
    await replaceAssignments(db, old!.id!, [
      { memberId: a.id!, role: "DRUMS" },
    ]);
    await replaceAssignments(db, recent!.id!, [
      { memberId: b.id!, role: "DRUMS" },
    ]);

    const rotation = await getRotation(db);
    expect(rotation["DRUMS"].map((e) => e.memberName)).toEqual(["Ann", "Ben"]);
    expect(rotation["DRUMS"][0].daysSince).toBe(40);
  });

  it("puts someone who has never served at the very top", async () => {
    const played = await createMember(db, {
      name: "Played",
      roles: ["BASS"],
      active: true,
    });
    await createMember(db, { name: "Never", roles: ["BASS"], active: true });

    const set = await serviceOn(-60);
    await replaceAssignments(db, set!.id!, [
      { memberId: played.id!, role: "BASS" },
    ]);

    const rotation = await getRotation(db);
    expect(rotation["BASS"][0].memberName).toBe("Never");
    expect(rotation["BASS"][0].lastServed).toBeNull();
    expect(rotation["BASS"][0].daysSince).toBeNull();
  });

  it("counts each role separately for a multi-role member", async () => {
    const rina = await createMember(db, {
      name: "Rina",
      roles: ["BACK UP", "KEYS"],
      active: true,
    });
    const set = await serviceOn(-10);
    await replaceAssignments(db, set!.id!, [
      { memberId: rina.id!, role: "BACK UP" },
    ]);

    const rotation = await getRotation(db);
    expect(rotation["BACK UP"][0].daysSince).toBe(10);
    // She can play keys but never has, so keys is still wide open.
    expect(rotation["KEYS"][0].lastServed).toBeNull();
  });

  it("tallies how many times a role has been served", async () => {
    const ann = await createMember(db, {
      name: "Ann",
      roles: ["DRUMS"],
      active: true,
    });
    for (const d of [-30, -20, -10]) {
      const set = await serviceOn(d);
      await replaceAssignments(db, set!.id!, [
        { memberId: ann.id!, role: "DRUMS" },
      ]);
    }
    const rotation = await getRotation(db);
    expect(rotation["DRUMS"][0].timesServed).toBe(3);
    expect(rotation["DRUMS"][0].daysSince).toBe(10);
  });

  it("leaves inactive members out entirely", async () => {
    await createMember(db, { name: "Gone", roles: ["KEYS"], active: false });
    await createMember(db, { name: "Here", roles: ["KEYS"], active: true });

    const rotation = await getRotation(db);
    expect(rotation["KEYS"].map((e) => e.memberName)).toEqual(["Here"]);
  });

  it("hides someone while they are away and restores their history on return", async () => {
    const away = await createMember(db, {
      name: "Overseas",
      roles: ["KEYS"],
      active: true,
    });
    await createMember(db, { name: "Here", roles: ["KEYS"], active: true });

    const set = await serviceOn(-270, "Sunday");
    await replaceAssignments(db, set!.id!, [
      { memberId: away.id!, role: "KEYS" },
    ]);

    // Nine months overseas — invisible to the rotation, unschedulable.
    await updateMember(db, away.id!, {
      name: "Overseas",
      roles: ["KEYS"],
      active: false,
    });
    expect(
      (await getRotation(db))["KEYS"].map((e) => e.memberName),
    ).toEqual(["Here"]);

    // Home again. The old service still counts, so they come back longest-waiting.
    await updateMember(db, away.id!, {
      name: "Overseas",
      roles: ["KEYS"],
      active: true,
    });
    const back = (await getRotation(db))["KEYS"];
    expect(back.map((e) => e.memberName)).toEqual(["Here", "Overseas"]);
    expect(back[1].daysSince).toBe(270);
    expect(back[1].timesServed).toBe(1);
  });

  it("only lists a member under roles they actually hold", async () => {
    await createMember(db, { name: "Ann", roles: ["DRUMS"], active: true });
    const rotation = await getRotation(db);
    expect(rotation["DRUMS"]).toHaveLength(1);
    expect(rotation["BASS"]).toEqual([]);
  });

  it("rotates leaders by the same rule as everyone else", async () => {
    const john = await createMember(db, {
      name: "John",
      roles: ["WORSHIP LEADER"],
      active: true,
    });
    await createMember(db, {
      name: "Marlon",
      roles: ["WORSHIP LEADER"],
      active: true,
    });

    const led = await serviceOn(-14);
    await replaceAssignments(db, led!.id!, [
      { memberId: john.id!, role: "WORSHIP LEADER" },
    ]);

    const rotation = await getRotation(db);
    // Marlon has never led, so he is the most overdue.
    expect(rotation["WORSHIP LEADER"].map((e) => e.memberName)).toEqual([
      "Marlon",
      "John",
    ]);
  });
});
