import { z } from "zod";
import { getExtractedResume } from "../../db/assessments.js";
import {
  completeAgentExecution,
  startAgentExecution,
} from "../../db/executions.js";
import { runAgent2AtsStructure } from "../../agents/agent2.js";
import { assertAgentOutputSafe } from "../../agents/guarded.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const runAtsAuditInputSchema = {
  assessment_id: z.string().min(1),
};

export const runAtsAuditHandler = withMcpAudit(
  "run_ats_audit",
  async (args: { assessment_id: string }) => {
    const { env, auth } = getMcpState();
    const resume = await getExtractedResume(
      env.DB,
      auth.userId,
      args.assessment_id,
    );
    if (!resume) throw new Error("Extracted resume not found for user");

    const executionId = await startAgentExecution(env.DB, {
      user_id: auth.userId,
      assessment_id: args.assessment_id,
      agent_id: "agent_2_ats_structure",
      stage: 2,
    });
    try {
      const result = runAgent2AtsStructure(resume);
      assertAgentOutputSafe(result);
      await completeAgentExecution(env.DB, {
        execution_id: executionId,
        user_id: auth.userId,
        status: "completed",
        output_json: result,
      });
      return {
        ats_compatibility: result.ats_compatibility,
        structure_score_input: result.structure_score_input,
      };
    } catch (err) {
      await completeAgentExecution(env.DB, {
        execution_id: executionId,
        user_id: auth.userId,
        status: "failed",
        error_message: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },
);
