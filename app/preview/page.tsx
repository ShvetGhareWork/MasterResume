"use client";

import dynamic from "next/dynamic";
import Navbar from "@/components/Navbar";
import masterData from "@/data/master-resume.json";
import { MasterResumeSchema } from "@/lib/schema";

const PdfPreviewClient = dynamic(() => import("@/components/PdfPreviewClient"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[580px] sm:h-[720px] lg:h-[80vh] items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
      Loading PDF preview...
    </div>
  ),
});

export default function PreviewPage() {
  const resume = MasterResumeSchema.parse(masterData);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        <div className="mb-5">
          <h1 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
            Static Resume PDF Preview
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Single-page ATS template rendered directly from{" "}
            <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
              data/master-resume.json
            </code>
          </p>
        </div>

        <PdfPreviewClient resume={resume} fileName="SHVET_GHARE_Resume.pdf" />
      </main>
    </div>
  );
}
