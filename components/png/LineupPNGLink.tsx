"use client";

import { useState } from "react";
import { pdf } from "@react-pdf/renderer";
import LineupPDF from "@/components/pdf/LineupPDF";
import { lineupFileName } from "@/lib/lineupLayout";
import { errorMessage } from "@/lib/errors";
import type { Lineup } from "@/lib/types";

// Browsers cap canvas dimensions (Chrome ~16384px). A long set would blow past
// that at 2x, so the scale is reduced rather than failing the export.
const MAX_CANVAS_PX = 15000;
const PREFERRED_SCALE = 2;

/**
 * Exports the PNG by rendering the *actual PDF* and rasterising it, rather than
 * re-drawing the design in HTML. That makes the image identical to the PDF by
 * construction — change LineupPDF and the PNG follows with no second copy to
 * keep in sync.
 */
export default function LineupPNGLink({ lineup }: { lineup: Lineup }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      // 1. Build the same document the EXPORT PDF button produces.
      const blob = await pdf(<LineupPDF lineup={lineup} />).toBlob();
      const data = new Uint8Array(await blob.arrayBuffer());

      // 2. Rasterise it. Imported on click so neither library is in the
      //    initial page bundle.
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();

      // Keep the loading task — destroy() lives on it, not on the document,
      // and it is what tears the worker down.
      const task = pdfjs.getDocument({ data });
      const doc = await task.promise;
      try {
        // The lineup is always a single tall page.
        const page = await doc.getPage(1);
        const unscaled = page.getViewport({ scale: 1 });
        const scale = Math.min(
          PREFERRED_SCALE,
          Math.max(
            1,
            MAX_CANVAS_PX / Math.max(unscaled.width, unscaled.height),
          ),
        );
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas is unavailable in this browser");
        // PDFs have no background of their own; without this the PNG is transparent.
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, viewport }).promise;

        const png = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/png"),
        );
        if (!png) throw new Error("Could not build the image");

        const url = URL.createObjectURL(png);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${lineupFileName(lineup.name, lineup.leader ?? "", lineup.date)}.png`;
        a.click();
        URL.revokeObjectURL(url);
      } finally {
        await task.destroy();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button className="bp-btn" onClick={download} disabled={busy}>
        {busy ? "BUILDING PNG…" : "EXPORT PNG"}
      </button>
      {error && (
        <span className="text-bp-danger self-center text-[11px]">{error}</span>
      )}
    </>
  );
}
