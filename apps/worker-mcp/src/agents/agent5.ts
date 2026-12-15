import {
  Agent5SkillsGapResultSchema,
  type Agent4JobMarketResult,
  type Agent5SkillsGapResult,
  type CanonicalResume,
  type SkillEvidenceTier,
  type TargetRoleContext,
} from "@resume-scrutiny/shared-schemas";
import { matchTaxonomyProfiles } from "../job-market/taxonomy.js";

function corpus(resume: CanonicalResume): string {
  return [
    resume.summary?.text ?? "",
    ...resume.employment.flatMap((r) => r.bullets.map((b) => b.text)),
    ...resume.technical_skills.map((s) => s.name),
    ...resume.projects.flatMap((p) => [p.name, ...(p.bullets?.map((b) => b.text) ?? [])]),
  ]
    .join("\n")
    .toLowerCase();
}

function classifySkill(
  skill: string,
  resume: CanonicalResume,
): { tier: SkillEvidenceTier; fact_ids: string[] } {
  const needle = skill.toLowerCase();
  const skillHit = [...resume.technical_skills, ...resume.soft_skills].find(
    (s) =>
      s.name.toLowerCase() === needle ||
      s.name.toLowerCase().includes(needle) ||
      needle.includes(s.name.toLowerCase()),
  );
  const evidencedBullets = resume.employment.flatMap((r) =>
    r.bullets.filter((b) => b.text.toLowerCase().includes(needle)),
  );
  const mentionedInText = corpus(resume).includes(needle);

  if (skillHit && evidencedBullets.length > 0) {
    return {
      tier: "Demonstrated",
      fact_ids: [skillHit.fact_id, ...evidencedBullets.map((b) => b.fact_id)],
    };
  }
  if (evidencedBullets.length > 0) {
    return {
      tier: "Partially demonstrated",
      fact_ids: evidencedBullets.map((b) => b.fact_id),
    };
  }
  if (skillHit) {
    return {
      tier: "Mentioned but not sufficiently evidenced",
      fact_ids: [skillHit.fact_id],
    };
  }
  if (mentionedInText) {
    const anchor =
      resume.employment[0]?.fact_id ??
      resume.extracted_facts[0]?.fact_id ??
      "fact_skill_mention_1";
    return {
      tier: "Partially demonstrated",
      fact_ids: [anchor],
    };
  }
  return {
    tier: "Missing or not demonstrated",
    fact_ids: [],
  };
}

/**
 * Agent 5 — skills gap & career development.
 * 5-tier skill matrix, role-justified certifications, 30/60/90/6-month plan.
 */
export function runAgent5SkillsGap(input: {
  resume: CanonicalResume;
  targets: TargetRoleContext[];
  agent4?: Agent4JobMarketResult;
}): Agent5SkillsGapResult {
  const primary =
    input.targets[0] ??
    ({ target_job_title: "Software Engineer" } satisfies TargetRoleContext);
  const taxonomy = matchTaxonomyProfiles(
    primary.target_job_title,
    primary.target_industry,
  );
  const profile = taxonomy[0]!;

  const focusSkills = unique([
    ...profile.required_skills,
    ...profile.preferred_skills,
    ...(input.agent4?.assessments[0]?.role_specific_fit.gaps.map((g) => {
      const m = g.summary.match(/"([^"]+)"/);
      return m?.[1] ?? "";
    }) ?? []),
  ]).filter(Boolean);

  const skill_matrix: Agent5SkillsGapResult["skill_matrix"] = focusSkills.map(
    (skill) => {
      const classified = classifySkill(skill, input.resume);
      const relevantRequired = profile.required_skills.some(
        (s) => s.toLowerCase() === skill.toLowerCase(),
      );
      return {
        skill,
        tier: classified.tier,
        evidence:
          classified.fact_ids.length > 0
            ? { fact_ids: classified.fact_ids }
            : undefined,
        role_relevance: relevantRequired
          ? `Required for ${primary.target_job_title ?? profile.role_key} readiness.`
          : `Preferred/adjacent skill for ${primary.target_job_title ?? profile.role_key}.`,
      };
    },
  );

  // Mark N/A for soft taxonomy skills clearly irrelevant when industry mismatches hard.
  if (
    primary.target_industry &&
    !profile.industry_hints.some((h) =>
      primary.target_industry!.toLowerCase().includes(h),
    )
  ) {
    skill_matrix.push({
      skill: "Industry-specific domain toolkit",
      tier: "Not applicable",
      role_relevance:
        "Bundled taxonomy industry hints do not strongly match the stated target industry; treat domain toolkit as situational.",
    });
  }

  const gapSkills = skill_matrix
    .filter(
      (s) =>
        s.tier === "Missing or not demonstrated" ||
        s.tier === "Mentioned but not sufficiently evidenced",
    )
    .map((s) => s.skill);

  const certifications = profile.certifications.map((c) => ({
    name: c.name,
    priority: c.priority,
    role_relevance_justification: c.justification,
    related_skill_gaps: gapSkills.filter((g) =>
      c.justification.toLowerCase().includes(g.toLowerCase().slice(0, 4)),
    ),
  }));

  // If gaps remain uncovered by cert related_skill_gaps, still keep certs with empty related list.
  const criticalGaps = gapSkills.slice(0, 3);
  const development_plan = {
    day_30: [
      criticalGaps[0]
        ? `Complete a hands-on mini-project demonstrating ${criticalGaps[0]} and document outcomes with metrics you can verify.`
        : "Audit current resume bullets and list measurable outcomes you can confirm without inventing numbers.",
      "Draft a role-targeted skills inventory mapped to the chosen job title.",
    ],
    day_60: [
      criticalGaps[1]
        ? `Take a structured course/lab covering ${criticalGaps[1]} and publish a short write-up of what you built.`
        : "Ship a second portfolio artifact aligned to the target role's preferred skills.",
      certifications[0]
        ? `Begin study plan for ${certifications[0].name} (${certifications[0].priority} priority).`
        : "Identify one role-justified certification and schedule study blocks.",
    ],
    day_90: [
      criticalGaps[2]
        ? `Lead or contribute to a practical initiative using ${criticalGaps[2]} and capture before/after impact.`
        : "Refine achievement bullets with confirmed metrics from the 30/60-day projects.",
      "Mock interview focusing on role-specific scenario questions.",
    ],
    month_6: [
      certifications[0]
        ? `Sit for or complete ${certifications[0].name} if still role-critical.`
        : "Complete one industry-recognized certification aligned to the target role.",
      "Re-run skills-gap assessment and update the 5-tier matrix with newly evidenced skills only.",
      "Expand network conversations with practitioners in the target role (informational, not fabricated claims).",
    ],
  };

  return Agent5SkillsGapResultSchema.parse({
    agent_id: "agent_5_skills_gap",
    skill_matrix,
    certifications,
    development_plan,
  });
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const key = v.toLowerCase();
    if (!v || seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}
