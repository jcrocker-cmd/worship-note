import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { transposeSections } from "@/lib/chords";
import type { Lineup, Section } from "@/lib/types";

const A4_WIDTH = 595.28; // pt — fixed. Only the height grows.

/**
 * Layout constants used to size the page. These MUST stay in sync with the
 * stylesheet below — if you change a font size, padding or margin there,
 * change it here too or the computed height drifts.
 */
const PAD = 32; // page padding, each side
const HEADER_H = 26; // lineup header bar + its bottom margin
const LEADER_BLOCK_H = 28; // the "LED BY …" line, only when a leader is set
const TITLE_BLOCK_H = 72; // index + title + artist + key/time boxes + margins
const SECTION_LABEL_H = 13; // section name + its margin
const ROW_H = 14.25; // chord row: fontSize 9.5 * lineHeight 1.5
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
  index: { fontSize: 8, color: "#9db3bf", marginBottom: 3, letterSpacing: 1.2 },
  title: { fontSize: 20, fontFamily: "Courier-Bold", color: "#0a0f14" },
  artist: { fontSize: 9, color: "#5c7787", marginTop: 5, letterSpacing: 1.1 },
  badges: { flexDirection: "row", gap: 7 },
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
    fontSize: 7.5,
    fontFamily: "Courier-Bold",
    color: "#4a7085",
    letterSpacing: 1.6,
    marginBottom: 4,
  },
  row: { fontSize: 9.5, color: "#12222b", lineHeight: 1.5 },

  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#dfe7ec",
    paddingTop: 8,
  },
  footerText: { fontSize: 7, color: "#8fa6b2", letterSpacing: 1 },
});

/**
 * Split sections across two columns by estimated height, keeping every section
 * whole — a section never breaks across the column gap.
 */
function splitColumns(sections: Section[]): [Section[], Section[]] {
  const weight = (sec: Section) => sec.rows.length + 2; // +2 for the label and gap
  const total = sections.reduce((n, sec) => n + weight(sec), 0);
  const half = total / 2;

  const left: Section[] = [];
  const right: Section[] = [];
  let used = 0;

  for (const sec of sections) {
    const w = weight(sec);
    if (left.length === 0 || used + w / 2 <= half) {
      left.push(sec);
      used += w;
    } else {
      right.push(sec);
    }
  }

  return [left, right];
}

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

interface Block {
  key: string;
  title: string;
  artist: string;
  timeSignature: string;
  left: Section[];
  right: Section[];
}

function buildBlocks(lineup: Lineup): Block[] {
  return lineup.entries.map((entry) => {
    const key = entry.key || entry.song.originalKey;
    const [left, right] = splitColumns(
      transposeSections(entry.song.sections, entry.song.originalKey, key),
    );
    return {
      key,
      title: entry.song.title,
      artist: entry.song.artist,
      timeSignature: entry.song.timeSignature || "4/4",
      left,
      right,
    };
  });
}

/**
 * One continuous page whose height is derived from the content, so a lineup is
 * never split across sheets. react-pdf cannot auto-size a page, so we measure.
 * Deliberately rounds up: overshooting adds white space at the bottom, whereas
 * undershooting would spill onto a second page.
 */
function documentHeight(blocks: Block[], hasLeader: boolean): number {
  const body = blocks.reduce(
    (h, b) =>
      h + TITLE_BLOCK_H + Math.max(columnHeight(b.left), columnHeight(b.right)) + SONG_GAP,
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
            <Text style={s.sectionName}>{section.name.toUpperCase()}</Text>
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
  const dated = new Date(lineup.date).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const blocks = buildBlocks(lineup);
  const leader = (lineup.leader ?? "").trim();
  const height = documentHeight(blocks, leader !== "");
  const count = blocks.length;

  return (
    <Document title={lineup.name} author="Worship Note Mark I">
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
              <View>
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
      </Page>
    </Document>
  );
}
