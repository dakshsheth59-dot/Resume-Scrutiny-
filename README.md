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

## Quick start (Phase 1)

```bash
pnpm install
pnpm typecheck
pnpm test
```

Copy `.dev.vars.example` → `apps/worker-mcp/.dev.vars` before local Worker development (Phase 2+).

## Phased delivery

Work proceeds **one phase at a time**. Phase 1 establishes the workspace, canonical schemas, and scoring engine. Later phases add D1/R2/MCP, Workflows, agents, reports, UI, and production deployment.

## Security notes

- Secrets live in `.dev.vars` (gitignored) and Wrangler secrets — never commit API keys.
- D1 queries are scoped by `user_id`; R2 keys under `users/{user_id}/assessments/{assessment_id}/...`.
- Protected-attribute inference and fraud accusations are banned in schemas and validators.
