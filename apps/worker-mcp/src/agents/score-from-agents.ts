import {
  INSUFFICIENT_EVIDENCE,
  buildCategoryInputs,
  computeAssessmentScores,
  type Agent2AtsStructureResult,
  type Agent3ExperienceResult,
  type Agent4JobMarketResult,
  type Agent5SkillsGapResult,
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
 * Deterministic scoring bridge from Agents 2/3/4/5/6 sub-rubrics.
 */
export function scoreFromCoreAgents(input: {
  agent2: Agent2AtsStructureResult;
  agent3: Agent3ExperienceResult;
  agent6: Agent6ConsistencyResult;
  agent4?: Agent4JobMarketResult;
  agent5?: Agent5SkillsGapResult;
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
      (accomplishments * 100 + hybrids * 70) / allBullets.length,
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

  let skillsScore: CategoryScoreValue = INSUFFICIENT_EVIDENCE;
  const skillEvidenceIds: string[] = [...(input.skillFactIds ?? [])];
  if (input.agent5 && input.agent5.skill_matrix.length > 0) {
    const tierScore: Record<string, number> = {
      Demonstrated: 100,
      "Partially demonstrated": 70,
      "Mentioned but not sufficiently evidenced": 40,
      "Missing or not demonstrated": 10,
      "Not applicable": 0,
    };
    const applicable = input.agent5.skill_matrix.filter(
      (s) => s.tier !== "Not applicable",
    );
    if (applicable.length > 0) {
      skillsScore = Math.round(
        applicable.reduce((sum, row) => sum + (tierScore[row.tier] ?? 0), 0) /
          applicable.length,
      );
      for (const row of applicable) {
        if (row.evidence?.fact_ids) skillEvidenceIds.push(...row.evidence.fact_ids);
      }
    }
  } else if ((input.skillFactIds?.length ?? 0) > 0) {
    skillsScore = Math.min(100, 50 + input.skillFactIds!.length * 5);
  }

  let targetScore: CategoryScoreValue = INSUFFICIENT_EVIDENCE;
  const targetEvidence: string[] = [];
  if (input.agent4 && input.agent4.assessments.length > 0) {
    const scores = input.agent4.assessments
      .map((a) => a.suitability_score_input)
      .filter((n): n is number => typeof n === "number");
    targetScore = avg(scores);
    for (const a of input.agent4.assessments) {
      targetEvidence.push(
        ...a.role_specific_fit.skills_match.flatMap((f) => f.evidence.fact_ids),
        ...a.general_employability_notes.flatMap((f) => f.evidence.fact_ids),
      );
    }
  }

  const evidence = {
    resume_structure_readability: input.agent2.findings.flatMap(
      (f) => f.evidence.fact_ids,
    ),
    ats_compatibility: input.agent2.findings.flatMap((f) => f.evidence.fact_ids),
    professional_experience: input.agent3.roles.map((r) => r.employment_fact_id),
    achievement_quality: allBullets.map((b) => b.bullet_fact_id),
    skills_qualifications: [...new Set(skillEvidenceIds)],
    target_role_alignment: [...new Set(targetEvidence)],
    career_progression_clarity: input.agent3.progression_notes.flatMap(
      (n) => n.evidence.fact_ids,
    ),
  };

  const limitations: string[] = [];
  if (!input.agent4) {
    limitations.push("Target-role alignment unavailable — Agent 4 did not run.");
  }
  if (!input.agent5) {
    limitations.push("Skills depth classification unavailable — Agent 5 did not run.");
  }

  const inputs = buildCategoryInputs(
    {
      resume_structure_readability: structureScore,
      ats_compatibility: atsScore,
      professional_experience: experienceScore,
      achievement_quality: achievementScore,
      skills_qualifications: skillsScore,
      target_role_alignment: targetScore,
      career_progression_clarity: progressionScore,
    },
    evidence,
  );

  return computeAssessmentScores(inputs, { limitations });
}
