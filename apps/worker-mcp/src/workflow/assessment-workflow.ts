import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers";
import type { CanonicalResume } from "@resume-scrutiny/shared-schemas";
import { runAgent2AtsStructure } from "../agents/agent2.js";
import { runAgent3Experience } from "../agents/agent3.js";
import { runAgent6Consistency } from "../agents/agent6.js";
import { detectAgentConflicts } from "../agents/conflicts.js";
import { assertAgentOutputSafe } from "../agents/guarded.js";
import { scoreFromCoreAgents } from "../agents/score-from-agents.js";
import {
  completeAgentExecution,
  saveAssessmentScores,
  setAssessmentStatus,
  startAgentExecution,
} from "../db/executions.js";
import { getExtractedResume } from "../db/assessments.js";
import type { Env } from "../env.js";

export interface AssessmentWorkflowParams {
  user_id: string;
  assessment_id: string;
}

export interface AssessmentWorkflowResult {
  assessment_id: string;
  conflicts: unknown[];
  scores: unknown;
  agents: {
    agent2: unknown;
    agent3: unknown;
    agent6: unknown;
  };
}

/**
 * Agent 0 — durable multi-agent orchestrator (Cloudflare Workflow).
 * Phase 3 DAG:
 *  Stage 1: ensure Agent 1 extraction exists
 *  Stage 2: parallel Agents 2, 3, 6
 *  Stage 3: conflict QA gate
 *  Stage 4: deterministic scoring (Agents 5/7/8 arrive in later phases)
 */
export class ResumeAssessmentWorkflow extends WorkflowEntrypoint<
  Env,
  AssessmentWorkflowParams
> {
  override async run(
    event: WorkflowEvent<AssessmentWorkflowParams>,
    step: WorkflowStep,
  ): Promise<AssessmentWorkflowResult> {
    const { user_id, assessment_id } = event.payload;

    await step.do("stage0-mark-running", async () => {
      await setAssessmentStatus(this.env.DB, user_id, assessment_id, "running");
      return { ok: true };
    });

    const resume = await step.do("stage1-load-agent1", async () => {
      const extracted = await getExtractedResume(
        this.env.DB,
        user_id,
        assessment_id,
      );
      if (!extracted) {
        throw new Error(
          "Agent 1 extraction missing — run extract_resume_information first",
        );
      }
      return extracted satisfies CanonicalResume;
    });

    const [agent2, agent3, agent6] = await Promise.all([
      step.do(
        "stage2-agent2-ats",
        { retries: { limit: 2, delay: "2 seconds", backoff: "linear" } },
        async () => {
          const executionId = await startAgentExecution(this.env.DB, {
            user_id,
            assessment_id,
            agent_id: "agent_2_ats_structure",
            stage: 2,
          });
          try {
            const result = runAgent2AtsStructure(resume);
            assertAgentOutputSafe(result);
            await completeAgentExecution(this.env.DB, {
              execution_id: executionId,
              user_id,
              status: "completed",
              output_json: result,
            });
            return result;
          } catch (err) {
            await completeAgentExecution(this.env.DB, {
              execution_id: executionId,
              user_id,
              status: "failed",
              error_message: err instanceof Error ? err.message : String(err),
            });
            throw err;
          }
        },
      ),
      step.do(
        "stage2-agent3-experience",
        { retries: { limit: 2, delay: "2 seconds", backoff: "linear" } },
        async () => {
          const executionId = await startAgentExecution(this.env.DB, {
            user_id,
            assessment_id,
            agent_id: "agent_3_experience",
            stage: 2,
          });
          try {
            const result = runAgent3Experience(resume);
            assertAgentOutputSafe(result);
            await completeAgentExecution(this.env.DB, {
              execution_id: executionId,
              user_id,
              status: "completed",
              output_json: result,
            });
            return result;
          } catch (err) {
            await completeAgentExecution(this.env.DB, {
              execution_id: executionId,
              user_id,
              status: "failed",
              error_message: err instanceof Error ? err.message : String(err),
            });
            throw err;
          }
        },
      ),
      step.do(
        "stage2-agent6-consistency",
        { retries: { limit: 2, delay: "2 seconds", backoff: "linear" } },
        async () => {
          const executionId = await startAgentExecution(this.env.DB, {
            user_id,
            assessment_id,
            agent_id: "agent_6_consistency",
            stage: 2,
          });
          try {
            const result = runAgent6Consistency(resume);
            assertAgentOutputSafe(result);
            await completeAgentExecution(this.env.DB, {
              execution_id: executionId,
              user_id,
              status: "completed",
              output_json: result,
            });
            return result;
          } catch (err) {
            await completeAgentExecution(this.env.DB, {
              execution_id: executionId,
              user_id,
              status: "failed",
              error_message: err instanceof Error ? err.message : String(err),
            });
            throw err;
          }
        },
      ),
    ]);

    const conflicts = await step.do("stage3-conflict-qa", async () => {
      const detected = detectAgentConflicts({ agent2, agent3, agent6 });
      if (detected.length > 0) {
        const executionId = await startAgentExecution(this.env.DB, {
          user_id,
          assessment_id,
          agent_id: "agent_0_orchestrator",
          stage: 3,
          input_json: { conflict_count: detected.length },
        });
        await completeAgentExecution(this.env.DB, {
          execution_id: executionId,
          user_id,
          status: "conflict_detected",
          output_json: { conflicts: detected },
        });
      }
      return detected;
    });

    const scores = await step.do("stage4-deterministic-scoring", async () => {
      const skillFactIds = [
        ...resume.technical_skills.map((s) => s.fact_id),
        ...resume.soft_skills.map((s) => s.fact_id),
      ];
      const result = scoreFromCoreAgents({
        agent2,
        agent3,
        agent6,
        skillFactIds,
      });
      await saveAssessmentScores(this.env.DB, {
        user_id,
        assessment_id,
        scores_json: result,
      });
      await setAssessmentStatus(this.env.DB, user_id, assessment_id, "completed");
      return result;
    });

    return {
      assessment_id,
      conflicts,
      scores,
      agents: { agent2, agent3, agent6 },
    };
  }
}
