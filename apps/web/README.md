# Resume Scrutiny — Web Dashboard (Phase 7)

React 19 + Vite + TypeScript + Tailwind CSS v4 dashboard for multi-agent resume scrutiny.

## Prerequisites

- Node.js ≥ 20
- pnpm 10.x
- Worker API running locally (default `http://127.0.0.1:8787`)

## Environment

Optional Vite env vars (defaults shown):

```bash
# apps/web/.env.local
VITE_API_BASE_URL=http://127.0.0.1:8787
VITE_USER_ID=local-dev-user
```

Local API auth uses the `X-User-Id` header (Bearer not required for `/api` in local mode).

## Run locally

From the monorepo root:

```bash
pnpm install

# Terminal 1 — worker (API)
pnpm --filter @resume-scrutiny/worker-mcp db:migrate:local
pnpm --filter @resume-scrutiny/worker-mcp dev

# Terminal 2 — dashboard
pnpm --filter @resume-scrutiny/web dev
```

Open `http://127.0.0.1:5173`.

## Scripts

```bash
pnpm --filter @resume-scrutiny/web typecheck
pnpm --filter @resume-scrutiny/web build
pnpm --filter @resume-scrutiny/web preview
```

## Product flows

1. **New scrutiny** — upload PDF/DOCX (≤10 MB), optional JD, target role fields → upload → extract → `run-core`
2. **Progress** — Agents 0–8 status cards + conflict flags
3. **Scores** — weighted diagnostic breakdown with disclaimer
4. **Findings** — tabbed agent outputs
5. **Clarifications** — answer Agent 3 questions → rewrite regeneration
6. **Rewrites** — side-by-side diffs with approve/reject
7. **Exports** — Excel/PDF reports + Markdown/DOCX/PDF resume stubs
8. **Library** — browse previous assessments; permanent delete with confirmation

## API coverage

See [`API_NEEDS.md`](./API_NEEDS.md) for endpoints the UI expects. Several Phase 7 routes are drafted in `apps/worker-mcp/src/api/dashboard.ts` and still need wiring into `routes.ts`.

## Brand

Navy / teal surfaces with Fraunces (display) + Source Sans 3 (body) — extended from the Phase 1 scaffold, not replaced.
