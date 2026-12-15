import { z } from "zod";
import { getExtractedResume } from "../../db/assessments.js";
import {
  completeAgentExecution,
  startAgentExecution,
} from "../../db/executions.js";
import { runAgent3Experience } from "../../agents/agent3.js";
import { assertAgentOutputSafe } from "../../agents/guarded.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const analyseAchievementsInputSchema = {
  assessment_id: z.string().min(1),
};

export const analyseAchievementsHandler = withMcpAudit(
  "analyse_achievements",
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
      agent_id: "agent_3_experience",
      stage: 2,
    });
    try {
      const result = runAgent3Experience(resume);
      assertAgentOutputSafe(result);
      await completeAgentExecution(env.DB, {
        execution_id: executionId,
        user_id: auth.userId,
        status: "completed",
        output_json: result,
      });
      return {
        achievements_by_role: result.roles.map((r) => ({
          employment_fact_id: r.employment_fact_id,
          achievements: r.achievements,
          bullet_classifications: r.bullets,
        })),
        clarification_questions: result.clarification_questions,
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
