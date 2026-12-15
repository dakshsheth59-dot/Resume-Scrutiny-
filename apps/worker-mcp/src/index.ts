/**
 * Cloudflare Worker entrypoint (Phase 1 scaffold).
 * MCP server, REST/SSE API, Workflows, and auth land in Phases 2–3.
 */
import type { Env } from "./env.js";

export type { Env };

export default {
  async fetch(request: Request, _env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        service: "resume-scrutiny-mcp",
        phase: 1,
      });
    }

    return Response.json(
      {
        error: "not_implemented",
        message:
          "Phase 1 scaffold only. MCP (/mcp) and API (/api/*) arrive in Phase 2+.",
      },
      { status: 501 },
    );
  },
};
