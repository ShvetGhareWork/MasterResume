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
  fileName = "SHVET_GHARE_Resume.pdf",
}: PdfPreviewClientProps) {
  const [maxBullets, setMaxBullets] = useState<number>(14);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <label
            htmlFor="max-bullets"
            className="text-xs font-medium text-slate-700 sm:text-sm"
          >
            Max Bullets (1-page budget):
          </label>
          <input
            id="max-bullets"
            type="number"
            min={4}
            max={20}
            value={maxBullets}
            onChange={(e) => setMaxBullets(Number(e.target.value) || 14)}
            className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-900 tabular-nums focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        <PDFDownloadLink
          document={<ResumePdf resume={resume} maxBullets={maxBullets} />}
          fileName={fileName}
          className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-600 sm:text-sm"
        >
          {({ loading }) => (loading ? "Preparing PDF..." : `Download ${fileName}`)}
        </PDFDownloadLink>
      </div>

      <div className="h-[580px] sm:h-[720px] lg:h-[80vh] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-xs">
        <PDFViewer width="100%" height="100%" showToolbar={true}>
          <ResumePdf resume={resume} maxBullets={maxBullets} />
        </PDFViewer>
      </div>
    </div>
  );
}
