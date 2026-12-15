import { describe, expect, it } from "vitest";
import { INSUFFICIENT_EVIDENCE, type ScoreCategoryKey } from "./enums.js";
import {
  SCORE_DISCLAIMER,
  SCORE_WEIGHT_TOTAL,
  SCORE_WEIGHTS,
  buildCategoryInputs,
  computeAssessmentScores,
} from "./scoring.js";

describe("SCORE_WEIGHTS", () => {
  it("sums to exactly 100", () => {
    expect(SCORE_WEIGHT_TOTAL).toBe(100);
    expect(SCORE_WEIGHTS.resume_structure_readability).toBe(15);
    expect(SCORE_WEIGHTS.ats_compatibility).toBe(15);
    expect(SCORE_WEIGHTS.professional_experience).toBe(20);
    expect(SCORE_WEIGHTS.achievement_quality).toBe(15);
    expect(SCORE_WEIGHTS.skills_qualifications).toBe(15);
    expect(SCORE_WEIGHTS.target_role_alignment).toBe(15);
    expect(SCORE_WEIGHTS.career_progression_clarity).toBe(5);
  });
});

describe("computeAssessmentScores", () => {
  it("computes a deterministic weighted overall when all categories are scored", () => {
    const inputs = buildCategoryInputs(
      {
        resume_structure_readability: 80,
        ats_compatibility: 70,
        professional_experience: 90,
        achievement_quality: 60,
        skills_qualifications: 75,
        target_role_alignment: 85,
        career_progression_clarity: 100,
      },
      {
        resume_structure_readability: ["fact_structure_1"],
        ats_compatibility: ["fact_ats_1"],
        professional_experience: ["fact_employment_1"],
        achievement_quality: ["fact_employment_1_bullet_1"],
        skills_qualifications: ["fact_skill_1"],
        target_role_alignment: ["fact_skill_2"],
        career_progression_clarity: ["fact_employment_1", "fact_employment_2"],
      },
    );

    const result = computeAssessmentScores(inputs);

    // Manual expected: sum(score * weight) / 100
    const expected =
      (80 * 15 +
        70 * 15 +
        90 * 20 +
        60 * 15 +
        75 * 15 +
        85 * 15 +
        100 * 5) /
      100;

    expect(result.overall).toBe(Number(expected.toFixed(2)));
    expect(result.confidence).toBe("High");
    expect(result.insufficient_categories).toEqual([]);
    expect(result.disclaimer).toBe(SCORE_DISCLAIMER);
    expect(result.categories).toHaveLength(7);
  });

  it("marks overall INSUFFICIENT_EVIDENCE when no category can be scored", () => {
    const inputs = buildCategoryInputs({});
    const result = computeAssessmentScores(inputs);

    expect(result.overall).toBe(INSUFFICIENT_EVIDENCE);
    expect(result.confidence).toBe("Low");
    expect(result.insufficient_categories).toHaveLength(7);
    expect(result.limitations[0]).toMatch(/Insufficient evidence/);
  });

  it("re-normalizes overall across scored categories only", () => {
    const inputs = buildCategoryInputs({
      resume_structure_readability: 100,
      ats_compatibility: 100,
      // remaining default to INSUFFICIENT_EVIDENCE
    });

    const result = computeAssessmentScores(inputs);

    // Only 15+15=30 weight used; both at 100 → overall 100
    expect(result.overall).toBe(100);
    expect(result.insufficient_categories).toEqual(
      expect.arrayContaining([
        "professional_experience",
        "achievement_quality",
        "skills_qualifications",
        "target_role_alignment",
        "career_progression_clarity",
      ]),
    );
    expect(result.confidence).toBe("Low");
  });

  it("is deterministic across repeated calls", () => {
    const inputs = buildCategoryInputs({
      resume_structure_readability: 55,
      ats_compatibility: 65,
      professional_experience: 75,
      achievement_quality: 45,
      skills_qualifications: 85,
      target_role_alignment: 50,
      career_progression_clarity: 70,
    });

    const a = computeAssessmentScores(inputs);
    const b = computeAssessmentScores(inputs);
    expect(a).toEqual(b);
  });

  it("throws when a category is missing", () => {
    const incomplete = buildCategoryInputs({
      resume_structure_readability: 50,
    }).filter((c) => c.category !== "career_progression_clarity");

    expect(() => computeAssessmentScores(incomplete)).toThrow(
      /Missing score category/,
    );
  });

  it("preserves evidence fact_ids on category results", () => {
    const inputs = buildCategoryInputs(
      {
        resume_structure_readability: 40,
        ats_compatibility: 40,
        professional_experience: 40,
        achievement_quality: 40,
        skills_qualifications: 40,
        target_role_alignment: 40,
        career_progression_clarity: 40,
      },
      {
        professional_experience: ["fact_employment_3"],
      },
    );

    const result = computeAssessmentScores(inputs);
    const experience = result.categories.find(
      (c) => c.category === "professional_experience",
    );
    expect(experience?.evidence_fact_ids).toEqual(["fact_employment_3"]);
  });

  it("uses Medium confidence when two categories are insufficient", () => {
    const partial: Partial<Record<ScoreCategoryKey, number>> = {
      resume_structure_readability: 70,
      ats_compatibility: 70,
      professional_experience: 70,
      achievement_quality: 70,
      skills_qualifications: 70,
      // target_role_alignment + career_progression_clarity insufficient
    };
    const result = computeAssessmentScores(buildCategoryInputs(partial));
    expect(result.confidence).toBe("Medium");
    expect(result.insufficient_categories).toHaveLength(2);
  });
});
