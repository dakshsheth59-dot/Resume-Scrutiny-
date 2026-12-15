import { describe, expect, it } from "vitest";
import {
  GuardrailedTextSchema,
  assertNoGuardrailViolations,
  isApprovedCredibilityLabel,
  scanTextForGuardrailViolations,
  verifyNoFabricatedMetrics,
} from "./guardrails.js";

describe("protected attribute / fraud guardrails", () => {
  it("flags protected attribute terms", () => {
    const result = scanTextForGuardrailViolations(
      "The candidate's ethnicity may influence culture fit.",
    );
    expect(result.ok).toBe(false);
    expect(result.hits.some((h) => h.category === "protected_attribute")).toBe(
      true,
    );
  });

  it("flags fraud accusation vocabulary", () => {
    const result = scanTextForGuardrailViolations(
      "This resume looks fraudulent based on date gaps.",
    );
    expect(result.ok).toBe(false);
    expect(result.hits.some((h) => h.category === "fraud_accusation")).toBe(
      true,
    );
  });

  it("allows neutral professional language", () => {
    const text =
      "Employment dates are internally consistent. Achievement bullets lack quantified outcomes and require clarification.";
    expect(scanTextForGuardrailViolations(text).ok).toBe(true);
    expect(() => assertNoGuardrailViolations(text)).not.toThrow();
  });

  it("rejects via Zod GuardrailedTextSchema", () => {
    const parsed = GuardrailedTextSchema.safeParse(
      "Avoid commenting on gender in hiring notes.",
    );
    expect(parsed.success).toBe(false);
  });
});

describe("credibility labels", () => {
  it("accepts only the five approved enums", () => {
    expect(isApprovedCredibilityLabel("Internally consistent")).toBe(true);
    expect(isApprovedCredibilityLabel("Potential discrepancy")).toBe(true);
    expect(isApprovedCredibilityLabel("Fraudulent")).toBe(false);
    expect(isApprovedCredibilityLabel("Dishonest")).toBe(false);
  });
});

describe("metric fabrication guard", () => {
  it("passes when numbers already exist in source facts", () => {
    const check = verifyNoFabricatedMetrics(
      "Grew revenue by 25% across 3 product lines",
      ["Led revenue growth of 25% YoY", "Owned 3 product lines"],
    );
    expect(check.passed).toBe(true);
    expect(check.invented_metrics_detected).toEqual([]);
  });

  it("rejects invented metrics absent from sources", () => {
    const check = verifyNoFabricatedMetrics(
      "Increased conversion by 42% and saved $1.2M",
      ["Improved conversion rates through A/B testing"],
    );
    expect(check.passed).toBe(false);
    expect(check.invented_metrics_detected.length).toBeGreaterThan(0);
  });
});
