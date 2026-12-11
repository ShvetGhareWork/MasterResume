import { callJson } from "@/lib/groq";
import { RewriteResultSchema, type JobAnalysis } from "@/lib/schema";

export interface BulletToRewrite {
  bulletId: string;
  sourceName: string;
  tech: string[];
  originalText: string;
}

const SYSTEM_PROMPT = `You are a precision resume editor. Rewrite each provided resume bullet to align with the target job posting while remaining 100% truthful.

STRICT RULES:
1. Use ONLY facts, metrics, and technologies present in the original bullet (and its project tech context only if already implied by the bullet).
2. NEVER add new technologies, tools, numbers, percentages, or claims that are not in the original bullet.
3. Mirror the job posting's terminology ONLY where it honestly matches what the original bullet describes.
4. Start every bullet with a strong action verb.
5. Keep every rewritten bullet strictly under 25 words.
6. No buzzword padding ("leveraged synergies", "spearheaded cutting-edge", etc.).
7. Preserve every bulletId exactly as provided.

Return JSON:
{
  "rewrittenBullets": [
    { "bulletId": "...", "text": "..." }
  ]
}`;

export async function rewriteBullets(
  bullets: BulletToRewrite[],
  analysis: JobAnalysis,
  feedback?: string
): Promise<Record<string, string>> {
  if (bullets.length === 0) return {};

  const userPrompt = [
    `Target Role: ${analysis.roleTitle} at ${analysis.company}`,
    `Job Keywords: ${[...analysis.mustHaveSkills, ...analysis.keywords].join(", ")}`,
    `Bullets to Rewrite:\n${JSON.stringify(bullets, null, 2)}`,
    feedback
      ? `Specific Feedback to Fix from Previous Attempt:\n${feedback}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const result = await callJson(SYSTEM_PROMPT, userPrompt, RewriteResultSchema);

  const map: Record<string, string> = {};
  for (const item of result.rewrittenBullets) {
    map[item.bulletId] = item.text.trim();
  }

  // Fallback to original text if any bulletId was omitted by the model
  for (const b of bullets) {
    if (!map[b.bulletId]) {
      map[b.bulletId] = b.originalText;
    }
  }

  return map;
}
