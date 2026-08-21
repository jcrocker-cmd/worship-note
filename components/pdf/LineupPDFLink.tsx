"use client";

import { PDFDownloadLink } from "@react-pdf/renderer";
import LineupPDF from "@/components/pdf/LineupPDF";
import { lineupFileName } from "@/lib/lineupLayout";
import type { Lineup } from "@/lib/types";

export default function LineupPDFLink({ lineup }: { lineup: Lineup }) {
  return (
    <PDFDownloadLink
      document={<LineupPDF lineup={lineup} />}
      fileName={`${lineupFileName(lineup.name, lineup.leader ?? "", lineup.date)}.pdf`}
      className="bp-btn"
    >
      {({ loading }) => (loading ? "BUILDING PDF…" : "EXPORT PDF")}
    </PDFDownloadLink>
  );
}
