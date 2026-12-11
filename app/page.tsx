"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { AgentLogEntry, TailorResponse } from "@/lib/schema";

const TailoredPdfResult = dynamic(() => import("@/components/TailoredPdfResult"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[680px] items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-sm text-zinc-500">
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

export default function HomePage() {
  const [jobUrl, setJobUrl] = useState("");
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [jobText, setJobText] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<AgentLogEntry[]>([]);
  const [result, setResult] = useState<TailorResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"pdf" | "cover">("pdf");
  const [copiedCover, setCopiedCover] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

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
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900">
              ResAgent
            </h1>
            <p className="text-xs text-zinc-500">
              Paste any job posting — AI extracts company, role, and requirements automatically
            </p>
          </div>
          <nav className="flex items-center gap-3 text-sm">
            <Link
              href="/resume"
              className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Edit Master Resume
            </Link>
            <Link
              href="/preview"
              className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Static Preview
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-6 py-6 lg:grid-cols-12">
        {/* Left Column: URL Fetch + Job Text + Live Log + History */}
        <section className="flex flex-col gap-6 lg:col-span-5">
          <form
            onSubmit={handleGenerate}
            className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
          >
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Job Posting</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Fetch from a URL or paste the complete posting below. Company and role are extracted automatically.
              </p>
            </div>

            <div className="flex gap-2">
              <input
                type="url"
                value={jobUrl}
                onChange={(e) => setJobUrl(e.target.value)}
                placeholder="https://... (optional job URL)"
                className="flex-1 rounded-md border border-zinc-300 px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleFetchUrl}
                disabled={isFetchingUrl || !jobUrl.trim()}
                className="rounded-md border border-zinc-300 bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-200 disabled:opacity-50"
              >
                {isFetchingUrl ? "Fetching..." : "Fetch URL"}
              </button>
            </div>

            <div>
              <textarea
                id="job-text"
                rows={13}
                value={jobText}
                onChange={(e) => setJobText(e.target.value)}
                placeholder="Paste the complete job posting (title, company, responsibilities, requirements)..."
                className="w-full rounded-md border border-zinc-300 p-3 text-sm leading-relaxed focus:border-zinc-900 focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isRunning}
              className="inline-flex items-center justify-center rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isRunning ? "Tailoring Resume & Cover Letter..." : "Generate Tailored Resume"}
            </button>
          </form>

          {/* Live Progress Log */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900">Agent Progress Log</h2>
              {isRunning && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                  Running
                </span>
              )}
            </div>

            {logs.length === 0 ? (
              <p className="text-xs text-zinc-400">
                Paste a job posting and click Generate to watch the agent analyze, select, rewrite, verify, score, and draft your cover letter.
              </p>
            ) : (
              <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
                {logs.map((entry, idx) => {
                  const badgeColor =
                    entry.status === "completed"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : entry.status === "warning"
                      ? "bg-amber-50 text-amber-700 border-amber-200"
                      : entry.status === "error"
                      ? "bg-red-50 text-red-700 border-red-200"
                      : "bg-zinc-100 text-zinc-600 border-zinc-200";

                  return (
                    <li
                      key={`${entry.timestamp}-${idx}`}
                      className="rounded-md border border-zinc-100 bg-zinc-50 px-3 py-2 text-xs"
                    >
                      <div className="mb-1 flex items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${badgeColor}`}
                        >
                          {entry.step.replace("_", " ")}
                        </span>
                        {entry.attempt > 0 && (
                          <span className="text-[11px] font-medium text-zinc-500">
                            Attempt {entry.attempt}
                          </span>
                        )}
                      </div>
                      <p className="text-zinc-700">{entry.message}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Saved History */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-zinc-900">
              History ({history.length})
            </h2>
            {history.length === 0 ? (
              <p className="text-xs text-zinc-400">
                Generated resumes are saved locally in your browser.
              </p>
            ) : (
              <ul className="flex max-h-60 flex-col gap-2 overflow-y-auto pr-1">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setResult(item.result);
                        setLogs(item.result.log);
                        setActiveTab("pdf");
                      }}
                      className="flex-1 text-left hover:underline"
                    >
                      <span className="block font-semibold text-zinc-900">
                        {item.company} · {item.roleTitle}
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        Score {item.score}/100 ·{" "}
                        {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteHistoryItem(item.id)}
                      className="rounded px-1.5 py-0.5 text-[11px] text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
                      title="Remove from history"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Right Column: Score, Gaps & PDF / Cover Letter Tabs */}
        <section className="flex flex-col gap-6 lg:col-span-7">
          {!result ? (
            <div className="flex h-full min-h-[420px] items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center">
              <div className="max-w-sm">
                <p className="text-sm font-medium text-zinc-700">
                  No tailored resume generated yet
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Your match score, skill gaps, single-page ATS PDF preview, and tailored cover letter will appear here.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Score & Gaps Card */}
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                      {result.analysis.company} · {result.analysis.roleTitle} ({result.analysis.seniority})
                    </p>
                    <h2 className="mt-0.5 text-xl font-bold text-zinc-900">
                      Match Score: {result.score.combinedScore}/100
                    </h2>
                  </div>
                  <div className="flex gap-3 text-xs">
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
                      <span className="block text-zinc-500">Keyword Coverage</span>
                      <span className="font-semibold text-zinc-900">
                        {result.score.keywordCoverage}%
                      </span>
                    </div>
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
                      <span className="block text-zinc-500">AI Fit</span>
                      <span className="font-semibold text-zinc-900">
                        {result.score.aiScore}/100
                      </span>
                    </div>
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
                      <span className="block text-zinc-500">Verify Issues</span>
                      <span
                        className={`font-semibold ${
                          result.verifyIssues.length === 0
                            ? "text-emerald-700"
                            : "text-amber-700"
                        }`}
                      >
                        {result.verifyIssues.length}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Genuine Gaps */}
                <div className="mt-4 border-t border-zinc-100 pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-600">
                    Skill Gaps (Not in Master Resume — Never Fabricated)
                  </h3>
                  {result.score.gaps.length === 0 ? (
                    <p className="mt-1.5 text-xs text-emerald-700">
                      No major skill gaps detected against the job&apos;s must-have requirements.
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {result.score.gaps.map((gap) => (
                        <span
                          key={gap}
                          className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-800"
                        >
                          {gap}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Tabs: PDF Preview vs Cover Letter */}
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-2 border-b border-zinc-200 pb-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab("pdf")}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                      activeTab === "pdf"
                        ? "bg-zinc-900 text-white"
                        : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                    }`}
                  >
                    Tailored Resume (PDF)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("cover")}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                      activeTab === "cover"
                        ? "bg-zinc-900 text-white"
                        : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                    }`}
                  >
                    Cover Letter
                  </button>
                </div>

                {activeTab === "pdf" ? (
                  <TailoredPdfResult
                    resume={result.tailoredResume}
                    fileName={buildPdfFileName(result)}
                  />
                ) : result.coverLetter ? (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-zinc-700">
                        {result.coverLetter.subject}
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyCoverLetter}
                        className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
                      >
                        {copiedCover ? "Copied!" : "Copy Cover Letter"}
                      </button>
                    </div>
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-5 text-sm leading-relaxed text-zinc-800 whitespace-pre-line">
                      <p className="mb-4">{result.coverLetter.greeting}</p>
                      {result.coverLetter.paragraphs.map((p, i) => (
                        <p key={i} className="mb-4">
                          {p}
                        </p>
                      ))}
                      <p>{result.coverLetter.signoff}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">
                    No cover letter was generated for this entry.
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
