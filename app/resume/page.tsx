"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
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
      setStatus({ type: "ok", text: "Saved master-resume.json successfully." });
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

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12 text-sm text-zinc-500">
        Loading master resume...
      </main>
    );
  }

  if (!resume) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12 text-sm text-red-600">
        {status?.text || "Unable to load master resume."}
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div>
            <h1 className="text-lg font-semibold text-zinc-900">Edit Master Resume</h1>
            <p className="text-xs text-zinc-500">
              Updates <code className="rounded bg-zinc-100 px-1">data/master-resume.json</code>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!jsonMode) {
                  setRawJson(JSON.stringify(resume, null, 2));
                } else {
                  try {
                    setResume(MasterResumeSchema.parse(JSON.parse(rawJson)));
                  } catch {
                    // keep current resume if JSON is mid-edit
                  }
                }
                setJsonMode(!jsonMode);
              }}
              className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              {jsonMode ? "Switch to Form View" : "Switch to Raw JSON"}
            </button>
            <button
              type="button"
              onClick={handleSaveClick}
              disabled={saving}
              className="rounded-md bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
            <Link
              href="/"
              className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Back to Tailor
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-6">
        {status && (
          <div
            className={`mb-4 rounded-md border px-4 py-2.5 text-xs ${
              status.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {status.text}
          </div>
        )}

        {jsonMode ? (
          <textarea
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            rows={34}
            spellCheck={false}
            className="w-full rounded-xl border border-zinc-300 bg-white p-4 font-mono text-xs leading-relaxed text-zinc-800 focus:border-zinc-900 focus:outline-none"
          />
        ) : (
          <div className="flex flex-col gap-6">
            {/* Basics & Summary */}
            <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold text-zinc-900">Basics & Summary</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  value={resume.basics.name}
                  onChange={(e) =>
                    setResume({ ...resume, basics: { ...resume.basics, name: e.target.value } })
                  }
                  placeholder="Full Name"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
                <input
                  value={resume.basics.email}
                  onChange={(e) =>
                    setResume({ ...resume, basics: { ...resume.basics, email: e.target.value } })
                  }
                  placeholder="Email"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
                <input
                  value={resume.basics.phone}
                  onChange={(e) =>
                    setResume({ ...resume, basics: { ...resume.basics, phone: e.target.value } })
                  }
                  placeholder="Phone"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
                <input
                  value={resume.basics.location ?? ""}
                  onChange={(e) =>
                    setResume({
                      ...resume,
                      basics: { ...resume.basics, location: e.target.value },
                    })
                  }
                  placeholder="Location"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <textarea
                value={resume.summary ?? ""}
                onChange={(e) => setResume({ ...resume, summary: e.target.value })}
                rows={3}
                placeholder="Professional summary..."
                className="mt-3 w-full rounded-md border border-zinc-300 p-3 text-sm"
              />
            </section>

            {/* Skills */}
            <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold text-zinc-900">Skills by Category</h2>
              <div className="flex flex-col gap-3">
                {resume.skills.map((cat, idx) => (
                  <div key={cat.category + idx} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      value={cat.category}
                      onChange={(e) => {
                        const next = [...resume.skills];
                        next[idx] = { ...cat, category: e.target.value };
                        setResume({ ...resume, skills: next });
                      }}
                      className="rounded-md border border-zinc-300 px-3 py-2 text-xs font-medium"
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
                      className="sm:col-span-2 rounded-md border border-zinc-300 px-3 py-2 text-xs"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Projects & Bullet Variants */}
            <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold text-zinc-900">
                Projects & Bullet Variants
              </h2>
              <div className="flex flex-col gap-5">
                {resume.projects.map((proj, pIdx) => (
                  <div
                    key={proj.id}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 p-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <input
                        value={proj.name}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[pIdx] = { ...proj, name: e.target.value };
                          setResume({ ...resume, projects: next });
                        }}
                        className="flex-1 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-semibold"
                      />
                      <span className="text-[11px] font-mono text-zinc-500">{proj.id}</span>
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
                      className="mb-3 w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <div className="flex flex-col gap-2">
                      {proj.bullets.map((b, bIdx) => (
                        <div key={b.id} className="flex items-start gap-2">
                          <span className="mt-2 font-mono text-[10px] text-zinc-400">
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
                            className="flex-1 rounded-md border border-zinc-300 bg-white p-2 text-xs leading-relaxed"
                          />
                        </div>
                      ))}
                    </div>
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
