"use client";

import React, { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { MasterResumeSchema, type MasterResume } from "@/lib/schema";

export default function ResumeEditorPage() {
  const [resume, setResume] = useState<MasterResume | null>(null);
  const [rawJson, setRawJson] = useState("");
  const [jsonMode, setJsonMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/resume")
      .then((r) => r.json())
      .then((data) => {
        const parsed = MasterResumeSchema.parse(data);
        setResume(parsed);
        setRawJson(JSON.stringify(parsed, null, 2));
      })
      .catch((err) => {
        setStatus({
          type: "err",
          text: err instanceof Error ? err.message : "Failed to load master resume.",
        });
      })
      .finally(() => setLoading(false));
  }, []);

  async function saveResume(payload: MasterResume) {
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/resume", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.issues ? body.issues.join("; ") : body.error || "Save failed");
      }
      setResume(body);
      setRawJson(JSON.stringify(body, null, 2));
      setStatus({ type: "ok", text: "Saved data/master-resume.json successfully." });
    } catch (err) {
      setStatus({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to save.",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleSaveClick() {
    if (jsonMode) {
      try {
        const parsed = MasterResumeSchema.parse(JSON.parse(rawJson));
        saveResume(parsed);
      } catch (err) {
        setStatus({
          type: "err",
          text: err instanceof Error ? err.message : "Invalid JSON or schema mismatch.",
        });
      }
    } else if (resume) {
      saveResume(resume);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
        {/* Toolbar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
          <div>
            <h1 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
              Master Resume Editor
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Source of truth in{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                data/master-resume.json
              </code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-1">
              <button
                type="button"
                onClick={() => {
                  if (jsonMode) {
                    try {
                      setResume(MasterResumeSchema.parse(JSON.parse(rawJson)));
                      setStatus(null);
                    } catch {
                      // keep existing form state if raw JSON is invalid
                    }
                    setJsonMode(false);
                  }
                }}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  !jsonMode
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Form View
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!jsonMode && resume) {
                    setRawJson(JSON.stringify(resume, null, 2));
                    setJsonMode(true);
                  }
                }}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  jsonMode
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Raw JSON
              </button>
            </div>

            <button
              type="button"
              onClick={handleSaveClick}
              disabled={saving || loading}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-600 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>

        {status && (
          <div
            className={`mb-5 rounded-xl border px-4 py-3 text-xs font-medium ${
              status.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {status.text}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading master resume...
          </div>
        ) : !resume ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
            {status?.text || "Unable to load master resume."}
          </div>
        ) : jsonMode ? (
          <textarea
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            rows={32}
            spellCheck={false}
            className="w-full rounded-2xl border border-slate-200 bg-white p-5 font-mono text-xs leading-relaxed text-slate-800 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          />
        ) : (
          <div className="flex flex-col gap-6">
            {/* Basics & Summary */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <h2 className="mb-4 text-sm font-semibold text-slate-900">
                Basics &amp; Summary
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Full Name
                  </label>
                  <input
                    value={resume.basics.name}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        basics: { ...resume.basics, name: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Email
                  </label>
                  <input
                    value={resume.basics.email}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        basics: { ...resume.basics, email: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Phone
                  </label>
                  <input
                    value={resume.basics.phone}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        basics: { ...resume.basics, phone: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Location
                  </label>
                  <input
                    value={resume.basics.location ?? ""}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        basics: { ...resume.basics, location: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div className="mt-3">
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  Summary
                </label>
                <textarea
                  value={resume.summary ?? ""}
                  onChange={(e) => setResume({ ...resume, summary: e.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-3 text-sm leading-relaxed focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
            </section>

            {/* Skills */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <h2 className="mb-4 text-sm font-semibold text-slate-900">
                Skills by Category
              </h2>
              <div className="flex flex-col gap-3">
                {resume.skills.map((cat, idx) => (
                  <div
                    key={cat.category + idx}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                  >
                    <input
                      value={cat.category}
                      onChange={(e) => {
                        const next = [...resume.skills];
                        next[idx] = { ...cat, category: e.target.value };
                        setResume({ ...resume, skills: next });
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    />
                    <input
                      value={cat.items.join(", ")}
                      onChange={(e) => {
                        const next = [...resume.skills];
                        next[idx] = {
                          ...cat,
                          items: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setResume({ ...resume, skills: next });
                      }}
                      className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Projects & Bullet Variants */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Projects &amp; Bullet Variants
                </h2>
                <span className="text-xs text-slate-400">
                  Add multiple quantified bullets per project for better tailoring
                </span>
              </div>
              <div className="flex flex-col gap-5">
                {resume.projects.map((proj, pIdx) => (
                  <div
                    key={proj.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <input
                        value={proj.name}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[pIdx] = { ...proj, name: e.target.value };
                          setResume({ ...resume, projects: next });
                        }}
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <span className="rounded bg-slate-200/70 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                        {proj.id}
                      </span>
                    </div>

                    <input
                      value={proj.tech.join(", ")}
                      onChange={(e) => {
                        const next = [...resume.projects];
                        next[pIdx] = {
                          ...proj,
                          tech: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setResume({ ...resume, projects: next });
                      }}
                      placeholder="Tech stack (comma-separated)"
                      className="mb-3 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                    />

                    <div className="flex flex-col gap-2">
                      {proj.bullets.map((b, bIdx) => (
                        <div key={b.id} className="flex items-start gap-2">
                          <span className="mt-2 shrink-0 font-mono text-[10px] text-slate-400">
                            {b.id}
                          </span>
                          <textarea
                            rows={2}
                            value={b.text}
                            onChange={(e) => {
                              const nextProjs = [...resume.projects];
                              const nextBullets = [...proj.bullets];
                              nextBullets[bIdx] = { ...b, text: e.target.value };
                              nextProjs[pIdx] = { ...proj, bullets: nextBullets };
                              setResume({ ...resume, projects: nextProjs });
                            }}
                            className="flex-1 rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none"
                          />
                          {proj.bullets.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextProjs = [...resume.projects];
                                nextProjs[pIdx] = {
                                  ...proj,
                                  bullets: proj.bullets.filter((_, i) => i !== bIdx),
                                };
                                setResume({ ...resume, projects: nextProjs });
                              }}
                              className="mt-1.5 rounded px-1.5 py-0.5 text-xs text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                              title="Remove bullet"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const nextProjs = [...resume.projects];
                        const newId = `${proj.id}-b${proj.bullets.length + 1}-${Date.now()
                          .toString()
                          .slice(-3)}`;
                        nextProjs[pIdx] = {
                          ...proj,
                          bullets: [...proj.bullets, { id: newId, text: "" }],
                        };
                        setResume({ ...resume, projects: nextProjs });
                      }}
                      className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      + Add Bullet Variant
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
