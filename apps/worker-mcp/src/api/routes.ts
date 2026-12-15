import {
  AuthError,
  requireAccessOrLocal,
} from "../auth/middleware.js";
import type { TargetRoleContext } from "@resume-scrutiny/shared-schemas";
import { runCoreAnalysisPipeline } from "../agents/pipeline.js";
import {
  deleteAssessmentRecords,
  getExtractedResume,
  listAssessmentsForUser,
  retrievePreviousAssessment,
} from "../db/assessments.js";
import { listReportArtifacts } from "../db/artifacts.js";
import {
  completeAgentExecution,
  saveAssessmentScores,
  setAssessmentStatus,
  startAgentExecution,
} from "../db/executions.js";
import { loadAssessmentTargets } from "../db/targets.js";
import type { Env } from "../env.js";
import { generateAndStoreReport } from "../reports/generate-and-store.js";
import { assertUserScopedKey } from "../storage/keys.js";
import { deleteAssessmentObjects, getUserObject } from "../storage/r2.js";
import { handleDashboardRoutes } from "./dashboard.js";

/**
 * /api/* surface (Access JWT protected; local X-User-Id in development).
 */
export async function handleApiRequest(
  request: Request,
  env: Env,
): Promise<Response> {
  try {
    const auth = await requireAccessOrLocal(request, env);
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api/, "") || "/";

    if (request.method === "GET" && path === "/health") {
      return Response.json({ ok: true, user_id: auth.userId, phase: 7 });
    }

    const dashboard = await handleDashboardRoutes(request, env, auth, path);
    if (dashboard) return dashboard;

    if (request.method === "GET" && path === "/assessments") {
      const assessments = await listAssessmentsForUser(env.DB, auth.userId);
      return Response.json({ ok: true, assessments });
    }

    const one = path.match(/^\/assessments\/([^/]+)$/);
    if (request.method === "GET" && one) {
      const data = await retrievePreviousAssessment(
        env.DB,
        auth.userId,
        one[1],
      );
      return Response.json({ ok: true, data });
    }

    if (request.method === "DELETE" && one) {
      const assessmentId = one[1]!;
      const r2Deleted = await deleteAssessmentObjects(
        env.RESUME_BUCKET,
        auth.userId,
        assessmentId,
      );
      const removed = await deleteAssessmentRecords(
        env.DB,
        auth.userId,
        assessmentId,
      );
      if (!removed) {
        return Response.json(
          { ok: false, error: "Assessment not found" },
          { status: 404 },
        );
      }
      return Response.json({
        ok: true,
        deleted: true,
        r2_objects_deleted: r2Deleted,
      });
    }

    // Synchronous core pipeline (Agents 2/3/4/6 parallel → 5 → scores)
    const runCore = path.match(/^\/assessments\/([^/]+)\/run-core$/);
    if (request.method === "POST" && runCore) {
      const assessmentId = runCore[1]!;
      const resume = await getExtractedResume(
        env.DB,
        auth.userId,
        assessmentId,
      );
      if (!resume) {
        return Response.json(
          { ok: false, error: "Extracted resume not found" },
          { status: 404 },
        );
      }

      let bodyTargets: TargetRoleContext[] | undefined;
      try {
        if (request.headers.get("content-type")?.includes("application/json")) {
          const body = (await request.json()) as { targets?: TargetRoleContext[] };
          bodyTargets = body.targets;
        }
      } catch {
        bodyTargets = undefined;
      }

      const targets = await loadAssessmentTargets(
        env.DB,
        auth.userId,
        assessmentId,
        bodyTargets,
      );

      await setAssessmentStatus(env.DB, auth.userId, assessmentId, "running");
      const started = Date.now();

      const exec2 = await startAgentExecution(env.DB, {
        user_id: auth.userId,
        assessment_id: assessmentId,
        agent_id: "agent_2_ats_structure",
        stage: 2,
      });
      const exec3 = await startAgentExecution(env.DB, {
        user_id: auth.userId,
        assessment_id: assessmentId,
        agent_id: "agent_3_experience",
        stage: 2,
      });
      const exec4 = await startAgentExecution(env.DB, {
        user_id: auth.userId,
        assessment_id: assessmentId,
        agent_id: "agent_4_job_market",
        stage: 2,
      });
      const exec6 = await startAgentExecution(env.DB, {
        user_id: auth.userId,
        assessment_id: assessmentId,
        agent_id: "agent_6_consistency",
        stage: 2,
      });

      const pipeline = await runCoreAnalysisPipeline(resume, {
        targets,
        apiConfig: {
          adzunaAppId: env.ADZUNA_APP_ID,
          adzunaAppKey: env.ADZUNA_APP_KEY,
          country: targets[0]?.country,
        },
      });

      await Promise.all([
        completeAgentExecution(env.DB, {
          execution_id: exec2,
          user_id: auth.userId,
          status: "completed",
          output_json: pipeline.agent2,
        }),
        completeAgentExecution(env.DB, {
          execution_id: exec3,
          user_id: auth.userId,
          status: "completed",
          output_json: pipeline.agent3,
        }),
        completeAgentExecution(env.DB, {
          execution_id: exec4,
          user_id: auth.userId,
          status: "completed",
          output_json: pipeline.agent4,
        }),
        completeAgentExecution(env.DB, {
          execution_id: exec6,
          user_id: auth.userId,
          status: "completed",
          output_json: pipeline.agent6,
        }),
      ]);

      const exec5 = await startAgentExecution(env.DB, {
        user_id: auth.userId,
        assessment_id: assessmentId,
        agent_id: "agent_5_skills_gap",
        stage: 3,
      });
      await completeAgentExecution(env.DB, {
        execution_id: exec5,
        user_id: auth.userId,
        status: "completed",
        output_json: pipeline.agent5,
      });

      const exec7 = await startAgentExecution(env.DB, {
        user_id: auth.userId,
        assessment_id: assessmentId,
        agent_id: "agent_7_rewriter",
        stage: 3,
      });
      await completeAgentExecution(env.DB, {
        execution_id: exec7,
        user_id: auth.userId,
        status: "completed",
        output_json: pipeline.agent7,
      });

      if (pipeline.conflicts.length > 0) {
        const exec0 = await startAgentExecution(env.DB, {
          user_id: auth.userId,
          assessment_id: assessmentId,
          agent_id: "agent_0_orchestrator",
          stage: 3,
        });
        await completeAgentExecution(env.DB, {
          execution_id: exec0,
          user_id: auth.userId,
          status: "conflict_detected",
          output_json: { conflicts: pipeline.conflicts },
        });
      }

      await saveAssessmentScores(env.DB, {
        user_id: auth.userId,
        assessment_id: assessmentId,
        scores_json: pipeline.scores,
      });

      const exec8 = await startAgentExecution(env.DB, {
        user_id: auth.userId,
        assessment_id: assessmentId,
        agent_id: "agent_8_report",
        stage: 4,
      });
      await completeAgentExecution(env.DB, {
        execution_id: exec8,
        user_id: auth.userId,
        status: "completed",
        output_json: pipeline.agent8,
      });

      await setAssessmentStatus(env.DB, auth.userId, assessmentId, "completed");

      return Response.json({
        ok: true,
        mode: "sync_parallel",
        duration_ms: Date.now() - started,
        conflicts: pipeline.conflicts,
        scores: pipeline.scores,
        agents: {
          agent2: pipeline.agent2,
          agent3: pipeline.agent3,
          agent4: pipeline.agent4,
          agent5: pipeline.agent5,
          agent6: pipeline.agent6,
          agent7: pipeline.agent7,
          agent8: pipeline.agent8,
        },
      });
    }

    const artifactsPath = path.match(/^\/assessments\/([^/]+)\/artifacts$/);
    if (request.method === "GET" && artifactsPath) {
      const assessmentId = artifactsPath[1]!;
      const artifacts = await listReportArtifacts(
        env.DB,
        auth.userId,
        assessmentId,
      );
      return Response.json({ ok: true, artifacts });
    }

    const generateReport = path.match(
      /^\/assessments\/([^/]+)\/reports\/(excel|pdf)$/,
    );
    if (request.method === "POST" && generateReport) {
      const assessmentId = generateReport[1]!;
      const kind = generateReport[2] as "excel" | "pdf";
      const stored = await generateAndStoreReport(env, {
        user_id: auth.userId,
        assessment_id: assessmentId,
        kind,
      });
      return Response.json({ ok: true, ...stored });
    }

    const downloadReport = path.match(
      /^\/assessments\/([^/]+)\/artifacts\/([^/]+)\/download$/,
    );
    if (request.method === "GET" && downloadReport) {
      const assessmentId = downloadReport[1]!;
      const artifactId = downloadReport[2]!;
      const artifacts = await listReportArtifacts(
        env.DB,
        auth.userId,
        assessmentId,
      );
      const artifact = artifacts.find((a) => a.artifact_id === artifactId);
      if (!artifact) {
        return Response.json(
          { ok: false, error: "Artifact not found" },
          { status: 404 },
        );
      }
      assertUserScopedKey(auth.userId, artifact.r2_key);
      const object = await getUserObject(
        env.RESUME_BUCKET,
        auth.userId,
        artifact.r2_key,
      );
      if (!object) {
        return Response.json(
          { ok: false, error: "R2 object missing" },
          { status: 404 },
        );
      }
      const filename = artifact.r2_key.split("/").pop() ?? "report.bin";
      return new Response(object.body, {
        headers: {
          "Content-Type": artifact.mime_type,
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "private, max-age=60",
        },
      });
    }

    // Durable Cloudflare Workflow (Agent 0)
    const runWorkflow = path.match(/^\/assessments\/([^/]+)\/workflow$/);
    if (request.method === "POST" && runWorkflow) {
      const assessmentId = runWorkflow[1]!;
      const resume = await getExtractedResume(
        env.DB,
        auth.userId,
        assessmentId,
      );
      if (!resume) {
        return Response.json(
          { ok: false, error: "Extracted resume not found" },
          { status: 404 },
        );
      }
      const instance = await env.ASSESSMENT_WORKFLOW.create({
        params: { user_id: auth.userId, assessment_id: assessmentId },
      });
      return Response.json({
        ok: true,
        mode: "workflow",
        instance_id: instance.id,
      });
    }

    const workflowStatus = path.match(
      /^\/assessments\/([^/]+)\/workflow\/([^/]+)$/,
    );
    if (request.method === "GET" && workflowStatus) {
      const instanceId = workflowStatus[2]!;
      const instance = await env.ASSESSMENT_WORKFLOW.get(instanceId);
      const status = await instance.status();
      return Response.json({ ok: true, instance_id: instanceId, status });
    }

    return Response.json({ ok: false, error: "not_found" }, { status: 404 });
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json(
        { ok: false, error: err.message },
        { status: err.status },
      );
    }
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
