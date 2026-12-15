import {
  scanTextForGuardrailViolations,
  type CredibilityClassification,
} from "@resume-scrutiny/shared-schemas";

const APPROVED: CredibilityClassification[] = [
  "Verified against supplied documentation",
  "Internally consistent",
  "Requires clarification",
  "Unsupported claim",
  "Potential discrepancy",
];

/**
 * Deep-scan agent JSON for forbidden fraud / protected-attribute language
 * and invalid credibility labels.
 */
export function assertAgentOutputSafe(payload: unknown): void {
  const text = JSON.stringify(payload);
  const scan = scanTextForGuardrailViolations(text);
  if (!scan.ok) {
    throw new Error(
      `Forbidden agent output: ${scan.hits
        .map((h) => `${h.category}:${h.term}`)
        .join(", ")}`,
    );
  }

  // Extra hard ban on common accusation stems even if regex word-boundary missed compounds.
  if (/\b(fraud|fraudulent|dishonest|liar|deceptive)\b/i.test(text)) {
    throw new Error("Forbidden fraud-accusation language in agent output");
  }

  walk(payload, (key, value, parent) => {
    if (key === "classification" && typeof value === "string") {
      // Agent 3 bullet classifications share the key name; only enforce the
      // five credibility enums for Agent 6 finding objects.
      const bulletClasses = new Set([
        "Accomplishment",
        "Hybrid",
        "Activity/Duty only",
      ]);
      if (bulletClasses.has(value)) return;
      const looksLikeCredibilityFinding =
        parent != null &&
        typeof parent === "object" &&
        "supporting_documentation_checked" in (parent as object);
      if (
        looksLikeCredibilityFinding &&
        !APPROVED.includes(value as CredibilityClassification)
      ) {
        throw new Error(`Invalid credibility classification: ${value}`);
      }
    }
  });
}

function walk(
  node: unknown,
  visit: (key: string, value: unknown, parent: unknown) => void,
  parent: unknown = null,
): void {
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit, parent);
    return;
  }
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      visit(k, v, node);
      walk(v, visit, node);
    }
  }
}
