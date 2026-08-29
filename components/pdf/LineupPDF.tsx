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
 */

const A4_WIDTH = 595.28; // pt — fixed. Only the height grows.

/**
 * Layout constants used to size the page. These MUST stay in sync with the
 * stylesheet below — if you change a font size, padding or margin there,
 * change it here too or the computed height drifts.
 */
const PAD = 32; // page padding, each side
const HEADER_H = 26; // lineup header bar + its bottom margin
const LEADER_BLOCK_H = 28; // the "LED BY …" line, only when a leader is set
const TITLE_SIZE = 20; // song title
const TITLE_LINE_H = TITLE_SIZE * 1.2;
/** index + artist + the row's bottom margin, WITHOUT the title lines. */
const TITLE_BLOCK_BASE = 45;
/** TIME + KEY side by side; the title row can never be shorter than these. */
const BADGES_H = 39;
/**
 * Width reserved for the badges + the gap beside them. Deliberately larger than
 * they actually measure (~96pt) so titleBlockHeight predicts a wrap a character
 * or two EARLY. Erring early adds a few points of white space; erring late
 * pushes the last song onto a second page.
 */
const BADGES_W = 130;
/**
 * Courier advances 0.6em per character, so this is exact rather than a guess.
 * A long title wraps, and an unmeasured extra line spills onto a second page.
 */
const TITLE_CHARS_PER_LINE = Math.floor(
  (A4_WIDTH - PAD * 2 - BADGES_W) / (TITLE_SIZE * 0.6),
);
const SECTION_LABEL_H = 16; // section name (9pt) + its margin
const ROW_H = 17.25; // chord row: fontSize 11.5 * lineHeight 1.5
const SECTION_GAP = 12; // section marginBottom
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
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  // flex:1 makes a long title WRAP at the badges instead of running under them.
  titleText: { flex: 1, paddingRight: 20 },
  index: { fontSize: 8, color: "#9db3bf", marginBottom: 3, letterSpacing: 1.2 },
  title: { fontSize: TITLE_SIZE, fontFamily: "Courier-Bold", color: "#0a0f14" },
  artist: { fontSize: 9, color: "#5c7787", marginTop: 5, letterSpacing: 1.1 },
  badges: { flexDirection: "row", gap: 7, flexShrink: 0 },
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

  columns: { flexDirection: "row", gap: 22 },
  column: { flex: 1 },
  section: { marginBottom: SECTION_GAP },
  sectionName: {
    fontSize: 9,
    fontFamily: "Courier-Bold",
    color: "#4a7085",
    letterSpacing: 1.6,
    marginBottom: 5,
  },
  // Darker and heavier than the section name it sits beside: this is the one
  // label a player has to catch mid-song, at volume, from a stand.
  keyChange: {
    fontSize: 9,
    fontFamily: "Courier-Bold",
    color: "#1d6a94",
    letterSpacing: 1.6,
  },
  row: { fontSize: 11.5, color: "#12222b", lineHeight: 1.5 },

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

function columnHeight(sections: Section[]): number {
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
/** Long titles wrap; the row is also never shorter than the TIME/KEY boxes. */
function titleBlockHeight(title: string): number {
  const lines = Math.max(1, Math.ceil(title.length / TITLE_CHARS_PER_LINE));
  return Math.max(TITLE_BLOCK_BASE + lines * TITLE_LINE_H, BADGES_H + 16);
}

function documentHeight(blocks: Block[], hasLeader: boolean): number {
  const body = blocks.reduce(
    (h, b) =>
      h +
      titleBlockHeight(b.title) +
      Math.max(columnHeight(b.left), columnHeight(b.right)) +
      SONG_GAP,
    0,
  );
  const total =
    PAD * 2 + HEADER_H + (hasLeader ? LEADER_BLOCK_H : 0) + body + FOOTER_H;
  return Math.max(MIN_HEIGHT, Math.ceil(total * 1.04) + 24);
}

function Column({ sections }: { sections: Section[] }) {
  return (
    <View style={s.column}>
      {sections.map((section, i) => (
        <View key={i} style={s.section} wrap={false}>
          {section.name !== "" && (
            <Text style={s.sectionName}>
              {section.name.toUpperCase()}
              {section.keyChange && (
                <Text style={s.keyChange}>
                  {`  ▸ KEY CHANGE · ${section.keyChange}`}
                </Text>
              )}
            </Text>
          )}
          {section.rows.map((row, j) => (
            <Text key={j} style={s.row}>
              {row || " "}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

export default function LineupPDF({ lineup }: { lineup: Lineup }) {
  const dated = formatLineupDate(lineup.date);

  const blocks = buildBlocks(lineup);
  const leader = (lineup.leader ?? "").trim();
  const height = documentHeight(blocks, leader !== "");
  const count = blocks.length;

  return (
    <Document title={lineup.name} author="Worship Note Mark II">
      <Page size={[A4_WIDTH, height]} style={s.page}>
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
            <View style={s.titleRow}>
              <View style={s.titleText}>
                <Text style={s.index}>
                  {String(i + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
                </Text>
                <Text style={s.title}>{b.title}</Text>
                <Text style={s.artist}>{(b.artist || "—").toUpperCase()}</Text>
              </View>
              <View style={s.badges}>
                <View style={s.timeBox}>
                  <Text style={s.keyLabel}>TIME</Text>
                  <Text style={s.timeValue}>{b.timeSignature}</Text>
                </View>
                <View style={s.keyBox}>
                  <Text style={s.keyLabel}>KEY</Text>
                  <Text style={s.keyValue}>{b.key}</Text>
                </View>
              </View>
            </View>

            <View style={s.columns}>
              <Column sections={b.left} />
              <Column sections={b.right} />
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
