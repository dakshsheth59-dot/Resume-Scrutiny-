# Resume Scrutiny — Career Intelligence Platform

Enterprise multi-agent resume scrutiny, talent assessment, and career intelligence platform on **Cloudflare Workers / Workflows / D1 / R2**, with a React dashboard and a Python report microservice.

## Monorepo

| Path | Role |
|------|------|
| `packages/shared-schemas` | Zod schemas, enums, guardrails, deterministic scoring engine |
| `apps/worker-mcp` | Cloudflare Worker — MCP (`/mcp`), REST/SSE API, Workflows |
| `apps/report-service` | Python 3.11 FastAPI — 12-sheet Excel + 17-section PDF |
| `apps/web` | React + Vite dashboard (Cloudflare Pages / Assets) |

## Prerequisites

- Node.js ≥ 20
- pnpm 10.x
- Wrangler 4.x
- Python 3.11+ (report service; Phase 6)
- Docker (optional; report-service container)

## Quick start

```bash
pnpm install
pnpm typecheck
pnpm test
cp .dev.vars.example apps/worker-mcp/.dev.vars   # set MCP_API_KEY locally
pnpm --filter @resume-scrutiny/worker-mcp db:migrate:local
pnpm --filter @resume-scrutiny/worker-mcp dev      # http://127.0.0.1:8787
pnpm --filter @resume-scrutiny/worker-mcp verify:phase2
pnpm --filter @resume-scrutiny/worker-mcp verify:phase3
pnpm --filter @resume-scrutiny/worker-mcp verify:phase4
pnpm --filter @resume-scrutiny/worker-mcp verify:phase5
pnpm --filter @resume-scrutiny/worker-mcp verify:phase6
pnpm --filter @resume-scrutiny/worker-mcp verify:phase7
```

Web dashboard: `pnpm --filter @resume-scrutiny/web dev` (set `VITE_API_BASE_URL`).  
Production deploy: `docs/DEPLOYMENT.md`.

Local Cursor MCP config: `.cursor/mcp.json` (Bearer + `X-User-Id`).

## Phased delivery

Phases 1–6 complete (through Excel/PDF reports). Phase 7: React dashboard + Cloudflare deploy guide. Phase 8: security & multi-scenario suite.

## Security notes

- Secrets live in `.dev.vars` (gitignored) and Wrangler secrets — never commit API keys.
- D1 queries are scoped by `user_id`; R2 keys under `users/{user_id}/assessments/{assessment_id}/...`.
- Protected-attribute inference and fraud accusations are banned in schemas and validators.
