import type {
  CanonicalResume,
  TargetRoleContext,
} from "@resume-scrutiny/shared-schemas";
import type { JobApiConfig } from "../job-market/api-adapter.js";
import { runAgent2AtsStructure } from "./agent2.js";
import { runAgent3Experience } from "./agent3.js";
import { runAgent4JobMarket } from "./agent4.js";
import { runAgent5SkillsGap } from "./agent5.js";
import { runAgent6Consistency } from "./agent6.js";
import { detectAgentConflicts } from "./conflicts.js";
import { assertAgentOutputSafe } from "./guarded.js";
import { scoreFromCoreAgents } from "./score-from-agents.js";

/**
 * Core analysis pipeline through Agents 2–6 (Phase 4).
 * Stage 2 analyzers run first; Agent 5 consumes Agent 4 output after conflict QA.
 */
export async function runCoreAnalysisPipeline(
  resume: CanonicalResume,
  options?: {
    targets?: TargetRoleContext[];
    apiConfig?: JobApiConfig;
  },
) {
  const targets = options?.targets?.length
    ? options.targets
    : [{ target_job_title: "Software Engineer" }];

  const [agent2, agent3, agent4, agent6] = await Promise.all([
    Promise.resolve(runAgent2AtsStructure(resume)),
    Promise.resolve(runAgent3Experience(resume)),
    runAgent4JobMarket({
      resume,
      targets,
      apiConfig: options?.apiConfig,
    }),
    Promise.resolve(runAgent6Consistency(resume)),
  ]);

  assertAgentOutputSafe(agent2);
  assertAgentOutputSafe(agent3);
  assertAgentOutputSafe(agent4);
  assertAgentOutputSafe(agent6);

  const conflicts = detectAgentConflicts({ agent2, agent3, agent6 });

  const agent5 = runAgent5SkillsGap({
    resume,
    targets,
    agent4,
  });
  assertAgentOutputSafe(agent5);

  const scores = scoreFromCoreAgents({
    agent2,
    agent3,
    agent4,
    agent5,
    agent6,
    skillFactIds: [
      ...resume.technical_skills.map((s) => s.fact_id),
      ...resume.soft_skills.map((s) => s.fact_id),
    ],
  });

  return { agent2, agent3, agent4, agent5, agent6, conflicts, scores };
}
