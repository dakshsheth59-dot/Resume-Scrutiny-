# Cloudflare Production Deployment (Phase 7)

This guide walks through deploying Resume Scrutiny to Cloudflare: Worker + Workflows + D1 + R2 + report-service + web dashboard.

## Prerequisites

- Cloudflare account with Workers, D1, and R2 enabled
- `npx wrangler login` completed on your machine
- Node 20+, pnpm 10+, Python 3.11+ (report-service), Docker (optional)

## 1. Activate R2 (if needed)

1. Cloudflare Dashboard → **R2 Object Storage**
2. Enable R2 / accept pricing
3. Create bucket `resume-scrutiny` (or update `bucket_name` in `apps/worker-mcp/wrangler.jsonc`)

## 2. Create remote D1 + apply migrations

```bash
cd apps/worker-mcp
npx wrangler d1 create resume_scrutiny
# Copy the returned database_id into wrangler.jsonc d1_databases[0].database_id

npx wrangler d1 migrations apply DB --remote
```

## 3. Set secrets

```bash
cd apps/worker-mcp
echo -n 'your-mcp-key' | npx wrangler secret put MCP_API_KEY
echo -n 'your-llm-key' | npx wrangler secret put LLM_API_KEY
echo -n 'your-report-token' | npx wrangler secret put REPORT_SERVICE_TOKEN
# Optional:
# echo -n 'https://report.example.com' | npx wrangler secret put REPORT_SERVICE_URL
# echo -n '<access-aud>' | npx wrangler secret put CF_ACCESS_AUD
# echo -n '<team>.cloudflareaccess.com' | npx wrangler secret put CF_ACCESS_TEAM_DOMAIN
```

Also set Worker vars for `REPORT_SERVICE_URL` pointing at your container URL.

## 4. Deploy report-service

Build and run the FastAPI container (Cloudflare Containers or any HTTPS host):

```bash
cd apps/report-service
docker build -t resume-scrutiny-report .
docker run -e REPORT_SERVICE_TOKEN=your-report-token -p 8081:8081 resume-scrutiny-report
```

Ensure the Worker can reach `REPORT_SERVICE_URL` over HTTPS with the same token.

## 5. Deploy Worker + Workflow

```bash
cd apps/worker-mcp
npx wrangler deploy
```

Note the `*.workers.dev` URL (e.g. `https://resume-scrutiny-mcp.<account>.workers.dev`).

Smoke:

```bash
curl -sS https://<worker>/health
# expect {"ok":true,"service":"resume-scrutiny-mcp","phase":7}
```

## 6. Configure Cloudflare Access (web + /api)

1. Zero Trust → Access → Applications → Add application (Self-hosted)
2. Protect the web origin and `/api/*` on the Worker
3. Set `CF_ACCESS_AUD` and `CF_ACCESS_TEAM_DOMAIN` secrets to match
4. Local/dev continues to use `X-User-Id` when Access vars are unset

## 7. Deploy web dashboard

```bash
cd apps/web
# Point at production Worker API
VITE_API_BASE_URL=https://<worker> pnpm build
# Deploy dist/ via Cloudflare Pages, or serve as Worker static assets
npx wrangler pages deploy dist --project-name resume-scrutiny-web
```

## 8. Cursor MCP (production)

Update `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "resume-scrutiny": {
      "url": "https://<worker>.workers.dev/mcp",
      "headers": {
        "Authorization": "Bearer <MCP_API_KEY>",
        "X-User-Id": "<your-stable-user-id>"
      }
    }
  }
}
```

Then open **Cursor Settings → Tools & MCP**, refresh, and confirm tools such as `upload_resume`, `generate_excel_assessment`, and `generate_pdf_report` appear.

## 9. Production smoke checklist

1. Upload PDF via web UI or MCP
2. Extract + run-core (or workflow)
3. Approve a rewrite diff
4. Download Excel (12 sheets) + PDF (17 sections)
5. Delete assessment and confirm R2/D1 cascade

## Local fallback

When remote deploy credentials are unavailable:

```bash
# Terminal A
cd apps/report-service && REPORT_SERVICE_TOKEN=local-dev-report-token .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8081
# Terminal B
cd apps/worker-mcp && pnpm exec wrangler dev --ip 127.0.0.1 --port 8787
# Terminal C
cd apps/web && VITE_API_BASE_URL=http://127.0.0.1:8787 pnpm dev
```
