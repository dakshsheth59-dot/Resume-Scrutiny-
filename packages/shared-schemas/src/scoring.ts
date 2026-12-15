import { z } from "zod";
import {
  ConfidenceLevelSchema,
  INSUFFICIENT_EVIDENCE,
  InsufficientEvidenceSchema,
  ScoreCategoryKeySchema,
  type ScoreCategoryKey,
} from "./enums.js";
import { FactIdSchema } from "./facts.js";

export { INSUFFICIENT_EVIDENCE };

/** Fixed rubric weights — must sum to 100. */
export const SCORE_WEIGHTS = {
  resume_structure_readability: 15,
  ats_compatibility: 15,
  professional_experience: 20,
  achievement_quality: 15,
  skills_qualifications: 15,
  target_role_alignment: 15,
  career_progression_clarity: 5,
} as const satisfies Record<ScoreCategoryKey, number>;

export const SCORE_WEIGHT_TOTAL = (
  Object.values(SCORE_WEIGHTS) as number[]
).reduce((a, b) => a + b, 0);

if (SCORE_WEIGHT_TOTAL !== 100) {
  throw new Error(
    `SCORE_WEIGHTS must sum to 100 (got ${SCORE_WEIGHT_TOTAL})`,
  );
}

export const SCORE_DISCLAIMER =
  "Scores are diagnostic indicators of resume evidence quality and role alignment signals. They are not hiring probabilities, offer predictions, or proprietary ATS vendor scores.";

/** A category either has a 0–100 subscore or is marked insufficient. */
export const CategoryScoreValueSchema = z.union([
  z.number().min(0).max(100),
  InsufficientEvidenceSchema,
]);
export type CategoryScoreValue = z.infer<typeof CategoryScoreValueSchema>;

export const CategoryScoreInputSchema = z.object({
  category: ScoreCategoryKeySchema,
  value: CategoryScoreValueSchema,
  evidence_fact_ids: z.array(FactIdSchema).default([]),
  improvement_opportunities: z.array(z.string()).default([]),
  coverage_notes: z.string().optional(),
});
export type CategoryScoreInput = z.infer<typeof CategoryScoreInputSchema>;

export const CategoryScoreResultSchema = CategoryScoreInputSchema.extend({
  weight: z.number().positive(),
  weighted_contribution: z.union([
    z.number(),
    InsufficientEvidenceSchema,
  ]),
});
export type CategoryScoreResult = z.infer<typeof CategoryScoreResultSchema>;

export const AssessmentScoreResultSchema = z.object({
  overall: z.union([z.number().min(0).max(100), InsufficientEvidenceSchema]),
  categories: z.array(CategoryScoreResultSchema),
  confidence: ConfidenceLevelSchema,
  limitations: z.array(z.string()).default([]),
  disclaimer: z.literal(SCORE_DISCLAIMER),
  insufficient_categories: z.array(ScoreCategoryKeySchema).default([]),
});
export type AssessmentScoreResult = z.infer<typeof AssessmentScoreResultSchema>;

export interface ComputeScoresOptions {
  /** Override default confidence heuristics. */
  confidence?: z.infer<typeof ConfidenceLevelSchema>;
  /** Extra limitations to surface to the user. */
  limitations?: string[];
}

function assertCompleteCategories(
  inputs: CategoryScoreInput[],
): asserts inputs is CategoryScoreInput[] {
  const keys = new Set(inputs.map((i) => i.category));
  for (const key of Object.keys(SCORE_WEIGHTS) as ScoreCategoryKey[]) {
    if (!keys.has(key)) {
      throw new Error(`Missing score category input: ${key}`);
    }
  }
  if (inputs.length !== Object.keys(SCORE_WEIGHTS).length) {
    throw new Error("Duplicate or unexpected score category inputs");
  }
}

function deriveConfidence(
  insufficientCount: number,
  scoredCount: number,
): z.infer<typeof ConfidenceLevelSchema> {
  if (scoredCount === 0 || insufficientCount >= 4) return "Low";
  if (insufficientCount >= 2) return "Medium";
  return "High";
}

/**
 * Deterministic TypeScript scoring engine.
 * Never invents scores for categories marked INSUFFICIENT_EVIDENCE.
 * Overall is a re-normalized weighted average of scored categories only,
 * or INSUFFICIENT_EVIDENCE when no category can be scored.
 */
export function computeAssessmentScores(
  inputs: CategoryScoreInput[],
  options: ComputeScoresOptions = {},
): AssessmentScoreResult {
  assertCompleteCategories(inputs);

  const insufficient: ScoreCategoryKey[] = [];
  let weightedSum = 0;
  let weightUsed = 0;

  const categories: CategoryScoreResult[] = inputs.map((input) => {
    const weight = SCORE_WEIGHTS[input.category];
    if (input.value === INSUFFICIENT_EVIDENCE) {
      insufficient.push(input.category);
      return {
        ...input,
        weight,
        weighted_contribution: INSUFFICIENT_EVIDENCE,
      };
    }
    const contribution = (input.value * weight) / 100;
    weightedSum += contribution;
    weightUsed += weight;
    return {
      ...input,
      weight,
      weighted_contribution: Number(contribution.toFixed(4)),
    };
  });

  let overall: number | typeof INSUFFICIENT_EVIDENCE;
  if (weightUsed === 0) {
    overall = INSUFFICIENT_EVIDENCE;
  } else {
    // Re-normalize so scored categories still express a 0–100 overall.
    overall = Number(((weightedSum / weightUsed) * 100).toFixed(2));
  }

  const scoredCount = categories.length - insufficient.length;
  const confidence =
    options.confidence ?? deriveConfidence(insufficient.length, scoredCount);

  const limitations = [
    ...(options.limitations ?? []),
    ...(insufficient.length > 0
      ? [
          `Insufficient evidence for: ${insufficient.join(", ")}. These categories were excluded from the overall average rather than guessed.`,
        ]
      : []),
  ];

  return AssessmentScoreResultSchema.parse({
    overall,
    categories,
    confidence,
    limitations,
    disclaimer: SCORE_DISCLAIMER,
    insufficient_categories: insufficient,
  });
}

/** Helper for agents/tests: build a full input set with defaults. */
export function buildCategoryInputs(
  partial: Partial<Record<ScoreCategoryKey, CategoryScoreValue>>,
  evidence: Partial<Record<ScoreCategoryKey, string[]>> = {},
): CategoryScoreInput[] {
  return (Object.keys(SCORE_WEIGHTS) as ScoreCategoryKey[]).map((category) => ({
    category,
    value: partial[category] ?? INSUFFICIENT_EVIDENCE,
    evidence_fact_ids: evidence[category] ?? [],
    improvement_opportunities: [],
  }));
}
