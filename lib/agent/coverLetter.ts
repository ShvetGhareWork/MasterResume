import { callJson } from "@/lib/groq";
import {
  CoverLetterSchema,
  type CoverLetter,
  type JobAnalysis,
  type MasterResume,
} from "@/lib/schema";

const SYSTEM_PROMPT = `You are a concise technical career writer drafting a tailored cover letter.
RULES:
1. Use ONLY facts, projects, experience, metrics, and skills present in the candidate's tailored resume.
2. NEVER invent skills, tools, numbers, or experience not in the resume.
3. Keep it crisp, specific, and under 280 words across 3–4 short paragraphs.
4. Connect 2–3 concrete achievements from the resume directly to the job's responsibilities.
5. No generic fluff or clichés.

Return JSON:
{
  "subject": "Application for <Role> — <Candidate Name>",
  "greeting": "Dear Hiring Team,",
  "paragraphs": ["...", "...", "..."],
  "signoff": "Sincerely,\n<Candidate Name>"
}`;

export async function generateCoverLetter(
  analysis: JobAnalysis,
  tailoredResume: MasterResume
): Promise<CoverLetter> {
  const userPrompt = JSON.stringify(
    {
      jobAnalysis: {
        roleTitle: analysis.roleTitle,
        company: analysis.company,
        mustHaveSkills: analysis.mustHaveSkills,
        responsibilities: analysis.responsibilities,
      },
      candidate: {
        name: tailoredResume.basics.name,
        summary: tailoredResume.summary,
        experience: tailoredResume.experience,
        projects: tailoredResume.projects,
        skills: tailoredResume.skills,
      },
    },
    null,
    2
  );

  return callJson(SYSTEM_PROMPT, userPrompt, CoverLetterSchema);
}
