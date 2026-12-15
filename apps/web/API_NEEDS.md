# Phase 7 API needs (web dashboard)

Dashboard REST under `/api/*` with local auth via `X-User-Id`.

## Wired endpoints

| Method | Path | Used for |
|--------|------|----------|
| GET | `/api/health` | Connectivity badge |
| GET | `/api/assessments` | Assessment library |
| GET | `/api/assessments/:id` | Fallback detail |
| GET | `/api/assessments/:id/detail` | Full dashboard payload |
| DELETE | `/api/assessments/:id` | Permanent delete |
| POST | `/api/assessments/upload` | PDF/DOCX upload + targets + optional JD |
| POST | `/api/assessments/:id/extract` | Agent 1 extraction |
| POST | `/api/assessments/:id/run-core` | Agents 2–8 + scores |
| POST | `/api/assessments/:id/workflow` | Durable workflow |
| GET | `/api/assessments/:id/workflow/:instanceId` | Workflow status |
| POST | `/api/assessments/:id/rewrites` | Generate / approve-reject diffs |
| POST | `/api/assessments/:id/exports/markdown\|docx\|pdf` | Variant text exports |
| GET | `/api/assessments/:id/artifacts` | List Excel/PDF artifacts |
| POST | `/api/assessments/:id/reports/excel\|pdf` | Generate reports |
| GET | `/api/assessments/:id/artifacts/:artifactId/download` | Download |

Handlers live in `apps/worker-mcp/src/api/dashboard.ts` and are mounted from `routes.ts`.
