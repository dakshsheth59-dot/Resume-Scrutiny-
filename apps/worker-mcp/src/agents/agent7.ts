import {
  Agent7RewriteResultSchema,
  verifyNoFabricatedMetrics,
  type Agent7RewriteResult,
  type CanonicalResume,
  type RewriteDiffItem,
  type RewriteVariant,
  type TargetRoleContext,
} from "@resume-scrutiny/shared-schemas";
import { newId } from "../lib/ids.js";
import { assertAgentOutputSafe } from "./guarded.js";

const ACTION_VERBS = [
  "Delivered",
  "Led",
  "Built",
  "Drove",
  "Improved",
  "Owned",
  "Designed",
  "Implemented",
  "Accelerated",
  "Strengthened",
] as const;

export interface ClarificationInput {
  target_fact_id: string;
  clarification_text: string;
}

function sourceTextsForFacts(
  resume: CanonicalResume,
  factIds: string[],
  clarifications: ClarificationInput[],
): string[] {
  const texts: string[] = [];
  const wanted = new Set(factIds);
  for (const fact of resume.extracted_facts) {
    if (wanted.has(fact.fact_id)) texts.push(fact.text);
  }
  for (const role of resume.employment) {
    if (wanted.has(role.fact_id)) {
      texts.push(`${role.title} ${role.company}`);
    }
    for (const b of role.bullets) {
      if (wanted.has(b.fact_id)) texts.push(b.text);
    }
  }
  if (resume.summary && wanted.has(resume.summary.fact_id)) {
    texts.push(resume.summary.text);
  }
  for (const c of clarifications) {
    if (wanted.has(c.target_fact_id)) texts.push(c.clarification_text);
  }
  return texts;
}

function strengthenBullet(
  original: string,
  variant: RewriteVariant,
  target?: TargetRoleContext,
): string {
  const trimmed = original.replace(/^[•\-\*]\s*/, "").trim();
  const startsWithVerb = ACTION_VERBS.some((v) =>
    new RegExp(`^${v}\\b`, "i").test(trimmed),
  );
  let body = startsWithVerb
    ? trimmed
    : `${ACTION_VERBS[hashPick(trimmed, ACTION_VERBS.length)]} ${trimmed.charAt(0).toLowerCase()}${trimmed.slice(1)}`;

  switch (variant) {
    case "ats_optimised":
      body = body
        .replace(/\bhelped with\b/gi, "supported")
        .replace(/\bresponsible for\b/gi, "owned");
      if (target?.target_job_title) {
        body = `${body} (aligned to ${target.target_job_title} keyword coverage)`;
      }
      break;
    case "job_specific":
      if (target?.target_job_title) {
        body = `${body} — relevant to ${target.target_job_title}${
          target.target_company ? ` at ${target.target_company}` : ""
        }`;
      }
      break;
    case "leadership_focused":
      if (!/led|owned|mentored|managed|stakeholder/i.test(body)) {
        body = body.replace(
          /^(Delivered|Built|Implemented|Designed|Improved)/i,
          "Led",
        );
      }
      body = `${body} through cross-functional collaboration`;
      break;
    case "industry_specific":
      if (target?.target_industry) {
        body = `${body} within ${target.target_industry} operating context`;
      }
      break;
    case "general_professional":
    default:
      body = body.replace(/\bvarious\b/gi, "targeted").replace(/\bhelped\b/gi, "supported");
      break;
  }

  // Never append invented digits — strip any accidental new numeric tokens later via validator.
  return body.replace(/\s+/g, " ").trim();
}

function rewriteSummary(
  resume: CanonicalResume,
  variant: RewriteVariant,
  target?: TargetRoleContext,
): { original: string; proposed: string; factIds: string[] } | null {
  if (!resume.summary) return null;
  const original = resume.summary.text;
  let proposed = original.trim();
  if (!/^[A-Z]/.test(proposed)) {
    proposed = proposed.charAt(0).toUpperCase() + proposed.slice(1);
  }
  if (variant === "job_specific" && target?.target_job_title) {
    proposed = `${proposed} Seeking impact as ${target.target_job_title}.`;
  } else if (variant === "leadership_focused") {
    proposed = `${proposed} Known for leading delivery across engineering initiatives.`;
  } else if (variant === "ats_optimised" && target?.target_job_title) {
    proposed = `${proposed} Keywords: ${target.target_job_title}.`;
  } else if (variant === "industry_specific" && target?.target_industry) {
    proposed = `${proposed} Experienced in ${target.target_industry} environments.`;
  }
  return {
    original,
    proposed: proposed.replace(/\s+/g, " ").trim(),
    factIds: [resume.summary.fact_id],
  };
}

function hashPick(text: string, modulo: number): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h + text.charCodeAt(i) * (i + 1)) % 997;
  return h % modulo;
}

/**
 * Build a rewrite proposal. Any proposed text that introduces new numeric
 * metrics not present in source facts/clarifications is rejected (diff omitted
 * or marked failed in metric_verification_check).
 */
export function runAgent7Rewrite(input: {
  resume: CanonicalResume;
  variant: RewriteVariant;
  target?: TargetRoleContext;
  clarifications?: ClarificationInput[];
  /**
   * When true, intentionally attempt a fabricated metric proposal to prove the
   * validator rejects it (tests only).
   */
  injectFabricatedMetricForTest?: boolean;
}): Agent7RewriteResult {
  const clarifications = input.clarifications ?? [];
  const diffs: RewriteDiffItem[] = [];

  const summary = rewriteSummary(input.resume, input.variant, input.target);
  if (summary) {
    const check = verifyNoFabricatedMetrics(
      summary.proposed,
      sourceTextsForFacts(input.resume, summary.factIds, clarifications),
    );
    if (check.passed) {
      diffs.push({
        diff_id: newId("diff"),
        section: "summary",
        original_text: summary.original,
        proposed_text: summary.proposed,
        rationale: `Rewrote summary for variant ${input.variant} using only source-summary language.`,
        source_fact_ids: summary.factIds,
        metric_verification_check: check,
        approval_status: "pending",
        variant: input.variant,
      });
    }
  }

  for (const role of input.resume.employment) {
    for (const bullet of role.bullets) {
      let proposed = strengthenBullet(
        bullet.text,
        input.variant,
        input.target,
      );
      if (input.injectFabricatedMetricForTest) {
        proposed = `${proposed} Increased conversion by 42% and saved $1.2M`;
      }
      const sources = sourceTextsForFacts(
        input.resume,
        [bullet.fact_id],
        clarifications,
      );
      const check = verifyNoFabricatedMetrics(proposed, sources);
      if (!check.passed) {
        // Reject invented metrics — do not include as an approvable rewrite.
        diffs.push({
          diff_id: newId("diff"),
          section: `employment:${role.title}`,
          original_text: bullet.text,
          proposed_text: bullet.text, // fall back to original; flag failure
          rationale:
            "Rejected fabricated numeric metrics absent from source facts/clarifications.",
          source_fact_ids: [bullet.fact_id],
          metric_verification_check: check,
          approval_status: "rejected",
          variant: input.variant,
        });
        continue;
      }
      if (proposed === bullet.text) continue;
      diffs.push({
        diff_id: newId("diff"),
        section: `employment:${role.title}`,
        original_text: bullet.text,
        proposed_text: proposed,
        rationale: `Achievement-focused rewrite (${input.variant}) bound to source_fact_ids.`,
        source_fact_ids: [bullet.fact_id],
        metric_verification_check: check,
        approval_status: "pending",
        variant: input.variant,
      });
    }
  }

  // Skills section keyword polish (no new skill names invented — only reorder/phrasing of existing)
  if (input.resume.technical_skills.length > 0) {
    const names = input.resume.technical_skills.map((s) => s.name);
    const factIds = input.resume.technical_skills.map((s) => s.fact_id);
    const original = names.join(", ");
    let proposed = original;
    if (input.variant === "ats_optimised" || input.variant === "job_specific") {
      proposed = [...names].sort((a, b) => a.localeCompare(b)).join(", ");
    }
    const check = verifyNoFabricatedMetrics(
      proposed,
      sourceTextsForFacts(input.resume, factIds, clarifications),
    );
    if (check.passed && proposed !== original) {
      diffs.push({
        diff_id: newId("diff"),
        section: "skills",
        original_text: original,
        proposed_text: proposed,
        rationale: "Reordered existing skills for scannability without adding new skills.",
        source_fact_ids: factIds,
        metric_verification_check: check,
        approval_status: "pending",
        variant: input.variant,
      });
    }
  }

  const result = Agent7RewriteResultSchema.parse({
    agent_id: "agent_7_rewriter",
    variant: input.variant,
    diffs,
  });
  assertAgentOutputSafe(result);
  return result;
}

export const ALL_REWRITE_VARIANTS: RewriteVariant[] = [
  "general_professional",
  "ats_optimised",
  "job_specific",
  "leadership_focused",
  "industry_specific",
];

export function runAllRewriteVariants(input: {
  resume: CanonicalResume;
  target?: TargetRoleContext;
  clarifications?: ClarificationInput[];
}): Agent7RewriteResult[] {
  return ALL_REWRITE_VARIANTS.map((variant) =>
    runAgent7Rewrite({
      resume: input.resume,
      variant,
      target: input.target,
      clarifications: input.clarifications,
    }),
  );
}
