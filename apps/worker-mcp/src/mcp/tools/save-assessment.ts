import { z } from "zod";
import { saveCandidateAssessmentBundle } from "../../db/assessments.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const saveAssessmentInputSchema = {
  assessment_id: z.string().min(1),
  bundle: z.record(z.string(), z.unknown()),
};

export const saveAssessmentHandler = withMcpAudit(
  "save_candidate_assessment",
  async (args: { assessment_id: string; bundle: Record<string, unknown> }) => {
    const { env, auth } = getMcpState();
    await saveCandidateAssessmentBundle(env.DB, {
      user_id: auth.userId,
      assessment_id: args.assessment_id,
      bundle_json: args.bundle,
    });
    return {
      assessment_id: args.assessment_id,
      saved: true,
    };
  },
);
