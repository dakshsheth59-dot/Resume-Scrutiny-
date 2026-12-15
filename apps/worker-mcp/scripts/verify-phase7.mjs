#!/usr/bin/env node
/**
 * Phase 7 exit gate: dashboard REST smoke (upload → extract → run-core →
 * rewrites → reports → detail → delete) against local Worker.
 * Production Cloudflare smoke is documented in docs/DEPLOYMENT.md; this script
 * validates the same API contract locally when remote credentials are absent.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE = process.env.MCP_BASE_URL ?? "http://127.0.0.1:8787";
const USER = "phase7-user-a";

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}
function ok(msg) {
  console.log(`OK: ${msg}`);
}

async function api(method, p, body) {
  const res = await fetch(`${BASE}/api${p}`, {
    method,
    headers: {
      "X-User-Id": USER,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    fail(`${method} ${p} non-JSON: ${text.slice(0, 200)}`);
  }
  if (!res.ok || json.ok === false) {
    fail(`${method} ${p} failed: ${text.slice(0, 400)}`);
  }
  return json;
}

async function main() {
  console.log(`Phase 7 verification against ${BASE}`);
  const health = await (await fetch(`${BASE}/health`)).json();
  if (health.phase < 7) fail(`expected worker phase >= 7, got ${JSON.stringify(health)}`);
  ok(`GET /health phase=${health.phase}`);

  const apiHealth = await api("GET", "/health");
  ok(`GET /api/health user=${apiHealth.user_id}`);

  const bytes = fs.readFileSync(path.join(ROOT, "fixtures", "sample-resume.pdf"));
  const uploaded = await api("POST", "/assessments/upload", {
    filename: "sample-resume.pdf",
    mime_type: "application/pdf",
    content_base64: bytes.toString("base64"),
    target_job_title: "Senior Software Engineer",
    target_industry: "technology",
    country: "US",
    city: "Remote",
    seniority: "senior",
  });
  const id = uploaded.assessment_id;
  ok(`upload ${id}`);

  await api("POST", `/assessments/${id}/extract`, {});
  ok("extract");

  const run = await api("POST", `/assessments/${id}/run-core`, {});
  if (!run.scores) fail("run-core missing scores");
  ok("run-core");

  const rewrites = await api("POST", `/assessments/${id}/rewrites`, {
    all_variants: true,
  });
  if (!rewrites.proposal_ids?.length) fail("expected rewrite proposals");
  const proposalId = rewrites.proposal_ids[0];
  const firstDiff = rewrites.results?.[0]?.diffs?.[0];
  if (firstDiff?.diff_id) {
    await api("POST", `/assessments/${id}/rewrites`, {
      proposal_id: proposalId,
      diff_id: firstDiff.diff_id,
      approval_status: "approved",
    });
    ok("rewrite approve");
  } else {
    ok("rewrite variants generated (no pending diff to approve)");
  }

  await api("POST", `/assessments/${id}/exports/markdown`, {
    proposal_id: proposalId,
  });
  ok("markdown export");

  const excel = await api("POST", `/assessments/${id}/reports/excel`, {});
  const pdf = await api("POST", `/assessments/${id}/reports/pdf`, {});
  ok(`reports excel=${excel.artifact_id} pdf=${pdf.artifact_id}`);

  const detail = await api("GET", `/assessments/${id}/detail`);
  if (!detail.scores || !detail.agent_executions) fail("detail incomplete");
  ok("detail payload");

  const list = await api("GET", "/assessments");
  if (!list.assessments?.some((a) => a.assessment_id === id)) {
    fail("assessment missing from list");
  }
  ok("list assessments");

  await api("DELETE", `/assessments/${id}`);
  ok("delete");

  const prodUrl = process.env.PRODUCTION_WORKER_URL;
  if (prodUrl) {
    const ph = await (await fetch(`${prodUrl}/health`)).json();
    if (!ph.ok) fail(`production health failed: ${JSON.stringify(ph)}`);
    ok(`production health ${prodUrl} phase=${ph.phase}`);
  } else {
    ok("production URL unset — see docs/DEPLOYMENT.md for Cloudflare smoke");
  }

  console.log("\nPHASE 7 EXIT GATE: PASSED (local API contract)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
