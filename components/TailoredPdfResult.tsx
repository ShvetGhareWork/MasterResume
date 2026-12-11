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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Single-Page ATS PDF
          </h3>
          <p className="text-xs text-slate-500">
            Standard serif typography, zero tables/icons, ATS-safe ordering
          </p>
        </div>

        <PDFDownloadLink
          document={<ResumePdf resume={resume} maxBullets={14} />}
          fileName={fileName}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-600"
        >
          {({ loading }) => (
            <>
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" x2="12" y1="15" y2="3" />
              </svg>
              <span>{loading ? "Preparing PDF..." : `Download ${fileName}`}</span>
            </>
          )}
        </PDFDownloadLink>
      </div>

      <div className="h-[520px] sm:h-[640px] lg:h-[720px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-inner">
        <PDFViewer width="100%" height="100%" showToolbar={true}>
          <ResumePdf resume={resume} maxBullets={14} />
        </PDFViewer>
      </div>
    </div>
  );
}
