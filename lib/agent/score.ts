import { callJson } from "@/lib/groq";
import {
  AiScoreResponseSchema,
  type JobAnalysis,
  type MasterResume,
  type ScoreResult,
} from "@/lib/schema";

function flattenResumeText(resume: MasterResume): string {
  const parts: string[] = [];
  if (resume.summary) parts.push(resume.summary);
  for (const s of resume.skills) {
    parts.push(s.category, ...s.items);
  }
  for (const e of resume.experience) {
    parts.push(e.role, e.company, e.subtitle ?? "", ...e.bullets.map((b) => b.text));
  }
  for (const p of resume.projects) {
    parts.push(p.name, ...p.tech, ...p.bullets.map((b) => b.text));
  }
  for (const c of resume.certifications) {
    parts.push(c.name, c.issuer);
  }
  return parts.join(" \n ").toLowerCase();
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function textContainsSkill(haystackLower: string, skill: string): boolean {
  const clean = skill.trim().toLowerCase();
  if (!clean) return false;

  const directRegex = new RegExp(`(^|[^a-z0-9+#.])${escapeRegex(clean)}([^a-z0-9+#.]|$)`, "i");
  if (directRegex.test(haystackLower)) return true;

  // Handle slash/parenthetical alternatives e.g. "Java / Python" or "REST APIs (RESTful)"
  const variants = clean
    .split(/[/,|()]+|\bor\b/i)
    .map((v) => v.trim())
    .filter((v) => v.length >= 2);

  for (const variant of variants) {
    const varRegex = new RegExp(`(^|[^a-z0-9+#.])${escapeRegex(variant)}([^a-z0-9+#.]|$)`, "i");
    if (varRegex.test(haystackLower)) return true;
  }

  // Handle multi-word phrases where all significant words appear (e.g. "RESTful API" vs "RESTful API Design")
  const words = clean.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length >= 2) {
    const allPresent = words.every((w) => {
      const wRegex = new RegExp(`(^|[^a-z0-9+#.])${escapeRegex(w)}`, "i");
      return wRegex.test(haystackLower);
    });
    if (allPresent) return true;
  }

  return false;
}

const SCORE_SYSTEM_PROMPT = `You are a senior technical hiring manager evaluating how well a tailored resume matches a job posting.
Provide:
- aiScore: number from 0 to 100 reflecting overall role fit based on relevant experience, projects, and skills.
- gaps: string[] listing ONLY genuine required skills/qualifications from the job posting that are NOT present in the candidate's master resume. Never suggest adding skills the candidate doesn't have.
- summary: brief 1-sentence assessment.`;

export async function scoreTailoredResume(
  tailored: MasterResume,
  master: MasterResume,
  analysis: JobAnalysis
): Promise<ScoreResult> {
  const tailoredText = flattenResumeText(tailored);
  const masterText = flattenResumeText(master);

  const mustHaves = analysis.mustHaveSkills;
  const matchedMustHaves: string[] = [];
  const missingSupportedMustHaves: string[] = [];

  for (const skill of mustHaves) {
    if (textContainsSkill(tailoredText, skill)) {
      matchedMustHaves.push(skill);
    } else if (textContainsSkill(masterText, skill)) {
      missingSupportedMustHaves.push(skill);
    }
  }

  const keywordCoverage =
    mustHaves.length > 0
      ? Math.round((matchedMustHaves.length / mustHaves.length) * 100)
      : 100;

  const aiResult = await callJson(
    SCORE_SYSTEM_PROMPT,
    JSON.stringify(
      {
        jobAnalysis: analysis,
        tailoredResume: {
          skills: tailored.skills,
          experience: tailored.experience,
          projects: tailored.projects,
        },
        masterSkills: master.skills,
      },
      null,
      2
    ),
    AiScoreResponseSchema
  );

  const combinedScore = Math.round(keywordCoverage * 0.4 + aiResult.aiScore * 0.6);

  return {
    combinedScore,
    keywordCoverage,
    aiScore: Math.round(aiResult.aiScore),
    gaps: aiResult.gaps,
    matchedMustHaves,
    missingSupportedMustHaves,
  };
}
