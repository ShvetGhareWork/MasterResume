"use client";

import React from "react";
import { PDFViewer, PDFDownloadLink } from "@react-pdf/renderer";
import { ResumePdf } from "@/components/ResumePdf";
import type { MasterResume } from "@/lib/schema";

interface TailoredPdfResultProps {
  resume: MasterResume;
  fileName: string;
}

export default function TailoredPdfResult({
  resume,
  fileName,
}: TailoredPdfResultProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-zinc-900">Tailored PDF Preview</h3>
        <PDFDownloadLink
          document={<ResumePdf resume={resume} maxBullets={14} />}
          fileName={fileName}
          className="inline-flex items-center justify-center rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-700"
        >
          {({ loading }) => (loading ? "Preparing PDF..." : `Download ${fileName}`)}
        </PDFDownloadLink>
      </div>

      <div className="h-[680px] w-full overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100">
        <PDFViewer width="100%" height="100%" showToolbar={true}>
          <ResumePdf resume={resume} maxBullets={14} />
        </PDFViewer>
      </div>
    </div>
  );
}
