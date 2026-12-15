import {
  INSUFFICIENT_EVIDENCE,
  buildCategoryInputs,
  computeAssessmentScores,
  type Agent2AtsStructureResult,
  type Agent3ExperienceResult,
  type Agent6ConsistencyResult,
  type AssessmentScoreResult,
  type CategoryScoreValue,
} from "@resume-scrutiny/shared-schemas";

function avg(nums: number[]): number | typeof INSUFFICIENT_EVIDENCE {
  if (nums.length === 0) return INSUFFICIENT_EVIDENCE;
  return Number(
    (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2),
  );
}

/**
 * Deterministic scoring bridge from Agents 2/3/6 sub-rubrics.
 * Categories without evidence (e.g. target-role until Agent 4) stay INSUFFICIENT_EVIDENCE.
 */
export function scoreFromCoreAgents(input: {
  agent2: Agent2AtsStructureResult;
  agent3: Agent3ExperienceResult;
  agent6: Agent6ConsistencyResult;
  skillFactIds?: string[];
}): AssessmentScoreResult {
  const s = input.agent2.structure_score_input;
  const structureParts = [
    s.section_coverage,
    s.heading_clarity,
    s.formatting_consistency,
    s.readability,
  ].filter((n): n is number => typeof n === "number");

  const structureScore = avg(structureParts);

  const flagPenalty = Math.min(
    40,
    input.agent2.ats_compatibility.parsability_risk_flags.length * 8,
  );
  const atsBase =
    typeof structureScore === "number" ? structureScore : 50;
  const atsScore = Math.max(0, Math.round(atsBase - flagPenalty));

  const allBullets = input.agent3.roles.flatMap((r) => r.bullets);
  let experienceScore: CategoryScoreValue = INSUFFICIENT_EVIDENCE;
  let achievementScore: CategoryScoreValue = INSUFFICIENT_EVIDENCE;
  if (input.agent3.roles.length > 0) {
    experienceScore = Math.min(
      100,
      40 + input.agent3.roles.length * 15 + allBullets.length * 3,
    );
  }
  if (allBullets.length > 0) {
    const accomplishments = allBullets.filter(
      (b) => b.classification === "Accomplishment",
    ).length;
    const hybrids = allBullets.filter((b) => b.classification === "Hybrid").length;
    achievementScore = Math.round(
      ((accomplishments * 100 + hybrids * 70) / allBullets.length),
    );
  }

  const riskHits = input.agent6.findings.filter(
    (f) =>
      f.classification === "Potential discrepancy" ||
      f.classification === "Unsupported claim",
  ).length;
  const progressionBase =
    input.agent3.progression_notes.length > 0 ? 75 : INSUFFICIENT_EVIDENCE;
  const progressionScore: CategoryScoreValue =
    typeof progressionBase === "number"
      ? Math.max(0, progressionBase - riskHits * 10)
      : INSUFFICIENT_EVIDENCE;

  const skillsScore: CategoryScoreValue =
    (input.skillFactIds?.length ?? 0) > 0
      ? Math.min(100, 50 + (input.skillFactIds!.length) * 5)
      : INSUFFICIENT_EVIDENCE;

  const evidence = {
    resume_structure_readability: input.agent2.findings.flatMap(
      (f) => f.evidence.fact_ids,
    ),
    ats_compatibility: input.agent2.findings.flatMap((f) => f.evidence.fact_ids),
    professional_experience: input.agent3.roles.map((r) => r.employment_fact_id),
    achievement_quality: allBullets.map((b) => b.bullet_fact_id),
    skills_qualifications: input.skillFactIds ?? [],
    target_role_alignment: [] as string[],
    career_progression_clarity: input.agent3.progression_notes.flatMap(
      (n) => n.evidence.fact_ids,
    ),
  };

  const inputs = buildCategoryInputs(
    {
      resume_structure_readability: structureScore,
      ats_compatibility: atsScore,
      professional_experience: experienceScore,
      achievement_quality: achievementScore,
      skills_qualifications: skillsScore,
      target_role_alignment: INSUFFICIENT_EVIDENCE, // Agent 4 (Phase 4)
      career_progression_clarity: progressionScore,
    },
    evidence,
  );

  return computeAssessmentScores(inputs, {
    limitations: [
      "Target-role alignment awaits Agent 4 (Phase 4).",
      "Skills depth classification awaits Agent 5 (Phase 4).",
    ],
  });
}
