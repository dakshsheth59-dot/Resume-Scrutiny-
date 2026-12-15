import {
  Agent4JobMarketResultSchema,
  type Agent4JobMarketResult,
  type CanonicalResume,
  type TargetRoleContext,
} from "@resume-scrutiny/shared-schemas";
import type { JobApiConfig } from "../job-market/api-adapter.js";
import { researchRoleMarket } from "../job-market/research.js";

function resumeSkillEntries(
  resume: CanonicalResume,
): Array<{ name: string; fact_id: string }> {
  return [
    ...resume.technical_skills,
    ...resume.soft_skills,
    ...resume.certifications.map((c) => ({ name: c.name, fact_id: c.fact_id })),
  ];
}

function evidenceCorpus(resume: CanonicalResume): string {
  return [
    resume.summary?.text ?? "",
    ...resume.employment.flatMap((r) => [
      r.title,
      r.company,
      ...r.bullets.map((b) => b.text),
    ]),
    ...resume.technical_skills.map((s) => s.name),
    ...resume.soft_skills.map((s) => s.name),
    ...resume.certifications.map((c) => c.name),
    ...resume.education.map((e) => e.credential ?? e.institution),
  ]
    .join("\n")
    .toLowerCase();
}

function anchorFactIds(resume: CanonicalResume): string[] {
  if (resume.employment[0]?.fact_id) return [resume.employment[0].fact_id];
  if (resume.extracted_facts[0]?.fact_id) return [resume.extracted_facts[0].fact_id];
  if (resume.contact?.fact_id) return [resume.contact.fact_id];
  return ["fact_role_anchor_1"];
}

function skillPresent(
  skill: string,
  skills: Array<{ name: string; fact_id: string }>,
  corpus: string,
  resume: CanonicalResume,
): { matched: boolean; fact_ids: string[] } {
  const needle = skill.toLowerCase();
  const direct = skills.filter(
    (s) =>
      s.name.toLowerCase() === needle ||
      s.name.toLowerCase().includes(needle) ||
      needle.includes(s.name.toLowerCase()),
  );
  if (direct.length > 0) {
    return { matched: true, fact_ids: direct.map((d) => d.fact_id) };
  }
  if (corpus.includes(needle)) {
    return { matched: true, fact_ids: anchorFactIds(resume) };
  }
  return { matched: false, fact_ids: [] };
}

/**
 * Agent 4 — job market & role suitability.
 * Produces a separate assessment object per target role.
 */
export async function runAgent4JobMarket(input: {
  resume: CanonicalResume;
  targets: TargetRoleContext[];
  apiConfig?: JobApiConfig;
}): Promise<Agent4JobMarketResult> {
  const targets =
    input.targets.length > 0
      ? input.targets
      : [{ target_job_title: "Software Engineer" } satisfies TargetRoleContext];

  const skills = resumeSkillEntries(input.resume);
  const corpus = evidenceCorpus(input.resume);
  const assessments: Agent4JobMarketResult["assessments"] = [];

  for (const target of targets) {
    const research = await researchRoleMarket(target, input.apiConfig ?? {});
    const required_qualifications_coverage: Agent4JobMarketResult["assessments"][number]["role_specific_fit"]["required_qualifications_coverage"] =
      [];
    const skills_match: Agent4JobMarketResult["assessments"][number]["role_specific_fit"]["skills_match"] =
      [];
    const gaps: Agent4JobMarketResult["assessments"][number]["role_specific_fit"]["gaps"] =
      [];

    let matched = 0;
    for (const skill of research.required_skills) {
      const hit = skillPresent(skill, skills, corpus, input.resume);
      if (hit.matched) {
        matched += 1;
        skills_match.push({
          finding_id: `a4_match_${skills_match.length + 1}`,
          summary: `Candidate evidence covers required skill "${skill}".`,
          evidence: { fact_ids: hit.fact_ids },
          kind: "objective_finding",
        });
      } else {
        gaps.push({
          finding_id: `a4_gap_${gaps.length + 1}`,
          summary: `Required skill "${skill}" not evidenced in resume facts.`,
          evidence: { fact_ids: anchorFactIds(input.resume) },
          kind: "objective_finding",
        });
      }
    }

    for (const q of research.parsed_jd?.qualifications ?? []) {
      const present = corpus.includes(q.toLowerCase().slice(0, 40));
      required_qualifications_coverage.push({
        finding_id: `a4_qual_${required_qualifications_coverage.length + 1}`,
        summary: present
          ? `Qualification language appears covered: "${q.slice(0, 120)}"`
          : `Qualification may be unmet or unstated: "${q.slice(0, 120)}"`,
        evidence: { fact_ids: anchorFactIds(input.resume) },
        kind: present ? "objective_finding" : "subjective_judgement",
      });
    }

    const denom = Math.max(1, research.required_skills.length);
    const suitability_score_input = Math.round((matched / denom) * 100);

    assessments.push({
      target,
      general_employability_notes: [
        {
          finding_id: "a4_employability_roles",
          summary: `Extracted employment roles: ${input.resume.employment.length}. This is general employability context, separate from role-specific fit.`,
          evidence: {
            fact_ids:
              input.resume.employment.length > 0
                ? input.resume.employment.map((r) => r.fact_id)
                : anchorFactIds(input.resume),
          },
          kind: "objective_finding",
        },
      ],
      role_specific_fit: {
        required_qualifications_coverage,
        skills_match,
        gaps,
        emerging_skills: research.emerging_skills,
      },
      suitability_score_input,
      data_sources_used: research.data_sources_used,
    });
  }

  return Agent4JobMarketResultSchema.parse({
    agent_id: "agent_4_job_market",
    assessments,
  });
}

/** Compare resume against a single JD text (MCP helper surface). */
export async function compareJobDescription(input: {
  resume: CanonicalResume;
  job_description_text: string;
  target_job_title?: string;
  apiConfig?: JobApiConfig;
}): Promise<Agent4JobMarketResult> {
  return runAgent4JobMarket({
    resume: input.resume,
    targets: [
      {
        target_job_title: input.target_job_title,
        job_description_text: input.job_description_text,
      },
    ],
    apiConfig: input.apiConfig,
  });
}
