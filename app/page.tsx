"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Navbar from "@/components/Navbar";
import type { AgentLogEntry, TailorResponse } from "@/lib/schema";

const TailoredPdfResult = dynamic(() => import("@/components/TailoredPdfResult"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] sm:h-[640px] lg:h-[720px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500">
      Rendering PDF preview...
    </div>
  ),
});

const HISTORY_STORAGE_KEY = "resagent_history_v1";

interface HistoryEntry {
  id: string;
  company: string;
  roleTitle: string;
  score: number;
  createdAt: string;
  result: TailorResponse;
}

function sanitizeFileSegment(value: string): string {
  return (
    value
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "Resume"
  );
}

function buildPdfFileName(result: TailorResponse): string {
  const name = sanitizeFileSegment(result.tailoredResume.basics.name);
  const company = sanitizeFileSegment(result.analysis.company);
  const role = sanitizeFileSegment(result.analysis.roleTitle);
  return `${name}_${company}_${role}.pdf`;
}

function getScoreBadgeClasses(score: number): string {
  if (score >= 75) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (score >= 55) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export default function HomePage() {
  const [jobUrl, setJobUrl] = useState("");
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [jobText, setJobText] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<AgentLogEntry[]>([]);
  const [result, setResult] = useState<TailorResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"pdf" | "cover" | "audit">("pdf");
  const [copiedCover, setCopiedCover] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as HistoryEntry[];
        if (Array.isArray(parsed)) {
          setHistory(parsed);
        }
      }
    } catch {
      // ignore corrupted localStorage
    }
  }, []);

  useEffect(() => {
    if (isRunning) {
      logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [logs, isRunning]);

  function saveToHistory(data: TailorResponse) {
    const entry: HistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      company: data.analysis.company,
      roleTitle: data.analysis.roleTitle,
      score: data.score.combinedScore,
      createdAt: new Date().toISOString(),
      result: data,
    };
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 20);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }

  function deleteHistoryItem(id: string) {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  async function handleFetchUrl() {
    if (!jobUrl.trim()) return;
    setIsFetchingUrl(true);
    setError(null);
    try {
      const res = await fetch("/api/fetch-job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: jobUrl.trim() }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || `Failed to fetch URL (${res.status})`);
      }
      setJobText(body.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch job URL.");
    } finally {
      setIsFetchingUrl(false);
    }
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!jobText.trim() || jobText.trim().length < 20) {
      setError("Please paste the job posting text (at least 20 characters).");
      return;
    }

    setIsRunning(true);
    setError(null);
    setLogs([]);
    setResult(null);
    setActiveTab("pdf");

    try {
      const res = await fetch("/api/tailor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobText,
          stream: true,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Request failed (${res.status})`);
      }

      if (!res.body) {
        throw new Error("No response stream received.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const msg = JSON.parse(trimmed) as
            | { type: "progress"; entry: AgentLogEntry }
            | { type: "result"; data: TailorResponse }
            | { type: "error"; error: string };

          if (msg.type === "progress") {
            setLogs((prev) => [...prev, msg.entry]);
          } else if (msg.type === "result") {
            setResult(msg.data);
            saveToHistory(msg.data);
          } else if (msg.type === "error") {
            throw new Error(msg.error);
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsRunning(false);
    }
  }

  function handleCopyCoverLetter() {
    if (!result?.coverLetter) return;
    const cl = result.coverLetter;
    const text = [cl.subject, "", cl.greeting, "", ...cl.paragraphs, "", cl.signoff].join(
      "\n"
    );
    navigator.clipboard.writeText(text).then(() => {
      setCopiedCover(true);
      setTimeout(() => setCopiedCover(false), 2000);
    });
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Input + Live Timeline + History */}
          <section className="flex flex-col gap-5 lg:col-span-5">
            <form
              onSubmit={handleGenerate}
              className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1 className="text-base font-semibold tracking-tight text-slate-900">
                    Target Job Posting
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Paste the full posting or fetch from a URL—company, role, and requirements are extracted automatically.
                  </p>
                </div>
                {jobText && (
                  <button
                    type="button"
                    onClick={() => {
                      setJobText("");
                      setJobUrl("");
                      setError(null);
                    }}
                    className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* URL Fetch */}
              <div className="flex gap-2">
                <input
                  type="url"
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  placeholder="https://company.com/careers/role (optional)"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                />
                <button
                  type="button"
                  onClick={handleFetchUrl}
                  disabled={isFetchingUrl || !jobUrl.trim()}
                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isFetchingUrl ? "Fetching..." : "Fetch URL"}
                </button>
              </div>

              {/* Job Textarea */}
              <div>
                <textarea
                  id="job-text"
                  rows={11}
                  value={jobText}
                  onChange={(e) => setJobText(e.target.value)}
                  placeholder="Paste the complete job description here (title, company, skills, responsibilities)..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                />
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Zero fabricated skills or metrics enforced</span>
                  <span className="tabular-nums">{jobText.length} chars</span>
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={isRunning}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isRunning && (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                )}
                <span>
                  {isRunning
                    ? "Tailoring Resume & Cover Letter..."
                    : "Generate Tailored Resume"}
                </span>
              </button>
            </form>

            {/* Live Progress Timeline */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Agent Progress
                </h2>
                {isRunning ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-600" />
                    Running
                  </span>
                ) : logs.length > 0 ? (
                  <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                    {logs.length} events
                  </span>
                ) : null}
              </div>

              {logs.length === 0 ? (
                <p className="text-xs leading-relaxed text-slate-400">
                  Steps will stream here in real time: Analyze → Select → Rewrite → Verify → Score → Cover Letter.
                </p>
              ) : (
                <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {logs.map((entry, idx) => {
                    const dotColor =
                      entry.status === "completed"
                        ? "bg-emerald-500"
                        : entry.status === "warning"
                        ? "bg-amber-500"
                        : entry.status === "error"
                        ? "bg-rose-500"
                        : "bg-indigo-500";

                    const badgeStyle =
                      entry.status === "completed"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                        : entry.status === "warning"
                        ? "bg-amber-50 text-amber-700 border-amber-200/80"
                        : entry.status === "error"
                        ? "bg-rose-50 text-rose-700 border-rose-200/80"
                        : "bg-indigo-50 text-indigo-700 border-indigo-200/80";

                    return (
                      <div
                        key={`${entry.timestamp}-${idx}`}
                        className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-xs"
                      >
                        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${badgeStyle}`}
                            >
                              {entry.step.replace("_", " ")}
                            </span>
                            {entry.attempt > 0 && (
                              <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                                Attempt {entry.attempt}
                              </span>
                            )}
                          </div>
                          <p className="leading-relaxed text-slate-700">{entry.message}</p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={logEndRef} />
                </div>
              )}
            </div>

            {/* Saved History */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Saved History
                </h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                  {history.length}
                </span>
              </div>

              {history.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Past tailored resumes are saved automatically in your browser.
                </p>
              ) : (
                <ul className="flex max-h-60 flex-col gap-2 overflow-y-auto pr-1">
                  {history.map((item) => (
                    <li
                      key={item.id}
                      className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 text-xs transition hover:border-indigo-200 hover:bg-indigo-50/30"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setResult(item.result);
                          setLogs(item.result.log);
                          setActiveTab("pdf");
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="block truncate font-semibold text-slate-900 group-hover:text-indigo-700">
                          {item.company} — {item.roleTitle}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-slate-500">
                          {new Date(item.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      </button>

                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${getScoreBadgeClasses(
                          item.score
                        )}`}
                      >
                        {item.score}
                      </span>

                      <button
                        type="button"
                        onClick={() => deleteHistoryItem(item.id)}
                        className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                        title="Remove from history"
                        aria-label="Remove from history"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Right Column: Score, Gaps & PDF / Cover Letter / Audit */}
          <section className="flex flex-col gap-5 lg:col-span-7">
            {!result ? (
              <div className="flex min-h-[460px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                  <svg
                    className="h-6 w-6"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" x2="8" y1="13" y2="13" />
                    <line x1="16" x2="8" y1="17" y2="17" />
                  </svg>
                </div>
                <h2 className="text-base font-semibold text-slate-900">
                  Ready to tailor your resume
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  The agent selects your best projects, rewrites bullets under 25 words, verifies every number and technology against your master resume, and generates a 1-page ATS PDF + cover letter.
                </p>

                <div className="mt-6 grid w-full max-w-lg grid-cols-2 gap-2.5 text-left sm:grid-cols-3">
                  {[
                    ["1. Analyze", "Extracts role, company & must-haves"],
                    ["2. Select", "Picks top 3–4 projects & skills"],
                    ["3. Rewrite", "Action verbs, <25 words, no fluff"],
                    ["4. Verify", "Checks numbers, tech & faithfulness"],
                    ["5. Score", "Coverage % + AI fit + real gaps"],
                    ["6. Cover Letter", "Grounded in selected achievements"],
                  ].map(([title, desc]) => (
                    <div
                      key={title}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3"
                    >
                      <p className="text-xs font-semibold text-slate-800">{title}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                        {desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* Score & Gaps Summary Card */}
                <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {result.analysis.seniority}
                        </span>
                        <span className="text-xs font-medium text-slate-500 truncate">
                          {result.analysis.company}
                        </span>
                      </div>
                      <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                        {result.analysis.roleTitle}
                      </h2>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
                      <div
                        className={`rounded-xl border px-3.5 py-2 text-center ${getScoreBadgeClasses(
                          result.score.combinedScore
                        )}`}
                      >
                        <span className="block text-[10px] font-semibold uppercase tracking-wider opacity-80">
                          Match Score
                        </span>
                        <span className="text-lg font-bold tabular-nums">
                          {result.score.combinedScore}
                          <span className="text-xs font-medium opacity-70">/100</span>
                        </span>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Coverage
                        </span>
                        <span className="text-base font-bold text-slate-900 tabular-nums">
                          {result.score.keywordCoverage}%
                        </span>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          AI Fit
                        </span>
                        <span className="text-base font-bold text-slate-900 tabular-nums">
                          {result.score.aiScore}
                        </span>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Verify
                        </span>
                        <span
                          className={`text-base font-bold tabular-nums ${
                            result.verifyIssues.length === 0
                              ? "text-emerald-700"
                              : "text-amber-700"
                          }`}
                        >
                          {result.verifyIssues.length === 0
                            ? "Clean"
                            : `${result.verifyIssues.length} issue`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Skill Gaps */}
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Genuine Skill Gaps (Not in Master Resume — Never Added)
                    </h3>
                    {result.score.gaps.length === 0 ? (
                      <p className="mt-1.5 text-xs font-medium text-emerald-700">
                        No major skill gaps detected against the posting&apos;s must-have requirements.
                      </p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {result.score.gaps.map((gap) => (
                          <span
                            key={gap}
                            className="rounded-md border border-amber-200/90 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800"
                          >
                            {gap}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Output Tabs */}
                <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-1">
                      <button
                        type="button"
                        onClick={() => setActiveTab("pdf")}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                          activeTab === "pdf"
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Resume PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("cover")}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                          activeTab === "cover"
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Cover Letter
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("audit")}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                          activeTab === "audit"
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Audit ({result.attemptsUsed} attempt{result.attemptsUsed > 1 ? "s" : ""})
                      </button>
                    </div>
                  </div>

                  {activeTab === "pdf" && (
                    <TailoredPdfResult
                      resume={result.tailoredResume}
                      fileName={buildPdfFileName(result)}
                    />
                  )}

                  {activeTab === "cover" &&
                    (result.coverLetter ? (
                      <div className="flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-700">
                            {result.coverLetter.subject}
                          </p>
                          <button
                            type="button"
                            onClick={handleCopyCoverLetter}
                            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-600"
                          >
                            {copiedCover ? "Copied!" : "Copy Cover Letter"}
                          </button>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                          <p className="mb-4 font-medium">{result.coverLetter.greeting}</p>
                          {result.coverLetter.paragraphs.map((p, i) => (
                            <p key={i} className="mb-4">
                              {p}
                            </p>
                          ))}
                          <p className="font-medium">{result.coverLetter.signoff}</p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        No cover letter was generated for this entry.
                      </p>
                    ))}

                  {activeTab === "audit" && (
                    <div className="flex flex-col gap-4 text-xs">
                      <div>
                        <h4 className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                          Matched Must-Have Skills ({result.score.matchedMustHaves.length})
                        </h4>
                        <div className="flex flex-wrap gap-1.5">
                          {result.score.matchedMustHaves.length > 0 ? (
                            result.score.matchedMustHaves.map((s) => (
                              <span
                                key={s}
                                className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800"
                              >
                                {s}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400">None directly matched.</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <h4 className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                          Verification Issues ({result.verifyIssues.length})
                        </h4>
                        {result.verifyIssues.length === 0 ? (
                          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 font-medium text-emerald-800">
                            All rewritten bullets passed deterministic code checks and AI faithfulness verification.
                          </p>
                        ) : (
                          <ul className="space-y-2">
                            {result.verifyIssues.map((issue, idx) => (
                              <li
                                key={`${issue.bulletId}-${idx}`}
                                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900"
                              >
                                <span className="font-mono text-[11px] font-semibold">
                                  [{issue.bulletId} · {issue.layer}]
                                </span>{" "}
                                {issue.message}
                                <span className="mt-0.5 block text-amber-700">
                                  Hint: {issue.fixHint}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
