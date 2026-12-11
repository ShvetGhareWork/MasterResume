import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ResAgent — AI Resume Tailoring Studio",
  description:
    "Truthful, ATS-friendly resume tailoring and cover letter generation powered by Groq.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900 font-sans selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
