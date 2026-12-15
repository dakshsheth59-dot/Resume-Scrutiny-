import { z } from "zod";
import {
  ALL_REWRITE_VARIANTS,
  runAgent7Rewrite,
  runAllRewriteVariants,
} from "../../agents/agent7.js";
import { getExtractedResume } from "../../db/assessments.js";
import {
  completeAgentExecution,
  startAgentExecution,
} from "../../db/executions.js";
import {
  listRewriteProposals,
  saveRewriteProposal,
  updateRewriteDiffApproval,
} from "../../db/rewrites.js";
import { loadAssessmentTargets } from "../../db/targets.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const rewriteResumeInputSchema = {
  assessment_id: z.string().min(1),
  variant: z
    .enum([
      "general_professional",
      "ats_optimised",
      "job_specific",
      "leadership_focused",
      "industry_specific",
    ])
    .optional(),
  all_variants: z.boolean().optional(),
  clarifications: z
    .array(
      z.object({
        target_fact_id: z.string().min(1),
        clarification_text: z.string().min(1),
      }),
    )
    .optional(),
  // Optional approve/reject mutation on an existing proposal diff
  proposal_id: z.string().optional(),
  diff_id: z.string().optional(),
  approval_status: z.enum(["pending", "approved", "rejected"]).optional(),
  list_only: z.boolean().optional(),
};

export const rewriteResumeHandler = withMcpAudit(
  "rewrite_resume",
  async (args: {
    assessment_id: string;
    variant?:
      | "general_professional"
      | "ats_optimised"
      | "job_specific"
      | "leadership_focused"
      | "industry_specific";
    all_variants?: boolean;
    clarifications?: Array<{
      target_fact_id: string;
      clarification_text: string;
    }>;
    proposal_id?: string;
    diff_id?: string;
    approval_status?: "pending" | "approved" | "rejected";
    list_only?: boolean;
  }) => {
    const { env, auth } = getMcpState();

    if (args.list_only) {
      return {
        proposals: await listRewriteProposals(
          env.DB,
          auth.userId,
          args.assessment_id,
        ),
      };
    }

    if (args.proposal_id && args.diff_id && args.approval_status) {
      const updated = await updateRewriteDiffApproval(env.DB, {
        user_id: auth.userId,
        assessment_id: args.assessment_id,
        proposal_id: args.proposal_id,
        diff_id: args.diff_id,
        approval_status: args.approval_status,
      });
      return { updated_diff: updated };
    }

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
    );
    const target = targets[0];

    const executionId = await startAgentExecution(env.DB, {
      user_id: auth.userId,
      assessment_id: args.assessment_id,
      agent_id: "agent_7_rewriter",
      stage: 3,
    });

    try {
      if (args.all_variants) {
        const results = runAllRewriteVariants({
          resume,
          target,
          clarifications: args.clarifications,
        });
        const proposal_ids: string[] = [];
        for (const result of results) {
          proposal_ids.push(
            await saveRewriteProposal(env.DB, {
              user_id: auth.userId,
              assessment_id: args.assessment_id,
              result,
            }),
          );
        }
        await completeAgentExecution(env.DB, {
          execution_id: executionId,
          user_id: auth.userId,
          status: "completed",
          output_json: { variants: ALL_REWRITE_VARIANTS, proposal_ids },
        });
        return {
          variants: results.map((r, i) => ({
            proposal_id: proposal_ids[i],
            variant: r.variant,
            diff_count: r.diffs.length,
            pending: r.diffs.filter((d) => d.approval_status === "pending")
              .length,
            rejected_for_metrics: r.diffs.filter(
              (d) => d.metric_verification_check.passed === false,
            ).length,
            diffs: r.diffs,
          })),
        };
      }

      const variant = args.variant ?? "general_professional";
      const result = runAgent7Rewrite({
        resume,
        variant,
        target,
        clarifications: args.clarifications,
      });
      const proposal_id = await saveRewriteProposal(env.DB, {
        user_id: auth.userId,
        assessment_id: args.assessment_id,
        result,
      });
      await completeAgentExecution(env.DB, {
        execution_id: executionId,
        user_id: auth.userId,
        status: "completed",
        output_json: result,
      });
      return {
        proposal_id,
        variant: result.variant,
        diffs: result.diffs,
        rejected_for_metrics: result.diffs.filter(
          (d) => d.metric_verification_check.passed === false,
        ).length,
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
