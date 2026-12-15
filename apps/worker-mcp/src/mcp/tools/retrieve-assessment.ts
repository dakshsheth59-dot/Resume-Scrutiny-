import { z } from "zod";
import { retrievePreviousAssessment } from "../../db/assessments.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const retrieveAssessmentInputSchema = {
  assessment_id: z.string().optional(),
};

export const retrieveAssessmentHandler = withMcpAudit(
  "retrieve_previous_assessment",
  async (args: { assessment_id?: string }) => {
    const { env, auth } = getMcpState();
    return retrievePreviousAssessment(
      env.DB,
      auth.userId,
      args.assessment_id,
    );
  },
);
