/**
 * The lineup PDF must always be a SINGLE page of fixed A4 width whose height
 * grows with the content — never a second sheet, however many songs are added.
 */
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import LineupPDF from "./LineupPDF";
import type { Lineup, Song } from "@/lib/types";

const PAGE_WIDTH = 294; // pt — deliberately narrow, see the note above

function song(title: string, sectionCount = 4, rowsEach = 4): Song {
  return {
    id: title.length,
    title,
    artist: "Test Artist",
    originalKey: "G",
    timeSignature: "4/4",
    sections: Array.from({ length: sectionCount }, (_, i) => ({
      name: `Section ${i + 1}`,
      rows: Array.from({ length: rowsEach }, () => "G    D    Em   C"),
    })),
  };
}

function lineup(songs: Song[], leader = ""): Lineup {
  return {
    id: 1,
    name: "Test Set",
    date: "2026-07-27T00:00:00.000Z",
    leader,
    entries: songs.map((s) => ({ song: s, key: "B" })),
  };
}

/** Read every page's MediaBox out of the raw PDF. */
function mediaBoxes(pdf: string): Array<{ width: number; height: number }> {
  return [...pdf.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map(
    (m) => ({ width: parseFloat(m[1]), height: parseFloat(m[2]) }),
  );
}

async function render(l: Lineup) {
  const buf = await renderToBuffer(
    React.createElement(LineupPDF, { lineup: l }) as React.ReactElement<DocumentProps>,
  );
  const raw = buf.toString("latin1");
  return { boxes: mediaBoxes(raw), pageCount: (raw.match(/\/Type\s*\/Page[^s]/g) || []).length };
}

describe("LineupPDF", () => {
  it("renders a single page for one song", async () => {
    const { boxes } = await render(lineup([song("Alpha")]));
    expect(boxes).toHaveLength(1);
  }, 60_000);

  it("keeps two songs on the same page — no second sheet", async () => {
    const { boxes } = await render(lineup([song("Alpha"), song("Beta")]));
    expect(boxes).toHaveLength(1);
  }, 60_000);

  it("stays one page at fifty songs", async () => {
    const many = Array.from({ length: 50 }, (_, i) => song(`Song ${i + 1}`));
    const { boxes } = await render(lineup(many));
    expect(boxes).toHaveLength(1);
  }, 180_000);

  it("holds the page width constant regardless of song count", async () => {
    const one = await render(lineup([song("Alpha")]));
    const ten = await render(
      lineup(Array.from({ length: 10 }, (_, i) => song(`Song ${i}`))),
    );
    expect(one.boxes[0].width).toBeCloseTo(PAGE_WIDTH, 1);
    expect(ten.boxes[0].width).toBeCloseTo(PAGE_WIDTH, 1);
  }, 120_000);

  it("grows in height as songs are added", async () => {
    const one = await render(lineup([song("Alpha")]));
    const three = await render(
      lineup([song("Alpha"), song("Beta"), song("Gamma")]),
    );
    expect(three.boxes[0].height).toBeGreaterThan(one.boxes[0].height * 2);
  }, 120_000);

  it("a longer song yields a taller page than a short one", async () => {
    const short = await render(lineup([song("Short", 2, 2)]));
    const long = await render(lineup([song("Long", 8, 8)]));
    expect(long.boxes[0].height).toBeGreaterThan(short.boxes[0].height);
  }, 120_000);

  it("adds height for the LED BY line, and stays one page", async () => {
    const songs = [song("Alpha"), song("Beta"), song("Gamma")];
    const without = await render(lineup(songs));
    const led = await render(lineup(songs, "John"));

    expect(led.boxes).toHaveLength(1);
    // The leader gets its own line, so the page must grow to make room for it.
    expect(led.boxes[0].height).toBeGreaterThan(without.boxes[0].height);
  }, 120_000);

  it("ignores a whitespace-only leader", async () => {
    const songs = [song("Alpha")];
    const blank = await render(lineup(songs, ""));
    const spaces = await render(lineup(songs, "   "));
    expect(spaces.boxes[0].height).toBe(blank.boxes[0].height);
  }, 120_000);
});
