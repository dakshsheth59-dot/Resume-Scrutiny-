import { describe, expect, it } from "vitest";
import { runAgent1Extraction } from "./agent1.js";
import { runAgent4JobMarket } from "./agent4.js";
import { runAgent5SkillsGap } from "./agent5.js";
import { assertAgentOutputSafe } from "./guarded.js";
import { parseJobDescription } from "../job-market/jd-parser.js";
import { matchTaxonomyProfiles } from "../job-market/taxonomy.js";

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
        { text: "• Implemented CI pipelines and reduced release cycle time" },
        { text: "Education" },
        { text: "B.S. Computer Science, State University, 2014 - 2018" },
        { text: "Skills" },
        { text: "TypeScript, Python, SQL, Leadership" },
      ],
    },
    sha256: "test",
  }).resume;
}

describe("Phase 4 Agents 4 & 5", () => {
  it("parses JD text without inventing requirements", () => {
    const parsed = parseJobDescription(`
Role: Data Analyst
Requirements:
- SQL
- Tableau
- statistics
Nice to have:
- dbt
Responsibilities:
- Build dashboards for stakeholders
`);
    expect(parsed.required_skills).toEqual(
      expect.arrayContaining(["SQL", "Tableau", "statistics"]),
    );
    expect(parsed.preferred_skills.join(" ")).toMatch(/dbt/i);
  });

  it("produces separate suitability assessments for two target roles", async () => {
    const resume = sampleResume();
    const result = await runAgent4JobMarket({
      resume,
      targets: [
        {
          target_job_title: "Senior Software Engineer",
          target_industry: "technology",
          job_description_text:
            "Requirements: TypeScript, CI/CD, system design, cloud platforms",
        },
        {
          target_job_title: "Data Analyst",
          target_industry: "analytics",
          job_description_text:
            "Requirements: SQL, Tableau, statistics, dashboards, stakeholder communication",
        },
      ],
    });

    expect(result.agent_id).toBe("agent_4_job_market");
    expect(result.assessments).toHaveLength(2);
    expect(result.assessments[0]?.target.target_job_title).toBe(
      "Senior Software Engineer",
    );
    expect(result.assessments[1]?.target.target_job_title).toBe("Data Analyst");

    const eng = result.assessments[0]!;
    const analyst = result.assessments[1]!;
    // Separate role-specific outputs (not a single blended score).
    expect(eng.suitability_score_input).toBeTypeOf("number");
    expect(analyst.suitability_score_input).toBeTypeOf("number");
    expect(eng.role_specific_fit.gaps.length).not.toEqual(
      analyst.role_specific_fit.gaps.length,
    );
    expect(eng.data_sources_used).toEqual(
      expect.arrayContaining([
        "uploaded_job_description",
        "bundled_onet_esco_taxonomy",
      ]),
    );

    expect(() => assertAgentOutputSafe(result)).not.toThrow();
  });

  it("builds a 5-tier skill matrix and roadmap with role justifications", async () => {
    const resume = sampleResume();
    const targets = [
      { target_job_title: "Data Analyst", target_industry: "analytics" },
    ];
    const agent4 = await runAgent4JobMarket({ resume, targets });
    const agent5 = runAgent5SkillsGap({ resume, targets, agent4 });

    expect(agent5.agent_id).toBe("agent_5_skills_gap");
    expect(agent5.skill_matrix.length).toBeGreaterThan(3);
    const tiers = new Set(agent5.skill_matrix.map((s) => s.tier));
    expect(tiers.size).toBeGreaterThan(1);
    for (const row of agent5.skill_matrix) {
      expect(row.role_relevance.length).toBeGreaterThan(5);
      expect([
        "Demonstrated",
        "Mentioned but not sufficiently evidenced",
        "Partially demonstrated",
        "Missing or not demonstrated",
        "Not applicable",
      ]).toContain(row.tier);
    }
    expect(agent5.certifications.length).toBeGreaterThan(0);
    expect(agent5.certifications[0]?.role_relevance_justification).toBeTruthy();
    expect(agent5.development_plan.day_30.length).toBeGreaterThan(0);
    expect(agent5.development_plan.day_60.length).toBeGreaterThan(0);
    expect(agent5.development_plan.day_90.length).toBeGreaterThan(0);
    expect(agent5.development_plan.month_6.length).toBeGreaterThan(0);
    expect(() => assertAgentOutputSafe(agent5)).not.toThrow();
  });

  it("matches taxonomy profiles for known titles", () => {
    const profiles = matchTaxonomyProfiles("platform engineer", "cloud");
    expect(profiles[0]?.role_key).toBe("devops_engineer");
  });
});
