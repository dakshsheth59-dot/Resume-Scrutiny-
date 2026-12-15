import { z } from "zod";
import { getExtractedResume } from "../../db/assessments.js";
import { loadAssessmentTargets } from "../../db/targets.js";
import {
  completeAgentExecution,
  startAgentExecution,
} from "../../db/executions.js";
import { researchRoleMarket } from "../../job-market/research.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const researchJobMarketInputSchema = {
  assessment_id: z.string().min(1),
  target_job_title: z.string().optional(),
  target_industry: z.string().optional(),
  country: z.string().optional(),
  city: z.string().optional(),
};

export const researchJobMarketHandler = withMcpAudit(
  "research_job_market",
  async (args: {
    assessment_id: string;
    target_job_title?: string;
    target_industry?: string;
    country?: string;
    city?: string;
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
              country: args.country,
              city: args.city,
            },
          ]
        : undefined,
    );

    const executionId = await startAgentExecution(env.DB, {
      user_id: auth.userId,
      assessment_id: args.assessment_id,
      agent_id: "agent_4_job_market",
      stage: 2,
    });

    try {
      const research = await researchRoleMarket(targets[0]!, {
        adzunaAppId: env.ADZUNA_APP_ID,
        adzunaAppKey: env.ADZUNA_APP_KEY,
        country: args.country ?? targets[0]?.country,
      });
      await completeAgentExecution(env.DB, {
        execution_id: executionId,
        user_id: auth.userId,
        status: "completed",
        output_json: research,
      });
      return {
        target: research.target,
        data_sources_used: research.data_sources_used,
        required_skills: research.required_skills,
        preferred_skills: research.preferred_skills,
        emerging_skills: research.emerging_skills,
        api_listings: research.api_listings,
        notes: research.notes,
        taxonomy_roles: research.taxonomy.map((t) => t.role_key),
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
