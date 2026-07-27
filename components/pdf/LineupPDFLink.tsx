"use client";

import { PDFDownloadLink } from "@react-pdf/renderer";
import LineupPDF from "@/components/pdf/LineupPDF";
import type { Lineup } from "@/lib/types";

const slug = (name: string) =>
  name.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "lineup";

export default function LineupPDFLink({ lineup }: { lineup: Lineup }) {
  return (
    <PDFDownloadLink
      document={<LineupPDF lineup={lineup} />}
      fileName={`${slug(lineup.name)}.pdf`}
      className="bp-btn"
    >
      {({ loading }) => (loading ? "BUILDING PDF…" : "EXPORT PDF")}
    </PDFDownloadLink>
  );
}
