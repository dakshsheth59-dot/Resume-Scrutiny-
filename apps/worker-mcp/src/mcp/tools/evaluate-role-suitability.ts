import { z } from "zod";
import { getExtractedResume } from "../../db/assessments.js";
import {
  completeAgentExecution,
  startAgentExecution,
} from "../../db/executions.js";
import { runAgent4JobMarket } from "../../agents/agent4.js";
import { assertAgentOutputSafe } from "../../agents/guarded.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

const TargetSchema = z.object({
  target_job_title: z.string().optional(),
  target_company: z.string().optional(),
  target_industry: z.string().optional(),
  country: z.string().optional(),
  city: z.string().optional(),
  seniority: z.string().optional(),
  job_description_text: z.string().optional(),
});

export const evaluateRoleSuitabilityInputSchema = {
  assessment_id: z.string().min(1),
  targets: z.array(TargetSchema).min(1).max(5),
};

export const evaluateRoleSuitabilityHandler = withMcpAudit(
  "evaluate_role_suitability",
  async (args: {
    assessment_id: string;
    targets: Array<z.infer<typeof TargetSchema>>;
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
      const result = await runAgent4JobMarket({
        resume,
        targets: args.targets,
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
      return {
        assessments: result.assessments.map((a) => ({
          target: a.target,
          suitability_score_input: a.suitability_score_input,
          skills_match_count: a.role_specific_fit.skills_match.length,
          gap_count: a.role_specific_fit.gaps.length,
          emerging_skills: a.role_specific_fit.emerging_skills,
          data_sources_used: a.data_sources_used,
          general_employability_notes: a.general_employability_notes,
          role_specific_fit: a.role_specific_fit,
        })),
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
