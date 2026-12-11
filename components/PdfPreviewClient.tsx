"use client";

import React, { useState } from "react";
import { PDFViewer, PDFDownloadLink } from "@react-pdf/renderer";
import { ResumePdf } from "@/components/ResumePdf";
import type { MasterResume } from "@/lib/schema";

interface PdfPreviewClientProps {
  resume: MasterResume;
  fileName?: string;
}

export default function PdfPreviewClient({
  resume,
  fileName = "Shvet_Ghare_Resume.pdf",
}: PdfPreviewClientProps) {
  const [maxBullets, setMaxBullets] = useState<number>(14);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <label htmlFor="max-bullets" className="text-sm font-medium text-zinc-700">
            Max Bullets (1-page budget):
          </label>
          <input
            id="max-bullets"
            type="number"
            min={4}
            max={20}
            value={maxBullets}
            onChange={(e) => setMaxBullets(Number(e.target.value) || 14)}
            className="w-20 rounded-md border border-zinc-300 px-2.5 py-1.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
          />
        </div>

        <PDFDownloadLink
          document={<ResumePdf resume={resume} maxBullets={maxBullets} />}
          fileName={fileName}
          className="inline-flex items-center justify-center rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700"
        >
          {({ loading }) => (loading ? "Preparing PDF..." : `Download ${fileName}`)}
        </PDFDownloadLink>
      </div>

      <div className="h-[82vh] w-full overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 shadow-sm">
        <PDFViewer width="100%" height="100%" showToolbar={true}>
          <ResumePdf resume={resume} maxBullets={maxBullets} />
        </PDFViewer>
      </div>
    </div>
  );
}
