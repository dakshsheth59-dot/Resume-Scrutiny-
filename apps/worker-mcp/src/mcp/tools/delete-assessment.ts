import { z } from "zod";
import { deleteAssessmentRecords } from "../../db/assessments.js";
import { deleteAssessmentObjects } from "../../storage/r2.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const deleteAssessmentInputSchema = {
  assessment_id: z.string().min(1),
  confirm: z.literal(true),
};

export const deleteAssessmentHandler = withMcpAudit(
  "delete_candidate_assessment",
  async (args: { assessment_id: string; confirm: true }) => {
    const { env, auth } = getMcpState();

    const r2Deleted = await deleteAssessmentObjects(
      env.RESUME_BUCKET,
      auth.userId,
      args.assessment_id,
    );
    const removed = await deleteAssessmentRecords(
      env.DB,
      auth.userId,
      args.assessment_id,
    );
    if (!removed) {
      throw new Error("Assessment not found for user");
    }
    return {
      assessment_id: args.assessment_id,
      deleted: true,
      r2_objects_deleted: r2Deleted,
    };
  },
);
