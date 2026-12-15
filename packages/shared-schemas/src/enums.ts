import { z } from "zod";

/** Agent execution lifecycle tracked in D1 `agent_executions`. */
export const AgentExecutionStatusSchema = z.enum([
  "pending",
  "running",
  "completed",
  "failed",
  "conflict_detected",
]);
export type AgentExecutionStatus = z.infer<typeof AgentExecutionStatusSchema>;

/** Agents 0–8 identifiers. */
export const AgentIdSchema = z.enum([
  "agent_0_orchestrator",
  "agent_1_extraction",
  "agent_2_ats_structure",
  "agent_3_experience",
  "agent_4_job_market",
  "agent_5_skills_gap",
  "agent_6_consistency",
  "agent_7_rewriter",
  "agent_8_report",
]);
export type AgentId = z.infer<typeof AgentIdSchema>;

/**
 * Consistency / credibility classifications (Agent 6).
 * Never use fraud / dishonest / deceptive labels.
 */
export const CredibilityClassificationSchema = z.enum([
  "Verified against supplied documentation",
  "Internally consistent",
  "Requires clarification",
  "Unsupported claim",
  "Potential discrepancy",
]);
export type CredibilityClassification = z.infer<
  typeof CredibilityClassificationSchema
>;

/** 5-tier skills demonstration scale (Agent 5). */
export const SkillEvidenceTierSchema = z.enum([
  "Demonstrated",
  "Mentioned but not sufficiently evidenced",
  "Partially demonstrated",
  "Missing or not demonstrated",
  "Not applicable",
]);
export type SkillEvidenceTier = z.infer<typeof SkillEvidenceTierSchema>;

/** Bullet classification (Agent 3). */
export const BulletClassificationSchema = z.enum([
  "Accomplishment",
  "Hybrid",
  "Activity/Duty only",
]);
export type BulletClassification = z.infer<typeof BulletClassificationSchema>;

/** Career development recommendation priority. */
export const RecommendationPrioritySchema = z.enum([
  "Critical",
  "High",
  "Medium",
]);
export type RecommendationPriority = z.infer<typeof RecommendationPrioritySchema>;

/** Resume rewrite variant kinds (Agent 7). */
export const RewriteVariantSchema = z.enum([
  "general_professional",
  "ats_optimised",
  "job_specific",
  "leadership_focused",
  "industry_specific",
]);
export type RewriteVariant = z.infer<typeof RewriteVariantSchema>;

/** Diff approval state for rewrite proposals. */
export const ApprovalStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

/** Insight provenance label (Agent 8 + scoring). */
export const InsightKindSchema = z.enum([
  "objective_finding",
  "subjective_judgement",
]);
export type InsightKind = z.infer<typeof InsightKindSchema>;

/** Deterministic scoring confidence. */
export const ConfidenceLevelSchema = z.enum(["High", "Medium", "Low"]);
export type ConfidenceLevel = z.infer<typeof ConfidenceLevelSchema>;

/** Scoring category keys matching the weighted rubric. */
export const ScoreCategoryKeySchema = z.enum([
  "resume_structure_readability",
  "ats_compatibility",
  "professional_experience",
  "achievement_quality",
  "skills_qualifications",
  "target_role_alignment",
  "career_progression_clarity",
]);
export type ScoreCategoryKey = z.infer<typeof ScoreCategoryKeySchema>;

/** Marker when evidence is insufficient — never invent a numeric score. */
export const INSUFFICIENT_EVIDENCE = "INSUFFICIENT_EVIDENCE" as const;
export const InsufficientEvidenceSchema = z.literal(INSUFFICIENT_EVIDENCE);

/** Supported resume MIME types. */
export const ResumeMimeTypeSchema = z.enum([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
export type ResumeMimeType = z.infer<typeof ResumeMimeTypeSchema>;

/** Max upload size in bytes (10 MB). */
export const MAX_RESUME_BYTES = 10 * 1024 * 1024;

/** Assessment workflow stage numbers. */
export const WorkflowStageSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);
export type WorkflowStage = z.infer<typeof WorkflowStageSchema>;
