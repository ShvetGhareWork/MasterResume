import { callJson } from "@/lib/groq";
import {
  SelectionResultSchema,
  type JobAnalysis,
  type MasterResume,
  type SelectionResult,
} from "@/lib/schema";

const SYSTEM_PROMPT = `You are a resume strategist selecting the best content from a candidate's master resume for a specific job.
Rules:
1. Choose at most 4 projects (typically 3 or 4) in priority order from most relevant to least relevant.
2. For each chosen project, choose the most relevant bullet IDs from that project.
3. Order the candidate's existing skills by relevance to the job posting.
4. CRITICAL: You may ONLY return project IDs, bullet IDs, and skill names that EXACTLY exist in the provided master resume. Never invent, rename, or add new skills or IDs.

Return JSON with these exact keys:
- chosenProjectIds: string[] (1 to 4 project IDs in priority order)
- chosenBulletsByProject: Record<string, string[]> (map of projectId -> array of bullet IDs)
- orderedSkills: string[] (skills from master resume ordered by relevance)
- rationale: string (brief 1-2 sentence explanation of why these were chosen)`;

function validateSelectionAgainstMaster(
  selection: SelectionResult,
  master: MasterResume
): SelectionResult {
  const projectMap = new Map(master.projects.map((p) => [p.id, p]));
  const masterSkillMap = new Map<string, string>();
  for (const cat of master.skills) {
    for (const item of cat.items) {
      masterSkillMap.set(item.toLowerCase(), item);
    }
  }

  const errors: string[] = [];

  if (selection.chosenProjectIds.length > 4) {
    errors.push(`Too many projects selected (${selection.chosenProjectIds.length}, max 4).`);
  }

  const seenProjects = new Set<string>();
  for (const pid of selection.chosenProjectIds) {
    if (seenProjects.has(pid)) {
      errors.push(`Duplicate project ID: ${pid}`);
      continue;
    }
    seenProjects.add(pid);

    const project = projectMap.get(pid);
    if (!project) {
      errors.push(`Unknown project ID: ${pid}`);
      continue;
    }

    const validBulletIds = new Set(project.bullets.map((b) => b.id));
    const chosenBullets = selection.chosenBulletsByProject[pid] ?? [];
    if (chosenBullets.length === 0) {
      errors.push(`Project ${pid} has no selected bullets.`);
    }
    for (const bid of chosenBullets) {
      if (!validBulletIds.has(bid)) {
        errors.push(`Unknown bullet ID "${bid}" for project "${pid}".`);
      }
    }
  }

  for (const pid of Object.keys(selection.chosenBulletsByProject)) {
    if (!seenProjects.has(pid)) {
      errors.push(`chosenBulletsByProject contains unselected project ID: ${pid}`);
    }
  }

  const canonicalOrderedSkills: string[] = [];
  const seenSkills = new Set<string>();
  for (const skill of selection.orderedSkills) {
    const canonical = masterSkillMap.get(skill.toLowerCase());
    if (!canonical) {
      errors.push(`Unknown skill not in master resume: "${skill}"`);
    } else if (!seenSkills.has(canonical)) {
      seenSkills.add(canonical);
      canonicalOrderedSkills.push(canonical);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Selection validation failed: ${errors.join(" | ")}`);
  }

  return {
    ...selection,
    orderedSkills: canonicalOrderedSkills,
  };
}

export async function selectResumeContent(
  analysis: JobAnalysis,
  master: MasterResume,
  feedback?: string
): Promise<SelectionResult> {
  const masterSummary = {
    skills: master.skills,
    projects: master.projects.map((p) => ({
      id: p.id,
      name: p.name,
      tech: p.tech,
      bullets: p.bullets,
    })),
    experience: master.experience.map((e) => ({
      id: e.id,
      role: e.role,
      company: e.company,
      bullets: e.bullets,
    })),
  };

  const baseUserPrompt = [
    `Job Analysis:\n${JSON.stringify(analysis, null, 2)}`,
    `Master Resume:\n${JSON.stringify(masterSummary, null, 2)}`,
    feedback ? `Feedback from previous attempt (address this):\n${feedback}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const raw = await callJson(SYSTEM_PROMPT, baseUserPrompt, SelectionResultSchema);
    return validateSelectionAgainstMaster(raw, master);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const retryPrompt = `${baseUserPrompt}\n\nYour previous selection was rejected because:\n${errMsg}\nReturn ONLY valid IDs and exact skill names from the Master Resume above.`;
    const retryRaw = await callJson(SYSTEM_PROMPT, retryPrompt, SelectionResultSchema);
    return validateSelectionAgainstMaster(retryRaw, master);
  }
}
