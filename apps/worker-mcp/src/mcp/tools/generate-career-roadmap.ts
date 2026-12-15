import { z } from "zod";
import { getExtractedResume } from "../../db/assessments.js";
import { loadAssessmentTargets } from "../../db/targets.js";
import {
  completeAgentExecution,
  startAgentExecution,
} from "../../db/executions.js";
import { runAgent4JobMarket } from "../../agents/agent4.js";
import { runAgent5SkillsGap } from "../../agents/agent5.js";
import { assertAgentOutputSafe } from "../../agents/guarded.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const generateCareerRoadmapInputSchema = {
  assessment_id: z.string().min(1),
  target_job_title: z.string().optional(),
  target_industry: z.string().optional(),
};

export const generateCareerRoadmapHandler = withMcpAudit(
  "generate_career_roadmap",
  async (args: {
    assessment_id: string;
    target_job_title?: string;
    target_industry?: string;
  }) => {
    const { env, auth } = getMcpState();
    const resume = await getExtractedResume(
      env.DB,
      auth.userId,
      args.assessment_id,
    );
    if (!resume) throw new Error("Extracted resume not found for user");

    const targets = await loadAssessmentTargets(
      env.DB,
      auth.userId,
      args.assessment_id,
      args.target_job_title
        ? [
            {
              target_job_title: args.target_job_title,
              target_industry: args.target_industry,
            },
          ]
        : undefined,
    );

    const agent4 = await runAgent4JobMarket({
      resume,
      targets,
      apiConfig: {
        adzunaAppId: env.ADZUNA_APP_ID,
        adzunaAppKey: env.ADZUNA_APP_KEY,
      },
    });

    const executionId = await startAgentExecution(env.DB, {
      user_id: auth.userId,
      assessment_id: args.assessment_id,
      agent_id: "agent_5_skills_gap",
      stage: 3,
    });
    try {
      const result = runAgent5SkillsGap({ resume, targets, agent4 });
      assertAgentOutputSafe(result);
      await completeAgentExecution(env.DB, {
        execution_id: executionId,
        user_id: auth.userId,
        status: "completed",
        output_json: result,
      });
      return {
        development_plan: result.development_plan,
        certifications: result.certifications,
        skill_matrix_summary: result.skill_matrix.map((s) => ({
          skill: s.skill,
          tier: s.tier,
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
