import { z } from "zod";
import { getExtractedResume } from "../../db/assessments.js";
import {
  completeAgentExecution,
  startAgentExecution,
} from "../../db/executions.js";
import { compareJobDescription } from "../../agents/agent4.js";
import { assertAgentOutputSafe } from "../../agents/guarded.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const compareJobDescriptionInputSchema = {
  assessment_id: z.string().min(1),
  job_description_text: z.string().min(20),
  target_job_title: z.string().optional(),
};

export const compareJobDescriptionHandler = withMcpAudit(
  "compare_job_description",
  async (args: {
    assessment_id: string;
    job_description_text: string;
    target_job_title?: string;
  }) => {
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
      agent_id: "agent_4_job_market",
      stage: 2,
    });
    try {
      const result = await compareJobDescription({
        resume,
        job_description_text: args.job_description_text,
        target_job_title: args.target_job_title,
        apiConfig: {
          adzunaAppId: env.ADZUNA_APP_ID,
          adzunaAppKey: env.ADZUNA_APP_KEY,
        },
      });
      assertAgentOutputSafe(result);
      await completeAgentExecution(env.DB, {
        execution_id: executionId,
        user_id: auth.userId,
        status: "completed",
        output_json: result,
      });
      return result;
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
