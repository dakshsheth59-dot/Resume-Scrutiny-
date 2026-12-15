import { newId } from "../lib/ids.js";

export type ReportArtifactKind = "excel" | "pdf" | "docx" | "markdown";

export interface ReportArtifactRow {
  artifact_id: string;
  assessment_id: string;
  user_id: string;
  kind: ReportArtifactKind;
  r2_key: string;
  mime_type: string;
  byte_size: number | null;
  created_at: string;
}

export async function insertReportArtifact(
  db: D1Database,
  input: {
    user_id: string;
    assessment_id: string;
    kind: ReportArtifactKind;
    r2_key: string;
    mime_type: string;
    byte_size?: number;
  },
): Promise<string> {
  const artifactId = newId("artifact");
  await db
    .prepare(
      `INSERT INTO report_artifacts (
        artifact_id, assessment_id, user_id, kind, r2_key, mime_type, byte_size
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      artifactId,
      input.assessment_id,
      input.user_id,
      input.kind,
      input.r2_key,
      input.mime_type,
      input.byte_size ?? null,
    )
    .run();
  return artifactId;
}

export async function listReportArtifacts(
  db: D1Database,
  userId: string,
  assessmentId: string,
): Promise<ReportArtifactRow[]> {
  const result = await db
    .prepare(
      `SELECT artifact_id, assessment_id, user_id, kind, r2_key, mime_type,
              byte_size, created_at
       FROM report_artifacts
       WHERE user_id = ? AND assessment_id = ?
       ORDER BY created_at DESC`,
    )
    .bind(userId, assessmentId)
    .all();
  return (result.results ?? []) as unknown as ReportArtifactRow[];
}

export async function getLatestAgentOutputs(
  db: D1Database,
  userId: string,
  assessmentId: string,
): Promise<Record<string, unknown>> {
  const result = await db
    .prepare(
      `SELECT agent_id, output_json, created_at
       FROM agent_executions
       WHERE user_id = ? AND assessment_id = ? AND status = 'completed'
         AND output_json IS NOT NULL
       ORDER BY created_at DESC`,
    )
    .bind(userId, assessmentId)
    .all<{ agent_id: string; output_json: string }>();

  const agents: Record<string, unknown> = {};
  for (const row of result.results ?? []) {
    const key = row.agent_id;
    if (agents[key] !== undefined) continue;
    try {
      agents[key] = JSON.parse(row.output_json);
    } catch {
      agents[key] = row.output_json;
    }
  }
  return agents;
}

export async function getAssessmentScoresJson(
  db: D1Database,
  userId: string,
  assessmentId: string,
): Promise<unknown | null> {
  const row = await db
    .prepare(
      `SELECT scores_json FROM assessment_scores
       WHERE user_id = ? AND assessment_id = ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(userId, assessmentId)
    .first<{ scores_json: string }>();
  if (!row?.scores_json) return null;
  try {
    return JSON.parse(row.scores_json);
  } catch {
    return row.scores_json;
  }
}
