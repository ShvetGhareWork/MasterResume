import { z } from "zod";

// ============================================================================
// Master Resume Schemas
// ============================================================================

export const LinkSchema = z.object({
  label: z.string().min(1),
  url: z.string().min(1),
});

export const BasicsSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(1),
  location: z.string().optional(),
  links: z.array(LinkSchema).default([]),
});

export const EducationItemSchema = z.object({
  id: z.string().min(1),
  institution: z.string().min(1),
  degree: z.string().min(1),
  location: z.string().optional(),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  gpa: z.string().optional(),
  coursework: z.array(z.string()).optional(),
});

export const SkillCategorySchema = z.object({
  category: z.string().min(1),
  items: z.array(z.string().min(1)).min(1),
});

export const BulletSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});

export const ProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  tech: z.array(z.string().min(1)),
  url: z.string().optional(),
  date: z.string().optional(),
  bullets: z.array(BulletSchema).min(1),
});

export const ExperienceItemSchema = z.object({
  id: z.string().min(1),
  company: z.string().min(1),
  role: z.string().min(1),
  subtitle: z.string().optional(),
  location: z.string().optional(),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  bullets: z.array(BulletSchema).min(1),
});

export const CertificationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  issuer: z.string().default(""),
  date: z.string().optional(),
  url: z.string().optional(),
});

export const ExtracurricularSchema = z.object({
  id: z.string().min(1),
  organization: z.string().min(1),
  role: z.string().min(1),
  date: z.string().optional(),
  description: z.string().optional(),
  bullets: z.array(BulletSchema).optional(),
});

export const MasterResumeSchema = z.object({
  basics: BasicsSchema,
  summary: z.string().optional(),
  education: z.array(EducationItemSchema),
  skills: z.array(SkillCategorySchema),
  projects: z.array(ProjectSchema),
  experience: z.array(ExperienceItemSchema),
  certifications: z.array(CertificationSchema).default([]),
  extracurriculars: z.array(ExtracurricularSchema).default([]),
});

export type MasterResume = z.infer<typeof MasterResumeSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Bullet = z.infer<typeof BulletSchema>;
export type SkillCategory = z.infer<typeof SkillCategorySchema>;
export type ExperienceItem = z.infer<typeof ExperienceItemSchema>;

// ============================================================================
// Agent Step Schemas
// ============================================================================

export const JobAnalysisSchema = z.object({
  roleTitle: z.string().min(1),
  company: z.string().min(1),
  mustHaveSkills: z.array(z.string()),
  niceToHaveSkills: z.array(z.string()),
  keywords: z.array(z.string()),
  responsibilities: z.array(z.string()),
  seniority: z.string().min(1),
});

export type JobAnalysis = z.infer<typeof JobAnalysisSchema>;

export const SelectionResultSchema = z.object({
  chosenProjectIds: z.array(z.string().min(1)).min(1).max(4),
  chosenBulletsByProject: z.record(z.string(), z.array(z.string().min(1))),
  orderedSkills: z.array(z.string().min(1)),
  rationale: z.string().optional(),
});

export type SelectionResult = z.infer<typeof SelectionResultSchema>;

export const RewrittenBulletSchema = z.object({
  bulletId: z.string().min(1),
  text: z.string().min(1),
});

export const RewriteResultSchema = z.object({
  rewrittenBullets: z.array(RewrittenBulletSchema),
});

export type RewriteResult = z.infer<typeof RewriteResultSchema>;

export const VerifyIssueSchema = z.object({
  bulletId: z.string().min(1),
  layer: z.enum(["code", "ai"]),
  message: z.string().min(1),
  fixHint: z.string().min(1),
});

export type VerifyIssue = z.infer<typeof VerifyIssueSchema>;

export const AiFaithfulnessResponseSchema = z.object({
  issues: z.array(
    z.object({
      bulletId: z.string().min(1),
      message: z.string().min(1),
      fixHint: z.string().min(1),
    })
  ),
});

export const AiScoreResponseSchema = z.object({
  aiScore: z.number().min(0).max(100),
  gaps: z.array(z.string()),
  summary: z.string().optional(),
});

export const ScoreResultSchema = z.object({
  combinedScore: z.number().min(0).max(100),
  keywordCoverage: z.number().min(0).max(100),
  aiScore: z.number().min(0).max(100),
  gaps: z.array(z.string()),
  matchedMustHaves: z.array(z.string()),
  missingSupportedMustHaves: z.array(z.string()),
});

export type ScoreResult = z.infer<typeof ScoreResultSchema>;

export const CoverLetterSchema = z.object({
  subject: z.string().min(1),
  greeting: z.string().min(1),
  paragraphs: z.array(z.string().min(1)).min(2).max(5),
  signoff: z.string().min(1),
});

export type CoverLetter = z.infer<typeof CoverLetterSchema>;

export const AgentLogEntrySchema = z.object({
  attempt: z.number().int().min(0),
  step: z.enum(["analyze", "select", "rewrite", "verify", "score", "loop", "cover_letter"]),
  status: z.enum(["started", "completed", "warning", "error"]),
  message: z.string(),
  data: z.unknown().optional(),
  timestamp: z.string(),
});

export type AgentLogEntry = z.infer<typeof AgentLogEntrySchema>;

export const TailorResponseSchema = z.object({
  tailoredResume: MasterResumeSchema,
  analysis: JobAnalysisSchema,
  score: ScoreResultSchema,
  verifyIssues: z.array(VerifyIssueSchema),
  attemptsUsed: z.number().int().min(1).max(3),
  coverLetter: CoverLetterSchema.optional(),
  log: z.array(AgentLogEntrySchema),
});

export type TailorResponse = z.infer<typeof TailorResponseSchema>;
