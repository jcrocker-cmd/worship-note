# Worship Note Mark I — Design

**Date:** 2026-07-27
**Status:** Approved (Section 1 explicitly; Sections 2–3 delegated to implementer)

## Goal

Pivot Worship Note from a lyrics-and-chords editor to a **chords-only** chart library with
**lineups** (setlists). Save many songs; later assemble a lineup, override the key per song,
and export the whole set as a two-column PDF. Complete visual redesign.

## Decisions

| Decision | Choice |
|---|---|
| Chart model | Sections with chord rows |
| PDF layout | One song per page, two columns inside |
| lrclib search | Dropped — title/artist typed by hand |
| Visual direction | Schematic Blueprint, variant C2 (grid on chrome, chart on flat inset panel) |
| Product name | Worship Note **Mark I** |
| Build approach | Clean rebuild — delete lyrics-era code outright |

## Assumptions

- **Single user, no auth.** Sharing happens by handing out the exported PDF.
- **No migration.** The cluster was *paused*, not terminated — the NXDOMAIN on
  `johnnote-cluster.fm89mnh.mongodb.net` was a side effect of the pause, and three
  lyrics-model songs from 2026-01-24 did survive. They held 5 chord rows between them and
  no section markers, so there was nothing worth converting; they were dumped to
  `backups/legacy-songs-2026-07-27.json` and deleted on the owner's instruction.
  The collection now starts empty.
- **Capo is out of scope.**
- A lineup never mutates the song it references.

---

## Section 1 — Data model + transposition engine

### Collections

```ts
// models/Song.ts
{
  title:       String,   // required
  artist:      String,
  originalKey: String,   // required — "G", "Bb", "F#"
  sections: [{
    name: String,        // "Intro", "Verse 1", "Chorus"
    rows: [String],      // ["A    E    F#m   D", "A    E    D     D"]
  }],
  timestamps: true
}

// models/Lineup.ts
{
  name: String,
  date: Date,
  entries: [{
    song: { type: ObjectId, ref: "Song", required: true },
    key:  String,        // target key for THIS lineup only
  }],
  timestamps: true
}
```

A chord row is a plain string typed into a monospace field. Fastest entry; round-trips
through transposition without a structured parser to fight.

### `lib/chords.ts` — pure, no React, no Mongo

```ts
parseChord(token)                  // "F#m7/A#" → {root, quality, bass}
intervalBetween(fromKey, toKey)    // "G" → "A" = 2
transposeToken(token, semi, flat)
transposeRow(row, semi, flat)      // alignment preserved
KEYS                               // 12 keys for the dropdown
```

**Enharmonic spelling.** Sharp keys (G D A E B F#) render `A#`; flat keys (F Bb Eb Ab Db Gb)
render `Bb`. A pitch-class table keyed on the *target* key drives this. Pragmatic 95% rule —
fully correct notation would need degree-aware math (`Cb` in Gb); no worship band needs it.

**Column alignment.** Rows are space-aligned. `A` → `Bb` grows a character and shifts the
row. `transposeRow` records each token's start column and rebuilds at the same columns,
pushing right only on genuine collision. Without this, charts drift on every transpose.

**Unparseable tokens pass through untouched** — `N.C.`, `x4`, `(hold)` survive.

Tested first (pure logic, invisible failures): slash chords, `F#m7b5`, `Asus4`, wraparound
(`B` +2 → `C#`), flat-key spelling, alignment preservation, passthrough.

---

## Section 2 — Routes, pages, components

### API

| Route | Methods |
|---|---|
| `/api/songs` | GET (list), POST (create) |
| `/api/songs/[id]` | GET, PUT, DELETE |
| `/api/lineups` | GET (list), POST (create) |
| `/api/lineups/[id]` | GET (populated), PUT, DELETE |

Error handling reuses the existing `lib/apiError.ts`: Mongoose `ValidationError` /
`CastError` → 400, missing document → 404, everything else → 500. Success bodies are
`{ ok: true, ... }`; failures `{ ok: false, error }`.

### Pages

| Path | Purpose |
|---|---|
| `/` | Song library — list, search-by-title filter, new song |
| `/songs/[id]` | Chord chart editor — title/artist/key, sections, live transpose |
| `/lineups` | Lineup list |
| `/lineups/[id]` | Lineup builder — add/reorder/remove songs, per-song key, export PDF |

### Components

- `components/chart/SectionEditor.tsx` — one section: name + rows textarea
- `components/chart/ChartView.tsx` — read-only two-column chart render
- `components/KeySelector.tsx` — key dropdown + ±semitone nudge, one `targetKey` value
- `components/pdf/LineupPDF.tsx` — the export document

Deleted: `SearchBar.tsx`, `SongList.tsx`, `components/types/song.ts`, the old `SongPDF.tsx`,
`app/api/lyrics/`, `app/api/search/`, the old `app/editor/` page.

---

## Section 3 — Design system, PDF, verification

### Blueprint C2 tokens

Defined once as CSS custom properties in `app/globals.css`, consumed everywhere.

```
--bp-bg        #0a0f14   page
--bp-panel     #070c10   chart inset panel (flat — no grid)
--bp-line      rgba(96,165,205,.30)   borders
--bp-grid      rgba(96,165,205,.07)   22px lattice, chrome only
--bp-accent    #9CCBE4   primary cyan
--bp-text      #dff0f8   headings
--bp-chord     #cfe6f2   chord rows
--bp-muted     #5c7787   secondary
--bp-section   #6f9bb5   section labels
```

IBM Plex Mono throughout. Grid on page background and chrome; chart rows sit on the flat
`--bp-panel` inset so chords never fight the lattice. Key callout is a dashed border.
Header reads `WORSHIP_NOTE` / `REV. MK-I`.

### PDF

`@react-pdf/renderer`, A4, one `<Page>` per lineup entry. Header carries title, artist and
the lineup's key for that song. Body is two columns; sections flow down the left column then
the right, splitting between columns only between sections, never mid-section. Courier
(built into react-pdf) keeps chord alignment true.

Transposition happens before render — the PDF receives already-transposed rows, so
`lib/chords.ts` stays the single source of truth.

### Verification

- `vitest` for `lib/chords.ts` (new dev dependency — the project has no test runner today)
- `tsc --noEmit`, `eslint`, `next build` all clean
- Dev smoke test of every page and API route
