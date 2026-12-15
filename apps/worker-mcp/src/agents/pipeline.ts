import type { CanonicalResume } from "@resume-scrutiny/shared-schemas";
import { runAgent2AtsStructure } from "./agent2.js";
import { runAgent3Experience } from "./agent3.js";
import { runAgent6Consistency } from "./agent6.js";
import { detectAgentConflicts } from "./conflicts.js";
import { assertAgentOutputSafe } from "./guarded.js";
import { scoreFromCoreAgents } from "./score-from-agents.js";

/**
 * Synchronous Stage 2→4 core analysis pipeline (Agents 2/3/6 + conflicts + scores).
 * Used by API/tests; the Cloudflare Workflow wraps the same analyzers in durable steps.
 */
export function runCoreAnalysisPipeline(resume: CanonicalResume) {
  const agent2 = runAgent2AtsStructure(resume);
  const agent3 = runAgent3Experience(resume);
  const agent6 = runAgent6Consistency(resume);

  assertAgentOutputSafe(agent2);
  assertAgentOutputSafe(agent3);
  assertAgentOutputSafe(agent6);

  const conflicts = detectAgentConflicts({ agent2, agent3, agent6 });
  const scores = scoreFromCoreAgents({
    agent2,
    agent3,
    agent6,
    skillFactIds: [
      ...resume.technical_skills.map((s) => s.fact_id),
      ...resume.soft_skills.map((s) => s.fact_id),
    ],
  });

  return { agent2, agent3, agent6, conflicts, scores };
}
