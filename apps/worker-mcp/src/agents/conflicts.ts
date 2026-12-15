import {
  type Agent2AtsStructureResult,
  type Agent3ExperienceResult,
  type Agent6ConsistencyResult,
  type AgentConflict,
} from "@resume-scrutiny/shared-schemas";
import { newId } from "../lib/ids.js";

/**
 * Stage 3 QA gate: detect conflicting assessments across Agents 2/3/6.
 */
export function detectAgentConflicts(input: {
  agent2: Agent2AtsStructureResult;
  agent3: Agent3ExperienceResult;
  agent6: Agent6ConsistencyResult;
}): AgentConflict[] {
  const conflicts: AgentConflict[] = [];

  const missingExperience = input.agent2.ats_compatibility.parsability_risk_flags.some(
    (f) => f.code === "missing_experience_section",
  );
  if (missingExperience && input.agent3.roles.length > 0) {
    conflicts.push({
      conflict_id: newId("conflict"),
      agents_involved: ["agent_2_ats_structure", "agent_3_experience"],
      topic: "experience_presence",
      summary:
        "Agent 2 flagged missing experience section while Agent 3 analysed one or more roles.",
      related_fact_ids: input.agent3.roles.map((r) => r.employment_fact_id),
    });
  }

  // Accomplishment vs unsupported/requires clarification on overlapping fact ids
  const agent3AccomplishmentFacts = new Set(
    input.agent3.roles.flatMap((r) =>
      r.bullets
        .filter((b) => b.classification === "Accomplishment")
        .map((b) => b.bullet_fact_id),
    ),
  );
  for (const finding of input.agent6.findings) {
    if (
      finding.classification === "Unsupported claim" ||
      finding.classification === "Potential discrepancy"
    ) {
      const overlap = finding.evidence.fact_ids.filter((id) =>
        agent3AccomplishmentFacts.has(id),
      );
      if (overlap.length > 0) {
        conflicts.push({
          conflict_id: newId("conflict"),
          agents_involved: ["agent_3_experience", "agent_6_consistency"],
          topic: "achievement_credibility",
          summary: `Agent 3 classified bullet(s) as Accomplishment while Agent 6 marked related evidence as "${finding.classification}".`,
          related_fact_ids: overlap,
        });
      }
    }
  }

  // Strong readability vs many consistency flags
  const readability = input.agent2.structure_score_input.readability ?? 0;
  const riskCount = input.agent6.findings.filter(
    (f) =>
      f.classification === "Potential discrepancy" ||
      f.classification === "Unsupported claim",
  ).length;
  if (readability >= 80 && riskCount >= 3) {
    conflicts.push({
      conflict_id: newId("conflict"),
      agents_involved: ["agent_2_ats_structure", "agent_6_consistency"],
      topic: "readability_vs_risk",
      summary:
        "Agent 2 scored readability highly while Agent 6 raised multiple credibility risk flags.",
      related_fact_ids: input.agent6.findings
        .flatMap((f) => f.evidence.fact_ids)
        .slice(0, 10),
    });
  }

  return conflicts;
}
