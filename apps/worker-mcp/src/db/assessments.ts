import type { CanonicalResume } from "@resume-scrutiny/shared-schemas";
import { newId } from "../lib/ids.js";

export async function ensureUser(
  db: D1Database,
  userId: string,
  email?: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO users (user_id, email)
       VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         email = COALESCE(excluded.email, users.email),
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    )
    .bind(userId, email ?? null)
    .run();
}

export async function createAssessment(
  db: D1Database,
  input: {
    user_id: string;
    target_job_title?: string;
    target_company?: string;
    target_industry?: string;
    country?: string;
    city?: string;
    seniority?: string;
    salary_min?: number;
    salary_max?: number;
    salary_currency?: string;
  },
): Promise<string> {
  const assessmentId = newId("assess");
  await ensureUser(db, input.user_id);
  await db
    .prepare(
      `INSERT INTO assessments (
        assessment_id, user_id, status,
        target_job_title, target_company, target_industry,
        country, city, seniority,
        salary_min, salary_max, salary_currency
      ) VALUES (?, ?, 'created', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      assessmentId,
      input.user_id,
      input.target_job_title ?? null,
      input.target_company ?? null,
      input.target_industry ?? null,
      input.country ?? null,
      input.city ?? null,
      input.seniority ?? null,
      input.salary_min ?? null,
      input.salary_max ?? null,
      input.salary_currency ?? "USD",
    )
    .run();
  return assessmentId;
}

export async function getAssessmentForUser(
  db: D1Database,
  userId: string,
  assessmentId: string,
): Promise<Record<string, unknown> | null> {
  return (
    (await db
      .prepare(
        `SELECT * FROM assessments WHERE assessment_id = ? AND user_id = ?`,
      )
      .bind(assessmentId, userId)
      .first()) ?? null
  );
}

export async function listAssessmentsForUser(
  db: D1Database,
  userId: string,
  limit = 20,
): Promise<Record<string, unknown>[]> {
  const result = await db
    .prepare(
      `SELECT assessment_id, status, target_job_title, target_company,
              created_at, updated_at, completed_at
       FROM assessments
       WHERE user_id = ? AND status != 'deleted'
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .bind(userId, limit)
    .all();
  return (result.results ?? []) as Record<string, unknown>[];
}

export async function insertResumeDocument(
  db: D1Database,
  input: {
    user_id: string;
    assessment_id: string;
    r2_key: string;
    filename: string;
    mime_type: string;
    byte_size: number;
    sha256: string;
  },
): Promise<string> {
  const documentId = newId("doc");
  await db
    .prepare(
      `INSERT INTO resume_documents (
        document_id, assessment_id, user_id, r2_key, filename,
        mime_type, byte_size, sha256
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      documentId,
      input.assessment_id,
      input.user_id,
      input.r2_key,
      input.filename,
      input.mime_type,
      input.byte_size,
      input.sha256,
    )
    .run();
  await db
    .prepare(
      `UPDATE assessments
       SET status = 'uploaded',
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE assessment_id = ? AND user_id = ?`,
    )
    .bind(input.assessment_id, input.user_id)
    .run();
  return documentId;
}

export async function getLatestResumeDocument(
  db: D1Database,
  userId: string,
  assessmentId: string,
): Promise<Record<string, unknown> | null> {
  return (
    (await db
      .prepare(
        `SELECT * FROM resume_documents
         WHERE user_id = ? AND assessment_id = ?
         ORDER BY created_at DESC
         LIMIT 1`,
      )
      .bind(userId, assessmentId)
      .first()) ?? null
  );
}

export async function saveExtractedResume(
  db: D1Database,
  input: {
    user_id: string;
    assessment_id: string;
    document_id: string;
    resume: CanonicalResume;
  },
): Promise<string> {
  const extractionId = newId("extract");
  await db
    .prepare(
      `DELETE FROM extracted_resumes
       WHERE assessment_id = ? AND user_id = ?`,
    )
    .bind(input.assessment_id, input.user_id)
    .run();

  await db
    .prepare(
      `INSERT INTO extracted_resumes (
        extraction_id, assessment_id, user_id, document_id, canonical_json
      ) VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(
      extractionId,
      input.assessment_id,
      input.user_id,
      input.document_id,
      JSON.stringify(input.resume),
    )
    .run();

  await db
    .prepare(
      `UPDATE assessments
       SET status = 'extracted',
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE assessment_id = ? AND user_id = ?`,
    )
    .bind(input.assessment_id, input.user_id)
    .run();

  return extractionId;
}

export async function getExtractedResume(
  db: D1Database,
  userId: string,
  assessmentId: string,
): Promise<CanonicalResume | null> {
  const row = await db
    .prepare(
      `SELECT canonical_json FROM extracted_resumes
       WHERE user_id = ? AND assessment_id = ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(userId, assessmentId)
    .first<{ canonical_json: string }>();
  if (!row?.canonical_json) return null;
  return JSON.parse(row.canonical_json) as CanonicalResume;
}

export async function saveCandidateAssessmentBundle(
  db: D1Database,
  input: {
    user_id: string;
    assessment_id: string;
    bundle_json: unknown;
  },
): Promise<void> {
  const owned = await getAssessmentForUser(
    db,
    input.user_id,
    input.assessment_id,
  );
  if (!owned) {
    throw new Error("Assessment not found for user");
  }
  // Store the consolidated bundle as an agent_executions row for Agent 0 snapshot.
  await db
    .prepare(
      `INSERT INTO agent_executions (
        execution_id, assessment_id, user_id, agent_id, stage, status,
        output_json, started_at, completed_at
      ) VALUES (?, ?, ?, 'agent_0_orchestrator', 0, 'completed', ?, 
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
    )
    .bind(
      newId("exec"),
      input.assessment_id,
      input.user_id,
      JSON.stringify(input.bundle_json),
    )
    .run();
  await db
    .prepare(
      `UPDATE assessments
       SET status = 'completed',
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
           completed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE assessment_id = ? AND user_id = ?`,
    )
    .bind(input.assessment_id, input.user_id)
    .run();
}

export async function retrievePreviousAssessment(
  db: D1Database,
  userId: string,
  assessmentId?: string,
): Promise<Record<string, unknown>> {
  if (assessmentId) {
    const assessment = await getAssessmentForUser(db, userId, assessmentId);
    if (!assessment) {
      throw new Error("Assessment not found for user");
    }
    const document = await getLatestResumeDocument(db, userId, assessmentId);
    const extracted = await getExtractedResume(db, userId, assessmentId);
    const executions = await db
      .prepare(
        `SELECT execution_id, agent_id, stage, status, created_at, completed_at
         FROM agent_executions
         WHERE user_id = ? AND assessment_id = ?
         ORDER BY created_at ASC`,
      )
      .bind(userId, assessmentId)
      .all();
    return {
      assessment,
      document,
      extracted_resume: extracted,
      agent_executions: executions.results ?? [],
    };
  }
  return { assessments: await listAssessmentsForUser(db, userId) };
}

/**
 * Hard cascading delete: D1 rows (FK CASCADE) + caller must delete R2 objects.
 */
export async function deleteAssessmentRecords(
  db: D1Database,
  userId: string,
  assessmentId: string,
): Promise<boolean> {
  const owned = await getAssessmentForUser(db, userId, assessmentId);
  if (!owned) return false;
  await db
    .prepare(`DELETE FROM assessments WHERE assessment_id = ? AND user_id = ?`)
    .bind(assessmentId, userId)
    .run();
  return true;
}
