import {
  AuthError,
  requireAccessOrLocal,
} from "../auth/middleware.js";
import {
  deleteAssessmentRecords,
  listAssessmentsForUser,
  retrievePreviousAssessment,
} from "../db/assessments.js";
import type { Env } from "../env.js";
import { deleteAssessmentObjects } from "../storage/r2.js";

/**
 * Minimal /api/* surface for Phase 2 (Access JWT protected).
 * Full dashboard API expands in Phase 7.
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
      return Response.json({ ok: true, user_id: auth.userId });
    }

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
