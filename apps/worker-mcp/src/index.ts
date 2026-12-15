/**
 * Cloudflare Worker — MCP (/mcp) + REST API (/api/*) + Workflows.
 * Phase 4: Agents 4/5 job-market + skills-gap wired into workflow Stages 2–3.
 */
import { createMcpHandler } from "agents/mcp/server";
import { AuthError, requireMcpBearer } from "./auth/middleware.js";
import { handleApiRequest } from "./api/routes.js";
import type { Env } from "./env.js";
import { newId } from "./lib/ids.js";
import { mcpState } from "./mcp/context.js";
import { createResumeScrutinyMcpServer } from "./mcp/server.js";

export type { Env };
export { ResumeAssessmentWorkflow } from "./workflow/assessment-workflow.js";

const mcpHandler = createMcpHandler(createResumeScrutinyMcpServer, {
  route: "/mcp",
});

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        service: "resume-scrutiny-mcp",
        phase: 4,
      });
    }

    if (url.pathname.startsWith("/api/")) {
      return handleApiRequest(request, env);
    }

    if (url.pathname === "/mcp") {
      try {
        const auth = requireMcpBearer(request, env);
        const requestId = request.headers.get("X-Request-Id") ?? newId("req");
        return await mcpState.run(
          { auth, env, request_id: requestId },
          () => mcpHandler(request, env, ctx),
        );
      } catch (err) {
        if (err instanceof AuthError) {
          return Response.json(
            { ok: false, error: err.message },
            { status: err.status },
          );
        }
        throw err;
      }
    }

    return Response.json(
      {
        error: "not_found",
        message: "Try GET /health, /api/*, or POST /mcp",
      },
      { status: 404 },
    );
  },
};
