import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers";
import type {
  CanonicalResume,
  TargetRoleContext,
} from "@resume-scrutiny/shared-schemas";
import { runAgent2AtsStructure } from "../agents/agent2.js";
import { runAgent3Experience } from "../agents/agent3.js";
import { runAgent4JobMarket } from "../agents/agent4.js";
import { runAgent5SkillsGap } from "../agents/agent5.js";
import { runAgent6Consistency } from "../agents/agent6.js";
import { runAgent7Rewrite } from "../agents/agent7.js";
import { runAgent8Report } from "../agents/agent8.js";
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
import { saveRewriteProposal } from "../db/rewrites.js";
import { loadAssessmentTargets } from "../db/targets.js";
import type { Env } from "../env.js";
import { generateAndStoreReport } from "../reports/generate-and-store.js";

export interface AssessmentWorkflowParams {
  user_id: string;
  assessment_id: string;
  targets?: TargetRoleContext[];
}

export interface AssessmentWorkflowResult {
  assessment_id: string;
  conflicts: unknown[];
  scores: unknown;
  agents: {
    agent2: unknown;
    agent3: unknown;
    agent4: unknown;
    agent5: unknown;
    agent6: unknown;
    agent7: unknown;
    agent8: unknown;
  };
}

/**
 * Agent 0 — durable multi-agent orchestrator (Cloudflare Workflow).
 * Phase 5 DAG:
 *  Stage 1: ensure Agent 1 extraction exists
 *  Stage 2: parallel Agents 2, 3, 4, 6
 *  Stage 3: conflict QA gate → parallel Agents 5 & 7
 *  Stage 4: deterministic scoring → Agent 8 → Excel/PDF (when report-service configured)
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

    const targets = await step.do("stage1-load-targets", async () => {
      return loadAssessmentTargets(
        this.env.DB,
        user_id,
        assessment_id,
        event.payload.targets,
      );
    });

    const apiConfig = {
      adzunaAppId: this.env.ADZUNA_APP_ID,
      adzunaAppKey: this.env.ADZUNA_APP_KEY,
      country: targets[0]?.country,
    };

    const [agent2, agent3, agent4, agent6] = await Promise.all([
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
        "stage2-agent4-job-market",
        { retries: { limit: 2, delay: "2 seconds", backoff: "linear" } },
        async () => {
          const executionId = await startAgentExecution(this.env.DB, {
            user_id,
            assessment_id,
            agent_id: "agent_4_job_market",
            stage: 2,
          });
          try {
            const result = await runAgent4JobMarket({
              resume,
              targets,
              apiConfig,
            });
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

    const [agent5, agent7] = await Promise.all([
      step.do(
        "stage3-agent5-skills-gap",
        { retries: { limit: 2, delay: "2 seconds", backoff: "linear" } },
        async () => {
          const executionId = await startAgentExecution(this.env.DB, {
            user_id,
            assessment_id,
            agent_id: "agent_5_skills_gap",
            stage: 3,
          });
          try {
            const result = runAgent5SkillsGap({
              resume,
              targets,
              agent4,
            });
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
        "stage3-agent7-rewrite",
        { retries: { limit: 2, delay: "2 seconds", backoff: "linear" } },
        async () => {
          const executionId = await startAgentExecution(this.env.DB, {
            user_id,
            assessment_id,
            agent_id: "agent_7_rewriter",
            stage: 3,
          });
          try {
            const result = runAgent7Rewrite({
              resume,
              variant: "general_professional",
              target: targets[0],
            });
            assertAgentOutputSafe(result);
            await saveRewriteProposal(this.env.DB, {
              user_id,
              assessment_id,
              result,
            });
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

    const scores = await step.do("stage4-deterministic-scoring", async () => {
      const skillFactIds = [
        ...resume.technical_skills.map((s) => s.fact_id),
        ...resume.soft_skills.map((s) => s.fact_id),
      ];
      const result = scoreFromCoreAgents({
        agent2,
        agent3,
        agent4,
        agent5,
        agent6,
        skillFactIds,
      });
      await saveAssessmentScores(this.env.DB, {
        user_id,
        assessment_id,
        scores_json: result,
      });
      return result;
    });

    const agent8 = await step.do("stage4-agent8-recruiter", async () => {
      const executionId = await startAgentExecution(this.env.DB, {
        user_id,
        assessment_id,
        agent_id: "agent_8_report",
        stage: 4,
      });
      try {
        const result = runAgent8Report({
          resume,
          scores,
          agent2,
          agent3,
          agent4,
          agent5,
          agent6,
          agent7,
        });
        assertAgentOutputSafe(result);
        await completeAgentExecution(this.env.DB, {
          execution_id: executionId,
          user_id,
          status: "completed",
          output_json: result,
        });
        await setAssessmentStatus(
          this.env.DB,
          user_id,
          assessment_id,
          "completed",
        );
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
    });

    let excelKey: string | undefined;
    let pdfKey: string | undefined;
    if (this.env.REPORT_SERVICE_URL && this.env.REPORT_SERVICE_TOKEN) {
      const reports = await step.do("stage4-generate-reports", async () => {
        const excel = await generateAndStoreReport(this.env, {
          user_id,
          assessment_id,
          kind: "excel",
        });
        const pdf = await generateAndStoreReport(this.env, {
          user_id,
          assessment_id,
          kind: "pdf",
        });
        return { excel_r2_key: excel.r2_key, pdf_r2_key: pdf.r2_key };
      });
      excelKey = reports.excel_r2_key;
      pdfKey = reports.pdf_r2_key;
    }

    return {
      assessment_id,
      conflicts,
      scores,
      agents: {
        agent2,
        agent3,
        agent4,
        agent5,
        agent6,
        agent7,
        agent8: {
          ...(agent8 as object),
          excel_r2_key: excelKey,
          pdf_r2_key: pdfKey,
        },
      },
    };
  }
}
