"use client";

import dynamic from "next/dynamic";
import masterData from "@/data/master-resume.json";
import { MasterResumeSchema } from "@/lib/schema";

const PdfPreviewClient = dynamic(() => import("@/components/PdfPreviewClient"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[82vh] items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-sm text-zinc-500">
      Loading PDF preview...
    </div>
  ),
});

export default function PreviewPage() {
  const resume = MasterResumeSchema.parse(masterData);

  return (
    <main className="mx-auto min-h-screen max-w-6xl bg-zinc-50 px-6 py-8">
      <div className="mb-6 flex items-baseline justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Resume PDF Preview
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Static ATS-friendly single-page template rendered from{" "}
            <code className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs">
              data/master-resume.json
            </code>
          </p>
        </div>
      </div>

      <PdfPreviewClient resume={resume} fileName="SHVET_GHARE_Resume.pdf" />
    </main>
  );
}
