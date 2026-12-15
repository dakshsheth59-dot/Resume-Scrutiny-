/**
 * Cloudflare Worker bindings. Secrets live in .dev.vars / wrangler secret put.
 */
export interface Env {
  DB: D1Database;
  RESUME_BUCKET: R2Bucket;
  ASSESSMENT_WORKFLOW: Workflow;
  ENVIRONMENT?: string;
  MCP_API_KEY?: string;
  LLM_PROVIDER?: string;
  LLM_API_KEY?: string;
  LLM_ZERO_DATA_RETENTION?: string;
  LLM_NO_TRAINING?: string;
  REPORT_SERVICE_TOKEN?: string;
  REPORT_SERVICE_URL?: string;
  CF_ACCESS_AUD?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  ADZUNA_APP_ID?: string;
  ADZUNA_APP_KEY?: string;
  SERPAPI_API_KEY?: string;
}
