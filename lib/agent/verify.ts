import { callJson } from "@/lib/groq";
import {
  AiFaithfulnessResponseSchema,
  type JobAnalysis,
  type MasterResume,
  type VerifyIssue,
} from "@/lib/schema";

export interface BulletPair {
  bulletId: string;
  originalText: string;
  rewrittenText: string;
  projectTech: string[];
}

const MAX_WORDS_PER_BULLET = 25;

// Common technology tokens to detect if the LLM sneaks in an unowned tech
const KNOWN_TECH_LEXICON = [
  "java", "python", "typescript", "javascript", "go", "golang", "rust", "c++", "c#", "ruby", "php", "kotlin", "swift", "scala",
  "react", "react.js", "next.js", "nextjs", "vue", "angular", "svelte", "tailwind", "electron", "node.js", "nodejs", "express",
  "spring boot", "fastapi", "django", "flask", "langchain", "graphql", "grpc", "rest",
  "postgresql", "postgres", "mysql", "sqlite", "mongodb", "redis", "elasticsearch", "dynamodb", "cassandra",
  "kafka", "apache kafka", "rabbitmq", "sqs", "sns", "nats",
  "docker", "kubernetes", "k8s", "terraform", "ansible", "aws", "gcp", "azure", "vercel",
  "github actions", "jenkins", "gitlab ci", "prometheus", "grafana", "zipkin", "datadog", "sentry",
  "pytorch", "tensorflow", "scikit-learn", "pandas", "numpy", "spark", "hadoop", "airflow", "dbt",
  "jwt", "oauth", "oauth2", "ffmpeg", "n8n", "playwright", "jest", "cypress", "prisma", "flyway",
];

function extractNumbers(text: string): string[] {
  const matches = text.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? [];
  return matches.map((m) => m.replace(/,/g, ""));
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsTerm(textLower: string, termLower: string): boolean {
  const escaped = escapeRegex(termLower);
  const regex = new RegExp(`(^|[^a-z0-9+#.])${escaped}([^a-z0-9+#.]|$)`, "i");
  return regex.test(textLower);
}

export function runCodeVerification(
  pairs: BulletPair[],
  master: MasterResume,
  analysis: JobAnalysis,
  totalExperienceBullets: number,
  maxBullets = 14
): VerifyIssue[] {
  const issues: VerifyIssue[] = [];

  const masterSkillsLower = new Set<string>();
  for (const cat of master.skills) {
    for (const s of cat.items) {
      masterSkillsLower.add(s.toLowerCase());
    }
  }

  // Build candidate tech vocabulary from lexicon + job skills
  const techCheckList = Array.from(
    new Set([
      ...KNOWN_TECH_LEXICON,
      ...analysis.mustHaveSkills.map((s) => s.toLowerCase()),
      ...analysis.niceToHaveSkills.map((s) => s.toLowerCase()),
    ])
  ).filter((t) => t.length >= 2);

  for (const pair of pairs) {
    const origLower = pair.originalText.toLowerCase();
    const rewLower = pair.rewrittenText.toLowerCase();

    // 1. Every number in rewritten bullet must appear in original bullet
    const origNums = new Set(extractNumbers(pair.originalText));
    const rewNums = extractNumbers(pair.rewrittenText);
    for (const num of rewNums) {
      if (!origNums.has(num)) {
        issues.push({
          bulletId: pair.bulletId,
          layer: "code",
          message: `Rewritten bullet introduces number "${num}" not present in the original bullet.`,
          fixHint: `Remove "${num}" and use only exact metrics from the original bullet.`,
        });
      }
    }

    // 2. Every technology name in rewritten bullet must appear in master skills, project tech, or original bullet
    const allowedTechLower = new Set([
      ...masterSkillsLower,
      ...pair.projectTech.map((t) => t.toLowerCase()),
    ]);

    for (const tech of techCheckList) {
      if (containsTerm(rewLower, tech)) {
        const inOriginal = containsTerm(origLower, tech);
        const inAllowed =
          allowedTechLower.has(tech) ||
          Array.from(allowedTechLower).some(
            (allowed) => allowed.includes(tech) || tech.includes(allowed)
          );
        if (!inOriginal && !inAllowed) {
          issues.push({
            bulletId: pair.bulletId,
            layer: "code",
            message: `Rewritten bullet mentions technology "${tech}" not found in master skills or project tech.`,
            fixHint: `Remove "${tech}" and stick strictly to technologies in the original bullet/project.`,
          });
        }
      }
    }

    // 3. Bullet length limit (< 25 words)
    const words = countWords(pair.rewrittenText);
    if (words > MAX_WORDS_PER_BULLET) {
      issues.push({
        bulletId: pair.bulletId,
        layer: "code",
        message: `Bullet is ${words} words (limit is ${MAX_WORDS_PER_BULLET}).`,
        fixHint: `Shorten this bullet to under ${MAX_WORDS_PER_BULLET} words while keeping its core metric and action.`,
      });
    }
  }

  // 4. Total bullet count fits one page
  const totalBullets = totalExperienceBullets + pairs.length;
  if (totalBullets > maxBullets) {
    issues.push({
      bulletId: "global-budget",
      layer: "code",
      message: `Total bullet count (${totalBullets}) exceeds one-page limit (${maxBullets}).`,
      fixHint: `Select fewer project bullets so total experience + project bullets <= ${maxBullets}.`,
    });
  }

  return issues;
}

const AI_FAITHFULNESS_PROMPT = `You are a strict fact-checker auditing rewritten resume bullets against their original source bullets.
For each (bulletId, originalText, rewrittenText) pair, check whether the rewrittenText makes ANY claim, technology, scale, outcome, or responsibility that is NOT supported by the originalText.
Minor phrasing improvements or starting with a stronger verb are fine as long as the facts match.
Return JSON:
{
  "issues": [
    { "bulletId": "...", "message": "...", "fixHint": "..." }
  ]
}
Return an empty array [] if all rewrites are faithful.`;

export async function verifyBullets(
  pairs: BulletPair[],
  master: MasterResume,
  analysis: JobAnalysis,
  totalExperienceBullets: number,
  maxBullets = 14
): Promise<VerifyIssue[]> {
  const codeIssues = runCodeVerification(
    pairs,
    master,
    analysis,
    totalExperienceBullets,
    maxBullets
  );

  if (pairs.length === 0) {
    return codeIssues;
  }

  const aiResponse = await callJson(
    AI_FAITHFULNESS_PROMPT,
    JSON.stringify(
      pairs.map((p) => ({
        bulletId: p.bulletId,
        originalText: p.originalText,
        rewrittenText: p.rewrittenText,
      })),
      null,
      2
    ),
    AiFaithfulnessResponseSchema
  );

  const aiIssues: VerifyIssue[] = aiResponse.issues.map((i) => ({
    bulletId: i.bulletId,
    layer: "ai",
    message: i.message,
    fixHint: i.fixHint,
  }));

  return [...codeIssues, ...aiIssues];
}
