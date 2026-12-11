import { analyzeJobPosting } from "@/lib/agent/analyze";
import { selectResumeContent } from "@/lib/agent/select";
import { rewriteBullets, type BulletToRewrite } from "@/lib/agent/rewrite";
import { verifyBullets, type BulletPair } from "@/lib/agent/verify";
import { scoreTailoredResume } from "@/lib/agent/score";
import { generateCoverLetter } from "@/lib/agent/coverLetter";
import type {
  AgentLogEntry,
  MasterResume,
  ScoreResult,
  SelectionResult,
  TailorResponse,
  VerifyIssue,
} from "@/lib/schema";

const MAX_ATTEMPTS = 3;
const TARGET_SCORE = 75;
const DEFAULT_MAX_BULLETS = 14;

export interface RunTailorOptions {
  company?: string;
  role?: string;
  maxBullets?: number;
  onProgress?: (entry: AgentLogEntry) => void;
}

interface AttemptSnapshot {
  attempt: number;
  tailoredResume: MasterResume;
  verifyIssues: VerifyIssue[];
  score: ScoreResult;
}

function buildOrderedSkillCategories(
  master: MasterResume,
  orderedSkills: string[]
): MasterResume["skills"] {
  const rankMap = new Map<string, number>();
  orderedSkills.forEach((skill, idx) => {
    rankMap.set(skill.toLowerCase(), idx);
  });

  return master.skills
    .map((cat) => {
      const sortedItems = [...cat.items].sort((a, b) => {
        const ra = rankMap.get(a.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
        const rb = rankMap.get(b.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
        return ra - rb;
      });
      return { ...cat, items: sortedItems };
    })
    .sort((a, b) => {
      const bestA = Math.min(
        ...a.items.map((i) => rankMap.get(i.toLowerCase()) ?? Number.MAX_SAFE_INTEGER)
      );
      const bestB = Math.min(
        ...b.items.map((i) => rankMap.get(i.toLowerCase()) ?? Number.MAX_SAFE_INTEGER)
      );
      return bestA - bestB;
    });
}

function assembleTailoredResume(
  master: MasterResume,
  selection: SelectionResult,
  rewrittenMap: Record<string, string>
): MasterResume {
  const projectMap = new Map(master.projects.map((p) => [p.id, p]));

  const selectedProjects = selection.chosenProjectIds
    .map((pid) => {
      const proj = projectMap.get(pid);
      if (!proj) return null;
      const chosenIds = selection.chosenBulletsByProject[pid] ?? [];
      const bulletMap = new Map(proj.bullets.map((b) => [b.id, b]));
      const bullets = chosenIds
        .map((bid) => {
          const orig = bulletMap.get(bid);
          if (!orig) return null;
          return {
            id: orig.id,
            text: rewrittenMap[bid] ?? orig.text,
          };
        })
        .filter((b): b is { id: string; text: string } => b !== null);

      return {
        ...proj,
        bullets,
      };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null && p.bullets.length > 0);

  return {
    ...master,
    skills: buildOrderedSkillCategories(master, selection.orderedSkills),
    projects: selectedProjects,
  };
}

function rankAttempts(a: AttemptSnapshot, b: AttemptSnapshot): number {
  const aClean = a.verifyIssues.length === 0 ? 1 : 0;
  const bClean = b.verifyIssues.length === 0 ? 1 : 0;
  if (aClean !== bClean) return bClean - aClean;

  if (a.verifyIssues.length !== b.verifyIssues.length) {
    return a.verifyIssues.length - b.verifyIssues.length;
  }

  return b.score.combinedScore - a.score.combinedScore;
}

export async function runTailorAgent(
  jobText: string,
  master: MasterResume,
  options: RunTailorOptions = {}
): Promise<TailorResponse> {
  const maxBullets = options.maxBullets ?? DEFAULT_MAX_BULLETS;
  const log: AgentLogEntry[] = [];

  const emit = (
    attempt: number,
    step: AgentLogEntry["step"],
    status: AgentLogEntry["status"],
    message: string,
    data?: unknown
  ) => {
    const entry: AgentLogEntry = {
      attempt,
      step,
      status,
      message,
      data,
      timestamp: new Date().toISOString(),
    };
    log.push(entry);
    options.onProgress?.(entry);
  };

  // Step 1: Analyze job posting once
  emit(0, "analyze", "started", "Analyzing job posting requirements...");
  const analysis = await analyzeJobPosting(jobText, {
    company: options.company,
    role: options.role,
  });
  emit(
    0,
    "analyze",
    "completed",
    `Parsed ${analysis.roleTitle} at ${analysis.company} (${analysis.mustHaveSkills.length} must-have skills).`,
    analysis
  );

  const totalExperienceBullets = master.experience.reduce(
    (sum, exp) => sum + exp.bullets.length,
    0
  );

  const attempts: AttemptSnapshot[] = [];
  let selectFeedback: string | undefined;
  let rewriteFeedback: string | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    // Step 2: Select
    emit(attempt, "select", "started", `Attempt ${attempt}: Selecting projects, bullets, and skills...`);
    const selection = await selectResumeContent(analysis, master, selectFeedback);
    emit(
      attempt,
      "select",
      "completed",
      `Selected ${selection.chosenProjectIds.length} projects (${selection.chosenProjectIds.join(", ")}).`,
      selection
    );

    // Gather bullets to rewrite
    const projectMap = new Map(master.projects.map((p) => [p.id, p]));
    const bulletsToRewrite: BulletToRewrite[] = [];
    for (const pid of selection.chosenProjectIds) {
      const proj = projectMap.get(pid);
      if (!proj) continue;
      const chosenIds = selection.chosenBulletsByProject[pid] ?? [];
      for (const bid of chosenIds) {
        const b = proj.bullets.find((item) => item.id === bid);
        if (b) {
          bulletsToRewrite.push({
            bulletId: b.id,
            sourceName: proj.name,
            tech: proj.tech,
            originalText: b.text,
          });
        }
      }
    }

    // Step 3: Rewrite
    emit(
      attempt,
      "rewrite",
      "started",
      `Attempt ${attempt}: Rewriting ${bulletsToRewrite.length} bullets for ${analysis.roleTitle}...`
    );
    const rewrittenMap = await rewriteBullets(bulletsToRewrite, analysis, rewriteFeedback);
    emit(attempt, "rewrite", "completed", `Rewrote ${Object.keys(rewrittenMap).length} bullets.`);

    const tailoredResume = assembleTailoredResume(master, selection, rewrittenMap);

    // Step 4: Verify
    emit(attempt, "verify", "started", `Attempt ${attempt}: Running code & AI faithfulness checks...`);
    const bulletPairs: BulletPair[] = bulletsToRewrite.map((b) => ({
      bulletId: b.bulletId,
      originalText: b.originalText,
      rewrittenText: rewrittenMap[b.bulletId] ?? b.originalText,
      projectTech: b.tech,
    }));

    const verifyIssues = await verifyBullets(
      bulletPairs,
      master,
      analysis,
      totalExperienceBullets,
      maxBullets
    );

    if (verifyIssues.length === 0) {
      emit(attempt, "verify", "completed", "Verification clean: 0 unsupported claims or rule violations.");
    } else {
      emit(
        attempt,
        "verify",
        "warning",
        `Verification found ${verifyIssues.length} issue(s).`,
        verifyIssues
      );
    }

    // Step 5: Score
    emit(attempt, "score", "started", `Attempt ${attempt}: Scoring keyword coverage and role fit...`);
    const score = await scoreTailoredResume(tailoredResume, master, analysis);
    emit(
      attempt,
      "score",
      "completed",
      `Score: ${score.combinedScore}/100 (Coverage: ${score.keywordCoverage}%, AI Fit: ${score.aiScore}/100, Gaps: ${score.gaps.length}).`,
      score
    );

    attempts.push({
      attempt,
      tailoredResume,
      verifyIssues,
      score,
    });

    // Early exit if clean and >= 75
    if (verifyIssues.length === 0 && score.combinedScore >= TARGET_SCORE) {
      emit(
        attempt,
        "loop",
        "completed",
        `Stopping early: verification clean and score (${score.combinedScore}) >= ${TARGET_SCORE}.`
      );
      break;
    }

    if (attempt < MAX_ATTEMPTS) {
      if (verifyIssues.length > 0) {
        const issueSummary = verifyIssues
          .map((i) => `[${i.bulletId}] (${i.layer}): ${i.message} Fix: ${i.fixHint}`)
          .join("\n");
        rewriteFeedback = issueSummary;
        const hasBudgetIssue = verifyIssues.some((i) => i.bulletId === "global-budget");
        selectFeedback = hasBudgetIssue
          ? `Reduce total selected project bullets so total experience + project bullets <= ${maxBullets}.`
          : undefined;
        emit(
          attempt,
          "loop",
          "warning",
          `Retrying (attempt ${attempt + 1}) to fix ${verifyIssues.length} verification issue(s).`
        );
      } else {
        // Verify is clean, but score < 75 -> only feed back supported missing keywords
        rewriteFeedback = undefined;
        if (score.missingSupportedMustHaves.length > 0) {
          selectFeedback = `The previous resume was clean but scored ${score.combinedScore}/100. Prioritize projects/bullets and skills that highlight these supported master-resume keywords: ${score.missingSupportedMustHaves.join(", ")}. Never add skills not in the master resume.`;
        } else {
          selectFeedback = `The previous resume scored ${score.combinedScore}/100. Try selecting a stronger combination of projects/bullets from the master resume to better align with: ${analysis.responsibilities.slice(0, 3).join("; ")}.`;
        }
        emit(
          attempt,
          "loop",
          "warning",
          `Score ${score.combinedScore} < ${TARGET_SCORE}. Retrying selection (attempt ${attempt + 1}) with supported keywords.`
        );
      }
    }
  }

  const best = [...attempts].sort(rankAttempts)[0];
  emit(
    best.attempt,
    "loop",
    "completed",
    `Selected best result from Attempt ${best.attempt} (Score: ${best.score.combinedScore}/100, Issues: ${best.verifyIssues.length}).`
  );

  emit(best.attempt, "cover_letter", "started", "Generating tailored cover letter...");
  const coverLetter = await generateCoverLetter(analysis, best.tailoredResume);
  emit(best.attempt, "cover_letter", "completed", "Generated tailored cover letter.");

  return {
    tailoredResume: best.tailoredResume,
    analysis,
    score: best.score,
    verifyIssues: best.verifyIssues,
    attemptsUsed: attempts.length,
    coverLetter,
    log,
  };
}
