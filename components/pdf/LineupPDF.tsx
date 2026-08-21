import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import {
  buildBlocks,
  formatLineupDate,
  type Block,
} from "@/lib/lineupLayout";
import type { Lineup, Section } from "@/lib/types";

/**
 * The single source of truth for BOTH exports. The PNG button renders this same
 * document and rasterises it with pdf.js (components/png/LineupPNGLink.tsx), so
 * any change here shows up in the image automatically — there is no second copy
 * of the design to keep in sync.
 *
 * SINGLE COLUMN, on purpose. Two columns halved the chord size and the team had
 * to rotate their phones to read it. One column at a larger size reads upright
 * in portrait; the page just gets taller, which costs nothing here because the
 * height is computed from the content anyway.
 */

/*
 * Deliberately narrow — roughly half A4. The page is read on a phone held
 * upright and the browser zooms it to fit, so a narrower sheet makes the same
 * 13pt chords render physically larger on screen. Height still grows with the
 * content, so nothing is lost by being narrow.
 *
 * Trade-off: about 32 monospace characters fit per row. Chord rows here run
 * 16-21, so there is headroom — but a very long run would wrap and lose its
 * column alignment. Widen PAGE_WIDTH or drop the row size if that ever happens.
 */
const PAGE_WIDTH = 294; // pt — deliberately narrow; see the note above

/**
 * Layout constants used to size the page. These MUST stay in sync with the
 * stylesheet below — if you change a font size, padding or margin there,
 * change it here too or the computed height drifts.
 */
const PAD = 20; // page padding, each side
const HEADER_H = 26; // lineup header bar + its bottom margin
const LEADER_BLOCK_H = 28; // the "LED BY …" line, only when a leader is set
const TITLE_SIZE = 16; // song title — small enough not to wrap at this width
const TITLE_LINE_H = TITLE_SIZE * 1.2;
/** index + artist + key/time boxes + margins, WITHOUT the title lines. */
const TITLE_BLOCK_BASE = 94;
/** Courier advances 0.6em per character, so this is exact rather than a guess. */
const TITLE_CHARS_PER_LINE = Math.floor(
  (PAGE_WIDTH - PAD * 2) / (TITLE_SIZE * 0.6),
);
const SECTION_LABEL_H = 16; // section name + its margin
const ROW_H = 19.5; // chord row: fontSize 13 * lineHeight 1.5
const SECTION_GAP = 14; // section marginBottom
const SONG_GAP = 30; // separator rule + spacing between songs
const FOOTER_H = 26;
const MIN_HEIGHT = 300;

// Courier ships with react-pdf and is truly monospaced, so chord columns hold.
const s = StyleSheet.create({
  page: { padding: PAD, fontFamily: "Courier", backgroundColor: "#ffffff" },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    borderBottomWidth: 1,
    borderBottomColor: "#1e3540",
    paddingBottom: 8,
    marginBottom: 17,
  },
  setLabel: { fontSize: 8, color: "#5c7787", letterSpacing: 1.4 },
  rev: { fontSize: 7, color: "#8fa6b2", letterSpacing: 1.2 },

  // Own line beneath the header bar — clearly above the 8pt header labels,
  // clearly below the 20pt song titles so it doesn't read as a song.
  leaderLine: {
    fontSize: 12,
    fontFamily: "Courier-Bold",
    color: "#1c5670",
    letterSpacing: 1,
    marginBottom: 12,
  },

  song: { marginBottom: SONG_GAP },
  songDivider: {
    borderTopWidth: 1,
    borderTopColor: "#dfe7ec",
    marginBottom: SONG_GAP - 12,
    marginTop: -12,
  },

  // Stacked, not split: index / title / artist / key + time, then the chords.
  titleBlock: { marginBottom: 16 },
  index: { fontSize: 8, color: "#9db3bf", marginBottom: 3, letterSpacing: 1.2 },
  title: { fontSize: TITLE_SIZE, fontFamily: "Courier-Bold", color: "#0a0f14" },
  artist: { fontSize: 9, color: "#5c7787", marginTop: 5, letterSpacing: 1.1 },

  badges: { flexDirection: "row", gap: 7, marginTop: 10 },
  keyBox: {
    borderWidth: 1,
    borderColor: "#3d6b82",
    borderStyle: "dashed",
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  timeBox: {
    borderWidth: 1,
    borderColor: "#c3d3dc",
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  keyLabel: { fontSize: 6, color: "#5c7787", letterSpacing: 1.2 },
  keyValue: {
    fontSize: 15,
    fontFamily: "Courier-Bold",
    color: "#1c5670",
    marginTop: 2,
    textAlign: "center",
  },
  timeValue: {
    fontSize: 13,
    fontFamily: "Courier-Bold",
    color: "#44606d",
    marginTop: 2,
    textAlign: "center",
  },

  section: { marginBottom: SECTION_GAP },
  sectionName: {
    fontSize: 9,
    fontFamily: "Courier-Bold",
    color: "#4a7085",
    letterSpacing: 1.6,
    marginBottom: 5,
  },
  row: { fontSize: 13, color: "#12222b", lineHeight: 1.5 },

  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#dfe7ec",
    paddingTop: 8,
  },
  footer2: {
    flexDirection: "row",
    justifyContent: "center",
    paddingTop: 8,
  },
  footerText: { fontSize: 7, color: "#4a7085", letterSpacing: 1 },
  footerText2: { fontSize: 7, color: "#000000", letterSpacing: 1 },
});

function chartHeight(sections: Section[]): number {
  return sections.reduce(
    (h, sec) =>
      h +
      (sec.name ? SECTION_LABEL_H : 0) +
      sec.rows.length * ROW_H +
      SECTION_GAP,
    0,
  );
}

/**
 * One continuous page whose height is derived from the content, so a lineup is
 * never split across sheets. react-pdf cannot auto-size a page, so we measure.
 * Deliberately rounds up: overshooting adds white space at the bottom, whereas
 * undershooting would spill onto a second page.
 */
/** A long title wraps at this width, and an unmeasured extra line spills the page. */
function titleBlockHeight(title: string): number {
  const lines = Math.max(1, Math.ceil(title.length / TITLE_CHARS_PER_LINE));
  return TITLE_BLOCK_BASE + lines * TITLE_LINE_H;
}

function documentHeight(blocks: Block[], hasLeader: boolean): number {
  const body = blocks.reduce(
    (h, b) => h + titleBlockHeight(b.title) + chartHeight(b.sections) + SONG_GAP,
    0,
  );
  const total =
    PAD * 2 + HEADER_H + (hasLeader ? LEADER_BLOCK_H : 0) + body + FOOTER_H;
  return Math.max(MIN_HEIGHT, Math.ceil(total * 1.04) + 24);
}

export default function LineupPDF({ lineup }: { lineup: Lineup }) {
  const dated = formatLineupDate(lineup.date);

  const blocks = buildBlocks(lineup);
  const leader = (lineup.leader ?? "").trim();
  const height = documentHeight(blocks, leader !== "");
  const count = blocks.length;

  return (
    <Document title={lineup.name} author="Worship Note Mark I">
      <Page size={[PAGE_WIDTH, height]} style={s.page}>
        <View style={s.headerRow}>
          <Text style={s.setLabel}>
            {lineup.name.toUpperCase()} · {dated.toUpperCase()}
          </Text>
          <Text style={s.rev}>REV. MK-I</Text>
        </View>

        {leader !== "" && (
          <Text style={s.leaderLine}>LED BY {leader.toUpperCase()}</Text>
        )}

        {blocks.map((b, i) => (
          <View key={i} style={s.song}>
            {i > 0 && <View style={s.songDivider} />}

            <View style={s.titleBlock}>
              <Text style={s.index}>
                {String(i + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
              </Text>
              <Text style={s.title}>{b.title}</Text>
              <Text style={s.artist}>{(b.artist || "—").toUpperCase()}</Text>
              <View style={s.badges}>
                <View style={s.keyBox}>
                  <Text style={s.keyLabel}>KEY</Text>
                  <Text style={s.keyValue}>{b.key}</Text>
                </View>
                <View style={s.timeBox}>
                  <Text style={s.keyLabel}>TIME</Text>
                  <Text style={s.timeValue}>{b.timeSignature}</Text>
                </View>
              </View>
            </View>

            <View>
              {b.sections.map((section, j) => (
                <View key={j} style={s.section} wrap={false}>
                  {section.name !== "" && (
                    <Text style={s.sectionName}>
                      {section.name.toUpperCase()}
                    </Text>
                  )}
                  {section.rows.map((row, k) => (
                    <Text key={k} style={s.row}>
                      {row || " "}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          </View>
        ))}

        <View style={s.footer}>
          <Text style={s.footerText}>
            {count} SONG{count === 1 ? "" : "S"}
          </Text>
          <Text style={s.footerText}>WORSHIP_NOTE</Text>
        </View>

        <View style={s.footer2}>
          <Text style={s.footerText2}>Developed by John Christian Narbaja</Text>
        </View>
      </Page>
    </Document>
  );
}
