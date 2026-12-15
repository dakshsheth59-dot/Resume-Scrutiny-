import { z } from "zod";
import { CredibilityClassificationSchema } from "./enums.js";

/**
 * Protected attributes must never be inferred or emitted.
 * Enforced in prompts AND via post-processing validators.
 */
export const PROTECTED_ATTRIBUTE_TERMS = [
  // Demographics / protected classes
  "age",
  "birthday",
  "date of birth",
  "dob",
  "gender",
  "sex",
  "male",
  "female",
  "non-binary",
  "nonbinary",
  "pronouns",
  "ethnicity",
  "ethnic",
  "race",
  "racial",
  "nationality",
  "national origin",
  "citizenship",
  "religion",
  "religious",
  "faith",
  "disability",
  "disabled",
  "pregnant",
  "pregnancy",
  "marital status",
  "married",
  "sexual orientation",
  "lgbtq",
  "veteran status",
  // Personality / health inferences banned by mandate
  "personality",
  "mbti",
  "big five",
  "mental health",
  "illness",
  "disease",
  "health condition",
] as const;

/** Fraud / honesty accusation vocabulary that must never appear. */
export const FORBIDDEN_FRAUD_TERMS = [
  "fraud",
  "fraudulent",
  "dishonest",
  "liar",
  "lying",
  "fabricated credentials",
  "fake experience",
  "deceptive",
  "deception",
  "forged",
  "imposter",
  "impostor",
] as const;

const wordBoundary = (term: string): RegExp => {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (term.includes(" ")) {
    return new RegExp(escaped, "i");
  }
  return new RegExp(`\\b${escaped}\\b`, "i");
};

export interface GuardrailHit {
  term: string;
  category: "protected_attribute" | "fraud_accusation";
}

export interface GuardrailScanResult {
  ok: boolean;
  hits: GuardrailHit[];
}

/**
 * Scans free text for banned protected-attribute inferences and fraud accusations.
 * Conservative: matches whole words for single tokens; substring for multi-word phrases.
 */
export function scanTextForGuardrailViolations(
  text: string,
): GuardrailScanResult {
  const hits: GuardrailHit[] = [];
  for (const term of PROTECTED_ATTRIBUTE_TERMS) {
    if (wordBoundary(term).test(text)) {
      hits.push({ term, category: "protected_attribute" });
    }
  }
  for (const term of FORBIDDEN_FRAUD_TERMS) {
    if (wordBoundary(term).test(text)) {
      hits.push({ term, category: "fraud_accusation" });
    }
  }
  return { ok: hits.length === 0, hits };
}

export function assertNoGuardrailViolations(text: string): void {
  const result = scanTextForGuardrailViolations(text);
  if (!result.ok) {
    const detail = result.hits
      .map((h) => `${h.category}:${h.term}`)
      .join(", ");
    throw new Error(`Guardrail violation detected (${detail})`);
  }
}

/**
 * Zod refine helper — attach to any string field that may contain model prose.
 */
export const GuardrailedTextSchema = z.string().superRefine((value, ctx) => {
  const result = scanTextForGuardrailViolations(value);
  if (!result.ok) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Forbidden content: ${result.hits
        .map((h) => `${h.category}:${h.term}`)
        .join(", ")}`,
    });
  }
});

/**
 * Validates that a credibility label is exactly one of the five approved enums.
 */
export function isApprovedCredibilityLabel(value: string): boolean {
  return CredibilityClassificationSchema.safeParse(value).success;
}

/**
 * Detect numeric metrics in text that are not present in the allowed source set.
 * Used by Agent 7 no-fabrication validator (Phase 5 wiring).
 */
export function findUnsourcedMetrics(
  proposedText: string,
  allowedSourceTexts: string[],
): string[] {
  const numberPattern =
    /\b\d+(?:[.,]\d+)?%?|\b(?:[£$€]\s?\d+(?:[.,]\d+)?[kKmMbB]?)\b/g;
  const proposed = proposedText.match(numberPattern) ?? [];
  const allowedJoined = allowedSourceTexts.join("\n");
  const allowed = new Set(allowedJoined.match(numberPattern) ?? []);
  return proposed.filter((n) => !allowed.has(n));
}

export const MetricVerificationSchema = z.object({
  passed: z.boolean(),
  invented_metrics_detected: z.array(z.string()).default([]),
  notes: z.string().optional(),
});

export function verifyNoFabricatedMetrics(
  proposedText: string,
  sourceTexts: string[],
): z.infer<typeof MetricVerificationSchema> {
  const invented = findUnsourcedMetrics(proposedText, sourceTexts);
  return {
    passed: invented.length === 0,
    invented_metrics_detected: invented,
    notes:
      invented.length === 0
        ? "All numeric metrics traced to source facts or clarifications."
        : "Rejected: numeric metrics absent from source facts/clarifications.",
  };
}
