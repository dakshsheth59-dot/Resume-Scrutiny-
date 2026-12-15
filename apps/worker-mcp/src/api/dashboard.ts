/**
 * Dashboard-oriented REST handlers (Phase 7).
 */
import { runAgent1Extraction } from "../agents/agent1.js";
import {
  ALL_REWRITE_VARIANTS,
  runAgent7Rewrite,
  runAllRewriteVariants,
} from "../agents/agent7.js";
import type { AuthContext } from "../auth/middleware.js";
import {
  createAssessment,
  getAssessmentForUser,
  getExtractedResume,
  getLatestResumeDocument,
  insertResumeDocument,
  saveExtractedResume,
} from "../db/assessments.js";
import {
  getAssessmentScoresJson,
  getLatestAgentOutputs,
  listReportArtifacts,
} from "../db/artifacts.js";
import {
  listRewriteProposals,
  saveRewriteProposal,
  updateRewriteDiffApproval,
} from "../db/rewrites.js";
import { loadAssessmentTargets } from "../db/targets.js";
import type { Env } from "../env.js";
import { extractResumeDocument } from "../extractors/index.js";
import { newId } from "../lib/ids.js";
import { jobDescriptionKey, reportObjectKey, resumeObjectKey } from "../storage/keys.js";
import {
  getUserObject,
  hashAndStoreResume,
  putUserObject,
} from "../storage/r2.js";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function decodeBase64(content: string): Uint8Array {
  const cleaned = content.replace(/^data:[^;]+;base64,/, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function handleDashboardRoutes(
  request: Request,
  env: Env,
  auth: AuthContext,
  path: string,
): Promise<Response | null> {
  if (request.method === "POST" && path === "/assessments/upload") {
    const body = (await request.json()) as {
      filename: string;
      mime_type: string;
      content_base64: string;
      assessment_id?: string;
      job_description_text?: string;
      target_job_title?: string;
      target_company?: string;
      target_industry?: string;
      country?: string;
      city?: string;
      seniority?: string;
      salary_min?: number;
      salary_max?: number;
      salary_currency?: string;
    };
    if (!body.filename || !body.mime_type || !body.content_base64) {
      return json(
        {
          ok: false,
          error: "filename, mime_type, content_base64 required",
        },
        400,
      );
    }
    const bytes = decodeBase64(body.content_base64);
    let assessmentId = body.assessment_id;
    if (!assessmentId) {
      assessmentId = await createAssessment(env.DB, {
        user_id: auth.userId,
        target_job_title: body.target_job_title,
        target_company: body.target_company,
        target_industry: body.target_industry,
        country: body.country,
        city: body.city,
        seniority: body.seniority,
        salary_min: body.salary_min,
        salary_max: body.salary_max,
        salary_currency: body.salary_currency,
      });
    } else if (body.target_job_title) {
      await env.DB.prepare(
        `UPDATE assessments SET
           target_job_title = COALESCE(?, target_job_title),
           target_company = COALESCE(?, target_company),
           target_industry = COALESCE(?, target_industry),
           country = COALESCE(?, country),
           city = COALESCE(?, city),
           seniority = COALESCE(?, seniority),
           salary_min = COALESCE(?, salary_min),
           salary_max = COALESCE(?, salary_max),
           salary_currency = COALESCE(?, salary_currency),
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE assessment_id = ? AND user_id = ?`,
      )
        .bind(
          body.target_job_title ?? null,
          body.target_company ?? null,
          body.target_industry ?? null,
          body.country ?? null,
          body.city ?? null,
          body.seniority ?? null,
          body.salary_min ?? null,
          body.salary_max ?? null,
          body.salary_currency ?? null,
          assessmentId,
          auth.userId,
        )
        .run();
    }

    const provisionalId = crypto.randomUUID().replace(/-/g, "");
    const key = resumeObjectKey(
      auth.userId,
      assessmentId,
      provisionalId,
      body.filename,
    );
    const stored = await hashAndStoreResume({
      bucket: env.RESUME_BUCKET,
      userId: auth.userId,
      key,
      filename: body.filename,
      mime_type: body.mime_type,
      bytes,
    });
    const documentId = await insertResumeDocument(env.DB, {
      user_id: auth.userId,
      assessment_id: assessmentId,
      r2_key: stored.r2_key,
      filename: stored.filename,
      mime_type: stored.mime_type,
      byte_size: stored.byte_size,
      sha256: stored.sha256,
    });

    if (body.job_description_text?.trim()) {
      const jdKey = jobDescriptionKey(
        auth.userId,
        assessmentId,
        newId("jd"),
      );
      await putUserObject(
        env.RESUME_BUCKET,
        auth.userId,
        jdKey,
        body.job_description_text,
        { contentType: "text/plain; charset=utf-8" },
      );
    }

    return json({
      ok: true,
      assessment_id: assessmentId,
      document_id: documentId,
      r2_key: stored.r2_key,
      byte_size: stored.byte_size,
    });
  }

  const extract = path.match(/^\/assessments\/([^/]+)\/extract$/);
  if (request.method === "POST" && extract) {
    const assessmentId = extract[1]!;
    const assessment = await getAssessmentForUser(
      env.DB,
      auth.userId,
      assessmentId,
    );
    if (!assessment) {
      return json({ ok: false, error: "Assessment not found" }, 404);
    }
    const document = await getLatestResumeDocument(
      env.DB,
      auth.userId,
      assessmentId,
    );
    if (!document) {
      return json({ ok: false, error: "No resume uploaded" }, 404);
    }
    const object = await getUserObject(
      env.RESUME_BUCKET,
      auth.userId,
      String(document.r2_key),
    );
    if (!object) {
      return json({ ok: false, error: "R2 object missing" }, 404);
    }
    const buf = new Uint8Array(await object.arrayBuffer());
    const extractedDoc = await extractResumeDocument({
      bytes: buf,
      mime_type: String(document.mime_type),
      filename: String(document.filename),
    });
    const agent1 = runAgent1Extraction({
      document: extractedDoc,
      sha256: String(document.sha256),
    });
    await saveExtractedResume(env.DB, {
      user_id: auth.userId,
      assessment_id: assessmentId,
      document_id: String(document.document_id),
      resume: agent1.resume,
    });
    return json({
      ok: true,
      assessment_id: assessmentId,
      resume: agent1.resume,
      agent: agent1,
    });
  }

  const detail = path.match(/^\/assessments\/([^/]+)\/detail$/);
  if (request.method === "GET" && detail) {
    const assessmentId = detail[1]!;
    const assessment = await getAssessmentForUser(
      env.DB,
      auth.userId,
      assessmentId,
    );
    if (!assessment) {
      return json({ ok: false, error: "Assessment not found" }, 404);
    }
    const document = await getLatestResumeDocument(
      env.DB,
      auth.userId,
      assessmentId,
    );
    const resume = await getExtractedResume(env.DB, auth.userId, assessmentId);
    const scores = await getAssessmentScoresJson(
      env.DB,
      auth.userId,
      assessmentId,
    );
    const agents = await getLatestAgentOutputs(
      env.DB,
      auth.userId,
      assessmentId,
    );
    const executions = await env.DB.prepare(
      `SELECT execution_id, agent_id, stage, status, error_message, created_at, completed_at
       FROM agent_executions
       WHERE user_id = ? AND assessment_id = ?
       ORDER BY created_at ASC`,
    )
      .bind(auth.userId, assessmentId)
      .all();
    const rewrites = await listRewriteProposals(
      env.DB,
      auth.userId,
      assessmentId,
    );
    const artifacts = await listReportArtifacts(
      env.DB,
      auth.userId,
      assessmentId,
    );
    const targets = await loadAssessmentTargets(
      env.DB,
      auth.userId,
      assessmentId,
    );
    return json({
      ok: true,
      assessment,
      document,
      extracted_resume: resume,
      scores,
      agents,
      agent_executions: executions.results ?? [],
      rewrite_proposals: rewrites,
      artifacts,
      targets,
    });
  }

  const rewritesPath = path.match(/^\/assessments\/([^/]+)\/rewrites$/);
  if (request.method === "POST" && rewritesPath) {
    const assessmentId = rewritesPath[1]!;
    const body = (await request.json().catch(() => ({}))) as {
      variant?: (typeof ALL_REWRITE_VARIANTS)[number];
      all_variants?: boolean;
      clarifications?: Array<{
        target_fact_id: string;
        clarification_text: string;
      }>;
      proposal_id?: string;
      diff_id?: string;
      approval_status?: "pending" | "approved" | "rejected";
    };

    if (body.proposal_id && body.diff_id && body.approval_status) {
      const updated = await updateRewriteDiffApproval(env.DB, {
        user_id: auth.userId,
        assessment_id: assessmentId,
        proposal_id: body.proposal_id,
        diff_id: body.diff_id,
        approval_status: body.approval_status,
      });
      return json({ ok: true, updated_diff: updated });
    }

    const resume = await getExtractedResume(env.DB, auth.userId, assessmentId);
    if (!resume) {
      return json({ ok: false, error: "Extracted resume not found" }, 404);
    }
    const targets = await loadAssessmentTargets(
      env.DB,
      auth.userId,
      assessmentId,
    );
    const target = targets[0];

    if (body.all_variants) {
      const results = runAllRewriteVariants({
        resume,
        target,
        clarifications: body.clarifications,
      });
      const proposal_ids: string[] = [];
      for (const result of results) {
        proposal_ids.push(
          await saveRewriteProposal(env.DB, {
            user_id: auth.userId,
            assessment_id: assessmentId,
            result,
          }),
        );
      }
      return json({
        ok: true,
        variants: ALL_REWRITE_VARIANTS,
        proposal_ids,
        results,
      });
    }

    const variant = body.variant ?? "general_professional";
    const result = runAgent7Rewrite({
      resume,
      variant,
      target,
      clarifications: body.clarifications,
    });
    const proposal_id = await saveRewriteProposal(env.DB, {
      user_id: auth.userId,
      assessment_id: assessmentId,
      result,
    });
    return json({ ok: true, proposal_id, result });
  }

  const exportPath = path.match(
    /^\/assessments\/([^/]+)\/exports\/(markdown|docx|pdf)$/,
  );
  if (request.method === "POST" && exportPath) {
    const assessmentId = exportPath[1]!;
    const format = exportPath[2] as "markdown" | "docx" | "pdf";
    const body = (await request.json().catch(() => ({}))) as {
      proposal_id?: string;
    };
    const proposals = await listRewriteProposals(
      env.DB,
      auth.userId,
      assessmentId,
    );
    const proposal = body.proposal_id
      ? proposals.find((p) => p.proposal_id === body.proposal_id)
      : proposals[0];
    const resume = await getExtractedResume(env.DB, auth.userId, assessmentId);
    if (!resume) {
      return json({ ok: false, error: "Extracted resume not found" }, 404);
    }

    const diffs =
      (proposal?.diffs as Array<{
        proposed_text: string;
        approval_status: string;
      }>) ?? [];
    const approved = diffs.filter((d) => d.approval_status === "approved");
    const lines = [
      `# ${resume.contact?.full_name ?? "Resume"}`,
      "",
      resume.summary?.text ? `## Summary\n${resume.summary.text}` : "",
      "",
      "## Experience highlights (approved rewrites)",
      ...(approved.length > 0
        ? approved.map((d) => `- ${d.proposed_text}`)
        : diffs.slice(0, 8).map((d) => `- ${d.proposed_text}`)),
      "",
      "## Skills",
      ...resume.technical_skills.map((s) => `- ${s.name}`),
    ]
      .filter(Boolean)
      .join("\n");

    if (format === "markdown") {
      const filename = `resume_${assessmentId}.md`;
      const bytes = new TextEncoder().encode(lines);
      const r2Key = reportObjectKey(
        auth.userId,
        assessmentId,
        "markdown",
        filename,
      );
      await putUserObject(env.RESUME_BUCKET, auth.userId, r2Key, bytes, {
        contentType: "text/markdown; charset=utf-8",
      });
      return json({
        ok: true,
        format,
        r2_key: r2Key,
        content: lines,
        mime_type: "text/markdown",
      });
    }

    const filename =
      format === "docx"
        ? `resume_${assessmentId}.txt`
        : `resume_${assessmentId}.txt`;
    const bytes = new TextEncoder().encode(lines);
    const kind = format === "docx" ? "docx" : "pdf";
    const r2Key = reportObjectKey(auth.userId, assessmentId, kind, filename);
    await putUserObject(env.RESUME_BUCKET, auth.userId, r2Key, bytes, {
      contentType: "text/plain; charset=utf-8",
    });
    return json({
      ok: true,
      format,
      r2_key: r2Key,
      content: lines,
      mime_type: "text/plain",
      note: "Exports approved rewrite text; assessment Excel/PDF reports use report-service.",
    });
  }

  return null;
}
