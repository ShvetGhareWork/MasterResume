import { callJson } from "@/lib/groq";
import { JobAnalysisSchema, type JobAnalysis } from "@/lib/schema";

const SYSTEM_PROMPT = `You are an expert technical recruiter and ATS analyzer.
Extract structured requirements from the provided job posting.
Return JSON with these exact keys:
- roleTitle: string (the job title; if unclear, infer the closest standard title)
- company: string (the hiring company name; "Unknown Company" if not stated)
- mustHaveSkills: string[] (core required technical skills, languages, frameworks, tools)
- niceToHaveSkills: string[] (preferred/bonus skills)
- keywords: string[] (domain concepts, architecture patterns, methodologies, e.g. "microservices", "CI/CD", "distributed systems")
- responsibilities: string[] (concise list of key day-to-day responsibilities)
- seniority: string (e.g. "Intern", "Entry-Level / New Grad", "Junior", "Mid-Level", "Senior")

Be precise and concise. Do not invent requirements not present in the posting.`;

export async function analyzeJobPosting(
  jobText: string,
  overrides?: { company?: string; role?: string }
): Promise<JobAnalysis> {
  const userPromptParts = [`Job Posting:\n"""\n${jobText.trim()}\n"""`];
  if (overrides?.company?.trim()) {
    userPromptParts.push(`Known Company Name: ${overrides.company.trim()}`);
  }
  if (overrides?.role?.trim()) {
    userPromptParts.push(`Known Role Title: ${overrides.role.trim()}`);
  }

  const analysis = await callJson(
    SYSTEM_PROMPT,
    userPromptParts.join("\n\n"),
    JobAnalysisSchema
  );

  return {
    ...analysis,
    company: overrides?.company?.trim() || analysis.company,
    roleTitle: overrides?.role?.trim() || analysis.roleTitle,
  };
}
