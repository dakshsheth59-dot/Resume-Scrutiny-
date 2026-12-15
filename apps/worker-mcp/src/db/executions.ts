import { newId } from "../lib/ids.js";

export async function startAgentExecution(
  db: D1Database,
  input: {
    user_id: string;
    assessment_id: string;
    agent_id: string;
    stage: number;
    input_json?: unknown;
  },
): Promise<string> {
  const executionId = newId("exec");
  await db
    .prepare(
      `INSERT INTO agent_executions (
        execution_id, assessment_id, user_id, agent_id, stage, status,
        input_json, started_at
      ) VALUES (?, ?, ?, ?, ?, 'running', ?,
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
    )
    .bind(
      executionId,
      input.assessment_id,
      input.user_id,
      input.agent_id,
      input.stage,
      input.input_json ? JSON.stringify(input.input_json) : null,
    )
    .run();
  return executionId;
}

export async function completeAgentExecution(
  db: D1Database,
  input: {
    execution_id: string;
    user_id: string;
    status: "completed" | "failed" | "conflict_detected";
    output_json?: unknown;
    error_message?: string;
  },
): Promise<void> {
  await db
    .prepare(
      `UPDATE agent_executions
       SET status = ?,
           output_json = COALESCE(?, output_json),
           error_message = ?,
           completed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE execution_id = ? AND user_id = ?`,
    )
    .bind(
      input.status,
      input.output_json ? JSON.stringify(input.output_json) : null,
      input.error_message ?? null,
      input.execution_id,
      input.user_id,
    )
    .run();
}

export async function setAssessmentStatus(
  db: D1Database,
  userId: string,
  assessmentId: string,
  status: string,
): Promise<void> {
  await db
    .prepare(
      `UPDATE assessments
       SET status = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE assessment_id = ? AND user_id = ?`,
    )
    .bind(status, assessmentId, userId)
    .run();
}

export async function saveAssessmentScores(
  db: D1Database,
  input: {
    user_id: string;
    assessment_id: string;
    scores_json: unknown;
  },
): Promise<string> {
  const scoreId = newId("score");
  await db
    .prepare(
      `DELETE FROM assessment_scores WHERE assessment_id = ? AND user_id = ?`,
    )
    .bind(input.assessment_id, input.user_id)
    .run();
  await db
    .prepare(
      `INSERT INTO assessment_scores (score_id, assessment_id, user_id, scores_json)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(
      scoreId,
      input.assessment_id,
      input.user_id,
      JSON.stringify(input.scores_json),
    )
    .run();
  return scoreId;
}
