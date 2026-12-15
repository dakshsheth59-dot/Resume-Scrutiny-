import { describe, expect, it } from "vitest";
import { runAgent1Extraction } from "./agent1.js";
import { detectAgentConflicts } from "./conflicts.js";
import { assertAgentOutputSafe } from "./guarded.js";
import { runCoreAnalysisPipeline } from "./pipeline.js";
import { scoreFromCoreAgents } from "./score-from-agents.js";
import { runAgent2AtsStructure } from "./agent2.js";
import { runAgent3Experience } from "./agent3.js";
import { runAgent6Consistency } from "./agent6.js";
import {
  INSUFFICIENT_EVIDENCE,
  scanTextForGuardrailViolations,
} from "@resume-scrutiny/shared-schemas";

function sampleResume() {
  return runAgent1Extraction({
    document: {
      mime_type: "application/pdf",
      filename: "sample.pdf",
      plain_text: "",
      structural_notes: [
        "Page 1 shows dual X-position clusters — possible multi-column layout (ATS risk).",
      ],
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
        {
          text: "Software Engineer | Contoso Systems | Mar 2018 - Dec 2020",
        },
        { text: "• Implemented CI pipelines and reduced release cycle time" },
        { text: "Education" },
        { text: "B.S. Computer Science, State University, 2014 - 2018" },
        { text: "Skills" },
        { text: "TypeScript, Python, Kubernetes, Leadership" },
      ],
    },
    sha256: "test",
  }).resume;
}

describe("Phase 3 core agents", () => {
  it("runs Agents 2/3/6 with safe outputs and deterministic scores", () => {
    const resume = sampleResume();
    const pipeline = runCoreAnalysisPipeline(resume);

    expect(pipeline.agent2.agent_id).toBe("agent_2_ats_structure");
    expect(pipeline.agent2.ats_compatibility.disclaimer).toContain(
      "structural/parsing criteria",
    );
    expect(pipeline.agent3.roles.length).toBeGreaterThanOrEqual(1);
    expect(pipeline.agent3.clarification_questions.length).toBeGreaterThan(0);
    expect(pipeline.agent6.findings.length).toBeGreaterThan(0);

    for (const finding of pipeline.agent6.findings) {
      expect([
        "Verified against supplied documentation",
        "Internally consistent",
        "Requires clarification",
        "Unsupported claim",
        "Potential discrepancy",
      ]).toContain(finding.classification);
    }

    expect(() => assertAgentOutputSafe(pipeline.agent2)).not.toThrow();
    expect(() => assertAgentOutputSafe(pipeline.agent3)).not.toThrow();
    expect(() => assertAgentOutputSafe(pipeline.agent6)).not.toThrow();

    const scan = scanTextForGuardrailViolations(JSON.stringify(pipeline));
    expect(scan.ok).toBe(true);

    expect(pipeline.scores.insufficient_categories).toContain(
      "target_role_alignment",
    );
    expect(pipeline.scores.overall).not.toBe(INSUFFICIENT_EVIDENCE);
    expect(pipeline.scores.disclaimer).toMatch(/diagnostic indicators/i);
  });

  it("flags conflicts when Agent 3 accomplishments clash with Agent 6 risks", () => {
    const resume = sampleResume();
    const agent2 = runAgent2AtsStructure(resume);
    const agent3 = runAgent3Experience(resume);
    // Force an unsupported claim on an accomplishment bullet if present
    const agent6 = runAgent6Consistency(resume);
    const accomplishment = agent3.roles
      .flatMap((r) => r.bullets)
      .find((b) => b.classification === "Accomplishment");
    if (accomplishment) {
      agent6.findings.push({
        finding_id: "forced_conflict",
        classification: "Unsupported claim",
        summary: "Forced overlap for test",
        evidence: { fact_ids: [accomplishment.bullet_fact_id] },
        supporting_documentation_checked: false,
      });
    }
    const conflicts = detectAgentConflicts({ agent2, agent3, agent6 });
    expect(conflicts.some((c) => c.topic === "achievement_credibility")).toBe(
      true,
    );
  });

  it("rejects fraud accusation payloads", () => {
    expect(() =>
      assertAgentOutputSafe({
        summary: "This candidate appears fraudulent based on gaps.",
      }),
    ).toThrow(/Forbidden|fraud/i);
  });

  it("keeps scoring deterministic across repeats", () => {
    const resume = sampleResume();
    const a = scoreFromCoreAgents({
      agent2: runAgent2AtsStructure(resume),
      agent3: runAgent3Experience(resume),
      agent6: runAgent6Consistency(resume),
      skillFactIds: resume.technical_skills.map((s) => s.fact_id),
    });
    const b = scoreFromCoreAgents({
      agent2: runAgent2AtsStructure(resume),
      agent3: runAgent3Experience(resume),
      agent6: runAgent6Consistency(resume),
      skillFactIds: resume.technical_skills.map((s) => s.fact_id),
    });
    expect(a).toEqual(b);
  });
});
