import { z } from "zod";
import { AiObservationSchema, ExtractedFactSchema, FactIdSchema } from "./facts.js";

const ContactSchema = z.object({
  fact_id: FactIdSchema,
  full_name: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  location_text: z.string().optional(),
  linkedin_url: z.string().url().optional(),
  portfolio_url: z.string().url().optional(),
  other_links: z.array(z.string().url()).default([]),
});

const DatedRangeSchema = z.object({
  start: z.string().optional(),
  end: z.string().optional(),
  is_current: z.boolean().default(false),
  raw_text: z.string().optional(),
});

const BulletFactSchema = z.object({
  fact_id: FactIdSchema,
  text: z.string().min(1),
});

const EmploymentRoleSchema = z.object({
  fact_id: FactIdSchema,
  title: z.string().min(1),
  company: z.string().min(1),
  location_text: z.string().optional(),
  dates: DatedRangeSchema,
  bullets: z.array(BulletFactSchema).default([]),
});

const EducationEntrySchema = z.object({
  fact_id: FactIdSchema,
  institution: z.string().min(1),
  credential: z.string().optional(),
  field_of_study: z.string().optional(),
  dates: DatedRangeSchema.optional(),
  details: z.array(BulletFactSchema).default([]),
});

const CertificationEntrySchema = z.object({
  fact_id: FactIdSchema,
  name: z.string().min(1),
  issuer: z.string().optional(),
  date_text: z.string().optional(),
  credential_id: z.string().optional(),
});

const SkillEntrySchema = z.object({
  fact_id: FactIdSchema,
  name: z.string().min(1),
  category: z.enum(["technical", "soft", "tool", "domain", "other"]).default("other"),
});

const ProjectEntrySchema = z.object({
  fact_id: FactIdSchema,
  name: z.string().min(1),
  description: z.string().optional(),
  dates: DatedRangeSchema.optional(),
  bullets: z.array(BulletFactSchema).default([]),
});

const LanguageEntrySchema = z.object({
  fact_id: FactIdSchema,
  language: z.string().min(1),
  proficiency_text: z.string().optional(),
});

const PublicationEntrySchema = z.object({
  fact_id: FactIdSchema,
  title: z.string().min(1),
  venue: z.string().optional(),
  date_text: z.string().optional(),
  url: z.string().url().optional(),
});

const MembershipEntrySchema = z.object({
  fact_id: FactIdSchema,
  organization: z.string().min(1),
  role: z.string().optional(),
  dates: DatedRangeSchema.optional(),
});

const FormattingIssueSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(["info", "warning", "error"]),
  message: z.string().min(1),
  related_fact_ids: z.array(FactIdSchema).default([]),
});

/**
 * Canonical resume produced by Agent 1.
 * Every extractable item carries an immutable fact_id.
 */
export const CanonicalResumeSchema = z.object({
  schema_version: z.literal("1.0.0"),
  document: z.object({
    source_filename: z.string().min(1),
    mime_type: z.string().min(1),
    page_count: z.number().int().nonnegative().optional(),
    sha256: z.string().min(1).optional(),
  }),
  contact: ContactSchema.optional(),
  summary: z
    .object({
      fact_id: FactIdSchema,
      text: z.string().min(1),
    })
    .optional(),
  employment: z.array(EmploymentRoleSchema).default([]),
  education: z.array(EducationEntrySchema).default([]),
  qualifications: z.array(BulletFactSchema).default([]),
  certifications: z.array(CertificationEntrySchema).default([]),
  technical_skills: z.array(SkillEntrySchema).default([]),
  soft_skills: z.array(SkillEntrySchema).default([]),
  projects: z.array(ProjectEntrySchema).default([]),
  internships: z.array(EmploymentRoleSchema).default([]),
  leadership: z.array(BulletFactSchema).default([]),
  achievements: z.array(BulletFactSchema).default([]),
  memberships: z.array(MembershipEntrySchema).default([]),
  research_publications: z.array(PublicationEntrySchema).default([]),
  languages: z.array(LanguageEntrySchema).default([]),
  additional_experience: z.array(BulletFactSchema).default([]),
  extracted_facts: z.array(ExtractedFactSchema).default([]),
  ai_observations: z.array(AiObservationSchema).default([]),
  formatting_issues: z.array(FormattingIssueSchema).default([]),
});
export type CanonicalResume = z.infer<typeof CanonicalResumeSchema>;

/** Target role context supplied by the user (Agent 0 / 4). */
export const TargetRoleContextSchema = z.object({
  target_job_title: z.string().optional(),
  target_company: z.string().optional(),
  target_industry: z.string().optional(),
  country: z.string().optional(),
  city: z.string().optional(),
  seniority: z.string().optional(),
  salary_range: z
    .object({
      min: z.number().nonnegative().optional(),
      max: z.number().nonnegative().optional(),
      currency: z.string().default("USD"),
    })
    .optional(),
  job_description_text: z.string().optional(),
  job_description_r2_key: z.string().optional(),
});
export type TargetRoleContext = z.infer<typeof TargetRoleContextSchema>;
