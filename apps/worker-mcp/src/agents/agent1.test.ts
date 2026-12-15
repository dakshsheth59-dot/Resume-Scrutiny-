import { describe, expect, it } from "vitest";
import { runAgent1Extraction } from "./agent1.js";

describe("runAgent1Extraction", () => {
  it("assigns fact_ids and separates facts from observations", () => {
    const result = runAgent1Extraction({
      document: {
        mime_type: "application/pdf",
        filename: "test.pdf",
        plain_text: "",
        structural_notes: ["Possible multi-column layout"],
        lines: [
          { text: "Jordan Example" },
          { text: "jordan@example.com" },
          { text: "Professional Summary" },
          { text: "Platform engineer focused on reliability." },
          { text: "Professional Experience" },
          { text: "Staff Engineer | Example Corp | Jan 2020 - Present" },
          { text: "• Reduced incident volume across core services" },
          { text: "Engineer | Prior Co | Jan 2017 - Dec 2019" },
          { text: "• Built internal developer tooling" },
          { text: "Education" },
          { text: "B.S. Computer Science, Example University, 2013 - 2017" },
          { text: "Skills" },
          { text: "TypeScript, Go, Kubernetes" },
        ],
      },
      sha256: "abc",
    });

    expect(result.agent_id).toBe("agent_1_extraction");
    expect(result.resume.contact?.full_name).toBe("Jordan Example");
    expect(result.resume.extracted_facts.length).toBeGreaterThan(5);
    expect(
      result.resume.extracted_facts.every((f) => f.fact_id.startsWith("fact_")),
    ).toBe(true);
    expect(result.resume.ai_observations.length).toBeGreaterThan(0);
    expect(result.resume.employment.length).toBeGreaterThanOrEqual(1);
    expect(result.resume.technical_skills.length).toBeGreaterThanOrEqual(2);
  });
});
