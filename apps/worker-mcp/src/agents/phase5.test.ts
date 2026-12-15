import { describe, expect, it } from "vitest";
import { verifyNoFabricatedMetrics } from "@resume-scrutiny/shared-schemas";
import { runAgent1Extraction } from "./agent1.js";
import {
  ALL_REWRITE_VARIANTS,
  runAgent7Rewrite,
  runAllRewriteVariants,
} from "./agent7.js";
import { runAgent8Report } from "./agent8.js";
import { assertAgentOutputSafe } from "./guarded.js";

function sampleResume() {
  return runAgent1Extraction({
    document: {
      mime_type: "application/pdf",
      filename: "sample.pdf",
      plain_text: "",
      structural_notes: [],
      lines: [
        { text: "Alex Candidate" },
        { text: "alex.candidate@example.com" },
        { text: "Professional Summary" },
        { text: "Software engineer delivering cloud platforms." },
        { text: "Professional Experience" },
        {
          text: "Senior Software Engineer | Northwind Labs | Jan 2021 - Present",
        },
        {
          text: "• Built TypeScript services on Cloudflare Workers serving 2M monthly requests",
        },
        { text: "• Responsible for various platform duties" },
        { text: "Education" },
        { text: "B.S. Computer Science, State University, 2014 - 2018" },
        { text: "Skills" },
        { text: "TypeScript, Python, SQL, Leadership" },
      ],
    },
    sha256: "test",
  }).resume;
}

describe("Phase 5 Agent 7 hallucination guard", () => {
  it("rejects invented metrics absent from source facts", () => {
    const check = verifyNoFabricatedMetrics(
      "Increased conversion by 42% and saved $1.2M",
      ["Improved conversion rates through A/B testing"],
    );
    expect(check.passed).toBe(false);
    expect(check.invented_metrics_detected.length).toBeGreaterThan(0);
  });

  it("allows metrics already present in source facts", () => {
    const check = verifyNoFabricatedMetrics(
      "Built services serving 2M monthly requests",
      ["Built TypeScript services on Cloudflare Workers serving 2M monthly requests"],
    );
    expect(check.passed).toBe(true);
  });

  it("marks fabricated rewrite attempts as failed metric checks", () => {
    const resume = sampleResume();
    const result = runAgent7Rewrite({
      resume,
      variant: "general_professional",
      injectFabricatedMetricForTest: true,
    });
    const failed = result.diffs.filter(
      (d) => d.metric_verification_check.passed === false,
    );
    expect(failed.length).toBeGreaterThan(0);
    expect(
      failed.every((d) => d.approval_status === "rejected"),
    ).toBe(true);
  });

  it("compiles all 5 rewrite variants cleanly with fact provenance", () => {
    const resume = sampleResume();
    const results = runAllRewriteVariants({
      resume,
      target: {
        target_job_title: "Senior Software Engineer",
        target_industry: "technology",
      },
    });
    expect(results).toHaveLength(5);
    expect(results.map((r) => r.variant).sort()).toEqual(
      [...ALL_REWRITE_VARIANTS].sort(),
    );
    for (const result of results) {
      expect(result.agent_id).toBe("agent_7_rewriter");
      expect(result.diffs.length).toBeGreaterThan(0);
      for (const diff of result.diffs) {
        expect(diff.source_fact_ids.length).toBeGreaterThan(0);
        expect(diff.metric_verification_check).toBeTruthy();
        if (diff.approval_status === "pending") {
          expect(diff.metric_verification_check.passed).toBe(true);
        }
      }
      expect(() => assertAgentOutputSafe(result)).not.toThrow();
    }
  });
});

describe("Phase 5 Agent 8 recruiter synthesis", () => {
  it("answers all 10 recruiter perspective questions with labeled insight kinds", () => {
    const resume = sampleResume();
    const rewrite = runAgent7Rewrite({
      resume,
      variant: "general_professional",
    });
    const report = runAgent8Report({
      resume,
      agent7: rewrite,
    });
    expect(report.agent_id).toBe("agent_8_report");
    expect(report.recruiter_perspective).toHaveLength(10);
    const questions = report.recruiter_perspective.map((q) => q.question);
    expect(new Set(questions).size).toBe(10);
    for (const item of report.recruiter_perspective) {
      expect(["objective_finding", "subjective_judgement"]).toContain(item.kind);
      expect(item.answer.length).toBeGreaterThan(10);
    }
    expect(report.executive_summary).toMatch(/diagnostic/i);
    expect(() => assertAgentOutputSafe(report)).not.toThrow();
  });
});
