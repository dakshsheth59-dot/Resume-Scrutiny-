import { z } from "zod";
import {
  ApprovalStatusSchema,
  BulletClassificationSchema,
  CredibilityClassificationSchema,
  InsightKindSchema,
  RecommendationPrioritySchema,
  RewriteVariantSchema,
  SkillEvidenceTierSchema,
} from "./enums.js";
import { EvidenceCitationSchema, FactIdSchema } from "./facts.js";
import { CanonicalResumeSchema, TargetRoleContextSchema } from "./canonical-resume.js";

const CitedFindingSchema = z.object({
  finding_id: z.string().min(1),
  summary: z.string().min(1),
  evidence: EvidenceCitationSchema,
  kind: InsightKindSchema.default("objective_finding"),
});

/** Agent 1 output wrapper. */
export const Agent1ExtractionResultSchema = z.object({
  agent_id: z.literal("agent_1_extraction"),
  resume: CanonicalResumeSchema,
});
export type Agent1ExtractionResult = z.infer<typeof Agent1ExtractionResultSchema>;

/** Agent 2 — ATS & structure auditor. */
export const Agent2AtsStructureResultSchema = z.object({
  agent_id: z.literal("agent_2_ats_structure"),
  structure_score_input: z.object({
    section_coverage: z.number().min(0).max(100).optional(),
    heading_clarity: z.number().min(0).max(100).optional(),
    formatting_consistency: z.number().min(0).max(100).optional(),
    readability: z.number().min(0).max(100).optional(),
  }),
  ats_compatibility: z.object({
    parsability_risk_flags: z.array(
      z.object({
        code: z.string(),
        message: z.string(),
        evidence: EvidenceCitationSchema.optional(),
      }),
    ),
    keyword_gaps: z.array(z.string()).default([]),
    keyword_matches: z.array(z.string()).default([]),
    file_compatibility_notes: z.array(z.string()).default([]),
    disclaimer:
      z.literal(
        "ATS compatibility is assessed via structural/parsing criteria only; this does not replicate proprietary ATS vendor scoring algorithms.",
      ),
  }),
  findings: z.array(CitedFindingSchema).default([]),
});
export type Agent2AtsStructureResult = z.infer<typeof Agent2AtsStructureResultSchema>;

/** Agent 3 — experience & achievements. */
export const Agent3ExperienceResultSchema = z.object({
  agent_id: z.literal("agent_3_experience"),
  roles: z.array(
    z.object({
      employment_fact_id: FactIdSchema,
      responsibilities: z.array(CitedFindingSchema).default([]),
      achievements: z.array(CitedFindingSchema).default([]),
      leadership_signals: z.array(CitedFindingSchema).default([]),
      bullets: z.array(
        z.object({
          bullet_fact_id: FactIdSchema,
          classification: BulletClassificationSchema,
          notes: z.string().optional(),
        }),
      ),
    }),
  ),
  clarification_questions: z.array(
    z.object({
      question_id: z.string().min(1),
      target_fact_id: FactIdSchema,
      question: z.string().min(1),
      rationale: z.string().min(1),
    }),
  ),
  progression_notes: z.array(CitedFindingSchema).default([]),
});
export type Agent3ExperienceResult = z.infer<typeof Agent3ExperienceResultSchema>;

/** Agent 4 — job market & role suitability (per target role). */
export const RoleSuitabilityAssessmentSchema = z.object({
  target: TargetRoleContextSchema,
  general_employability_notes: z.array(CitedFindingSchema).default([]),
  role_specific_fit: z.object({
    required_qualifications_coverage: z.array(CitedFindingSchema).default([]),
    skills_match: z.array(CitedFindingSchema).default([]),
    gaps: z.array(CitedFindingSchema).default([]),
    emerging_skills: z.array(z.string()).default([]),
  }),
  suitability_score_input: z.number().min(0).max(100).optional(),
  data_sources_used: z.array(z.string()).default([]),
});

export const Agent4JobMarketResultSchema = z.object({
  agent_id: z.literal("agent_4_job_market"),
  assessments: z.array(RoleSuitabilityAssessmentSchema).min(1),
});
export type Agent4JobMarketResult = z.infer<typeof Agent4JobMarketResultSchema>;

/** Agent 5 — skills gap & career development. */
export const Agent5SkillsGapResultSchema = z.object({
  agent_id: z.literal("agent_5_skills_gap"),
  skill_matrix: z.array(
    z.object({
      skill: z.string().min(1),
      tier: SkillEvidenceTierSchema,
      evidence: EvidenceCitationSchema.optional(),
      role_relevance: z.string().min(1),
    }),
  ),
  certifications: z.array(
    z.object({
      name: z.string().min(1),
      priority: RecommendationPrioritySchema,
      role_relevance_justification: z.string().min(1),
      related_skill_gaps: z.array(z.string()).default([]),
    }),
  ),
  development_plan: z.object({
    day_30: z.array(z.string()).default([]),
    day_60: z.array(z.string()).default([]),
    day_90: z.array(z.string()).default([]),
    month_6: z.array(z.string()).default([]),
  }),
});
export type Agent5SkillsGapResult = z.infer<typeof Agent5SkillsGapResultSchema>;

/** Agent 6 — consistency / credibility (strict enum labels only). */
export const Agent6ConsistencyResultSchema = z.object({
  agent_id: z.literal("agent_6_consistency"),
  findings: z.array(
    z.object({
      finding_id: z.string().min(1),
      classification: CredibilityClassificationSchema,
      summary: z.string().min(1),
      evidence: EvidenceCitationSchema,
      supporting_documentation_checked: z.boolean().default(false),
    }),
  ),
});
export type Agent6ConsistencyResult = z.infer<typeof Agent6ConsistencyResultSchema>;

/** Agent 7 — rewrite proposals. */
export const RewriteDiffItemSchema = z.object({
  diff_id: z.string().min(1),
  section: z.string().min(1),
  original_text: z.string(),
  proposed_text: z.string().min(1),
  rationale: z.string().min(1),
  source_fact_ids: z.array(FactIdSchema).min(1),
  metric_verification_check: z.object({
    passed: z.boolean(),
    invented_metrics_detected: z.array(z.string()).default([]),
    notes: z.string().optional(),
  }),
  approval_status: ApprovalStatusSchema.default("pending"),
  variant: RewriteVariantSchema,
});
export type RewriteDiffItem = z.infer<typeof RewriteDiffItemSchema>;

export const Agent7RewriteResultSchema = z.object({
  agent_id: z.literal("agent_7_rewriter"),
  variant: RewriteVariantSchema,
  diffs: z.array(RewriteDiffItemSchema),
});
export type Agent7RewriteResult = z.infer<typeof Agent7RewriteResultSchema>;

/** Agent 8 — recruiter synthesis (10 questions). */
export const RecruiterPerspectiveQuestionSchema = z.enum([
  "professional_positioning",
  "strongest_capabilities",
  "employer_value_proposition",
  "best_matching_job_roles",
  "biggest_professional_weaknesses",
  "recruiter_concerns",
  "adequacy_of_demonstrated_achievements",
  "career_progression_logic",
  "critical_missing_information",
  "priority_fixes_before_applying",
]);

export const Agent8ReportResultSchema = z.object({
  agent_id: z.literal("agent_8_report"),
  recruiter_perspective: z.array(
    z.object({
      question: RecruiterPerspectiveQuestionSchema,
      answer: z.string().min(1),
      kind: InsightKindSchema,
      evidence: EvidenceCitationSchema.optional(),
    }),
  ),
  executive_summary: z.string().min(1),
  excel_r2_key: z.string().optional(),
  pdf_r2_key: z.string().optional(),
});
export type Agent8ReportResult = z.infer<typeof Agent8ReportResultSchema>;

/** Orchestrator conflict log entry (Stage 3 QA gate). */
export const AgentConflictSchema = z.object({
  conflict_id: z.string().min(1),
  agents_involved: z.array(z.string()).min(2),
  topic: z.string().min(1),
  summary: z.string().min(1),
  related_fact_ids: z.array(FactIdSchema).default([]),
});
export type AgentConflict = z.infer<typeof AgentConflictSchema>;

/** Discriminated union of agent payloads. */
export const AgentResultSchema = z.discriminatedUnion("agent_id", [
  Agent1ExtractionResultSchema,
  Agent2AtsStructureResultSchema,
  Agent3ExperienceResultSchema,
  Agent4JobMarketResultSchema,
  Agent5SkillsGapResultSchema,
  Agent6ConsistencyResultSchema,
  Agent7RewriteResultSchema,
  Agent8ReportResultSchema,
]);
export type AgentResult = z.infer<typeof AgentResultSchema>;
