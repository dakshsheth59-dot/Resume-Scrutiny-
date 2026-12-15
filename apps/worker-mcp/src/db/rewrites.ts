import type {
  Agent7RewriteResult,
  ApprovalStatus,
  RewriteDiffItem,
} from "@resume-scrutiny/shared-schemas";
import { newId } from "../lib/ids.js";
import { getAssessmentForUser } from "./assessments.js";

export async function saveRewriteProposal(
  db: D1Database,
  input: {
    user_id: string;
    assessment_id: string;
    result: Agent7RewriteResult;
  },
): Promise<string> {
  const owned = await getAssessmentForUser(
    db,
    input.user_id,
    input.assessment_id,
  );
  if (!owned) throw new Error("Assessment not found for user");

  const proposalId = newId("rewrite");
  await db
    .prepare(
      `INSERT INTO rewrite_proposals (
        proposal_id, assessment_id, user_id, variant, diffs_json
      ) VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(
      proposalId,
      input.assessment_id,
      input.user_id,
      input.result.variant,
      JSON.stringify(input.result.diffs),
    )
    .run();
  return proposalId;
}

export async function listRewriteProposals(
  db: D1Database,
  userId: string,
  assessmentId: string,
): Promise<Array<Record<string, unknown>>> {
  const rows = await db
    .prepare(
      `SELECT proposal_id, variant, diffs_json, created_at, updated_at
       FROM rewrite_proposals
       WHERE user_id = ? AND assessment_id = ?
       ORDER BY created_at DESC`,
    )
    .bind(userId, assessmentId)
    .all();
  return (rows.results ?? []).map((row) => ({
    ...row,
    diffs: JSON.parse(String(row.diffs_json)),
  }));
}

export async function updateRewriteDiffApproval(
  db: D1Database,
  input: {
    user_id: string;
    assessment_id: string;
    proposal_id: string;
    diff_id: string;
    approval_status: ApprovalStatus;
  },
): Promise<RewriteDiffItem> {
  const row = await db
    .prepare(
      `SELECT diffs_json FROM rewrite_proposals
       WHERE proposal_id = ? AND assessment_id = ? AND user_id = ?`,
    )
    .bind(input.proposal_id, input.assessment_id, input.user_id)
    .first<{ diffs_json: string }>();
  if (!row) throw new Error("Rewrite proposal not found for user");

  const diffs = JSON.parse(row.diffs_json) as RewriteDiffItem[];
  const idx = diffs.findIndex((d) => d.diff_id === input.diff_id);
  if (idx < 0) throw new Error("Diff not found in proposal");
  const current = diffs[idx]!;
  if (current.metric_verification_check.passed === false) {
    throw new Error("Cannot approve a diff that failed metric verification");
  }
  diffs[idx] = { ...current, approval_status: input.approval_status };

  await db
    .prepare(
      `UPDATE rewrite_proposals
       SET diffs_json = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE proposal_id = ? AND user_id = ?`,
    )
    .bind(JSON.stringify(diffs), input.proposal_id, input.user_id)
    .run();

  return diffs[idx]!;
}
