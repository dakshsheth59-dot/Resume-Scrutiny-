import type {
  AgentConflict,
  Agent2AtsStructureResult,
  Agent3ExperienceResult,
  Agent4JobMarketResult,
  Agent5SkillsGapResult,
  Agent6ConsistencyResult,
  Agent7RewriteResult,
  Agent8ReportResult,
  AssessmentScoreResult,
  ApprovalStatus,
  CanonicalResume,
  RewriteDiffItem,
  RewriteVariant,
  TargetRoleContext,
} from "@resume-scrutiny/shared-schemas";

export type View =
  | { name: "home" }
  | { name: "new" }
  | { name: "assessment"; assessmentId: string; tab?: AssessmentTab };

export type AssessmentTab =
  | "progress"
  | "scores"
  | "findings"
  | "clarifications"
  | "rewrites"
  | "exports";

export type AssessmentStatus =
  | "draft"
  | "uploaded"
  | "extracted"
  | "running"
  | "completed"
  | "failed"
  | "deleted"
  | string;

export interface AssessmentSummary {
  assessment_id: string;
  status: AssessmentStatus;
  target_job_title?: string | null;
  target_company?: string | null;
  created_at?: string;
  updated_at?: string;
  completed_at?: string | null;
}

export interface AgentExecution {
  execution_id: string;
  agent_id: string;
  stage: number;
  status: string;
  error_message?: string | null;
  created_at?: string;
  completed_at?: string | null;
}

export interface ReportArtifact {
  artifact_id: string;
  assessment_id: string;
  user_id: string;
  kind: "excel" | "pdf" | "docx" | "markdown" | string;
  r2_key: string;
  mime_type: string;
  byte_size?: number | null;
  created_at?: string;
}

export interface RewriteProposal {
  proposal_id: string;
  variant: RewriteVariant | string;
  diffs: RewriteDiffItem[];
  created_at?: string;
  updated_at?: string;
}

export interface AgentBundle {
  agent_0_orchestrator?: { conflicts?: AgentConflict[] };
  agent_1_extraction?: { agent_id: string; resume?: CanonicalResume };
  agent_2_ats_structure?: Agent2AtsStructureResult;
  agent_3_experience?: Agent3ExperienceResult;
  agent_4_job_market?: Agent4JobMarketResult;
  agent_5_skills_gap?: Agent5SkillsGapResult;
  agent_6_consistency?: Agent6ConsistencyResult;
  agent_7_rewriter?: Agent7RewriteResult;
  agent_8_report?: Agent8ReportResult;
  [key: string]: unknown;
}

export interface AssessmentDetail {
  assessment: AssessmentSummary & Record<string, unknown>;
  document?: Record<string, unknown> | null;
  extracted_resume?: CanonicalResume | null;
  scores?: AssessmentScoreResult | null;
  agents?: AgentBundle;
  agent_executions?: AgentExecution[];
  rewrite_proposals?: RewriteProposal[];
  artifacts?: ReportArtifact[];
  targets?: TargetRoleContext[];
}

export interface TargetFormValues {
  target_job_title: string;
  target_company: string;
  target_industry: string;
  country: string;
  city: string;
  seniority: string;
  salary_min: string;
  salary_max: string;
  salary_currency: string;
  job_description_text: string;
}

export interface ClarificationAnswer {
  target_fact_id: string;
  clarification_text: string;
  question_id?: string;
}

export type DiffApproval = ApprovalStatus;

export const AGENT_META: Array<{
  id: string;
  number: number;
  label: string;
  stage: number;
}> = [
  { id: "agent_0_orchestrator", number: 0, label: "Orchestrator", stage: 3 },
  { id: "agent_1_extraction", number: 1, label: "Extraction", stage: 1 },
  { id: "agent_2_ats_structure", number: 2, label: "ATS & Structure", stage: 2 },
  { id: "agent_3_experience", number: 3, label: "Experience", stage: 2 },
  { id: "agent_4_job_market", number: 4, label: "Job Market", stage: 2 },
  { id: "agent_5_skills_gap", number: 5, label: "Skills Gap", stage: 3 },
  { id: "agent_6_consistency", number: 6, label: "Consistency", stage: 2 },
  { id: "agent_7_rewriter", number: 7, label: "Rewriter", stage: 3 },
  { id: "agent_8_report", number: 8, label: "Recruiter Report", stage: 4 },
];

export const SCORE_CATEGORY_LABELS: Record<string, string> = {
  resume_structure_readability: "Structure & readability",
  ats_compatibility: "ATS compatibility",
  professional_experience: "Professional experience",
  achievement_quality: "Achievement quality",
  skills_qualifications: "Skills & qualifications",
  target_role_alignment: "Target role alignment",
  career_progression_clarity: "Career progression",
};

export const VARIANT_LABELS: Record<string, string> = {
  general_professional: "General professional",
  ats_optimised: "ATS optimised",
  job_specific: "Job specific",
  leadership_focused: "Leadership focused",
  industry_specific: "Industry specific",
};

export const SENIORITY_OPTIONS = [
  { value: "", label: "Select level" },
  { value: "internship", label: "Internship" },
  { value: "entry", label: "Entry" },
  { value: "mid", label: "Mid" },
  { value: "senior", label: "Senior" },
  { value: "lead", label: "Lead" },
  { value: "manager", label: "Manager" },
  { value: "director", label: "Director" },
  { value: "executive", label: "Executive" },
] as const;
