import { z } from "zod";
import { newId } from "../../lib/ids.js";
import {
  getAssessmentForUser,
  getLatestResumeDocument,
  saveExtractedResume,
} from "../../db/assessments.js";
import { extractResumeDocument } from "../../extractors/index.js";
import { runAgent1Extraction } from "../../agents/agent1.js";
import { getUserObject } from "../../storage/r2.js";
import { getMcpState } from "../context.js";
import { withMcpAudit } from "../with-audit.js";

export const extractResumeInputSchema = {
  assessment_id: z.string().min(1),
};

export const extractResumeHandler = withMcpAudit(
  "extract_resume_information",
  async (args: { assessment_id: string }) => {
    const { env, auth } = getMcpState();
    const assessment = await getAssessmentForUser(
      env.DB,
      auth.userId,
      args.assessment_id,
    );
    if (!assessment) {
      throw new Error("Assessment not found for user");
    }

    const document = await getLatestResumeDocument(
      env.DB,
      auth.userId,
      args.assessment_id,
    );
    if (!document) {
      throw new Error("No resume document uploaded for assessment");
    }

    const r2Key = String(document.r2_key);
    const object = await getUserObject(env.RESUME_BUCKET, auth.userId, r2Key);
    if (!object) {
      throw new Error("Resume object missing from R2");
    }
    const buffer = await object.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    // Track Agent 1 execution
    const executionId = newId("exec");
    await env.DB.prepare(
      `INSERT INTO agent_executions (
        execution_id, assessment_id, user_id, agent_id, stage, status, started_at
      ) VALUES (?, ?, ?, 'agent_1_extraction', 1, 'running',
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
    )
      .bind(executionId, args.assessment_id, auth.userId)
      .run();

    try {
      const extractedDoc = await extractResumeDocument({
        bytes,
        filename: String(document.filename),
        mime_type: String(document.mime_type),
      });
      const agent1 = runAgent1Extraction({
        document: extractedDoc,
        sha256: String(document.sha256),
      });

      const extractionId = await saveExtractedResume(env.DB, {
        user_id: auth.userId,
        assessment_id: args.assessment_id,
        document_id: String(document.document_id),
        resume: agent1.resume,
      });

      await env.DB.prepare(
        `UPDATE agent_executions
         SET status = 'completed',
             output_json = ?,
             completed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE execution_id = ? AND user_id = ?`,
      )
        .bind(JSON.stringify(agent1), executionId, auth.userId)
        .run();

      return {
        extraction_id: extractionId,
        execution_id: executionId,
        agent: agent1,
        fact_count: agent1.resume.extracted_facts.length,
        observation_count: agent1.resume.ai_observations.length,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await env.DB.prepare(
        `UPDATE agent_executions
         SET status = 'failed',
             error_message = ?,
             completed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE execution_id = ? AND user_id = ?`,
      )
        .bind(message, executionId, auth.userId)
        .run();
      throw err;
    }
  },
);
