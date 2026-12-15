#!/usr/bin/env node
/**
 * Phase 5 exit gate: hallucination guard + all 5 rewrite variants via MCP.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE = process.env.MCP_BASE_URL ?? "http://127.0.0.1:8787";
const MCP_URL = `${BASE}/mcp`;
const API_KEY = process.env.MCP_API_KEY ?? "local-dev-mcp-key-phase2";
const USER = "phase5-user-a";

const VARIANTS = [
  "general_professional",
  "ats_optimised",
  "job_specific",
  "leadership_focused",
  "industry_specific",
];

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}
function ok(msg) {
  console.log(`OK: ${msg}`);
}

async function mcpCall(name, args, id = 1) {
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "X-User-Id": USER,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const text = await res.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    const dataLines = text
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim())
      .filter(Boolean);
    payload = JSON.parse(dataLines.at(-1));
  }
  if (!res.ok || payload.error) fail(`${name} failed: ${text.slice(0, 500)}`);
  const content = payload.result?.content?.[0]?.text;
  const structured = payload.result?.structuredContent;
  const parsed = structured ?? JSON.parse(content);
  if (!parsed?.ok) fail(`${name} tool error: ${JSON.stringify(parsed)}`);
  return parsed.data;
}

async function main() {
  console.log(`Phase 5 verification against ${BASE}`);
  const health = await (await fetch(`${BASE}/health`)).json();
  if (health.phase < 5) fail(`expected phase >= 5, got ${JSON.stringify(health)}`);
  ok(`GET /health phase=${health.phase}`);

  const bytes = fs.readFileSync(path.join(ROOT, "fixtures", "sample-resume.pdf"));
  const uploaded = await mcpCall("upload_resume", {
    filename: "sample-resume.pdf",
    mime_type: "application/pdf",
    content_base64: bytes.toString("base64"),
    target_job_title: "Senior Software Engineer",
    target_industry: "technology",
  });
  await mcpCall("extract_resume_information", {
    assessment_id: uploaded.assessment_id,
  });
  ok(`upload+extract ${uploaded.assessment_id}`);

  const all = await mcpCall("rewrite_resume", {
    assessment_id: uploaded.assessment_id,
    all_variants: true,
  });
  if (!all.variants || all.variants.length !== 5) {
    fail(`expected 5 variants, got ${all.variants?.length}`);
  }
  const seen = new Set(all.variants.map((v) => v.variant));
  for (const v of VARIANTS) {
    if (!seen.has(v)) fail(`missing variant ${v}`);
  }
  for (const variant of all.variants) {
    if (!variant.diffs?.length) fail(`${variant.variant} produced no diffs`);
    for (const diff of variant.diffs) {
      if (!diff.source_fact_ids?.length) fail("diff missing source_fact_ids");
      if (diff.approval_status === "pending" && !diff.metric_verification_check?.passed) {
        fail("pending diff failed metric verification");
      }
    }
  }
  ok("all 5 rewrite variants compiled with fact provenance");

  // Approve one pending diff
  const first = all.variants[0];
  const pending = first.diffs.find((d) => d.approval_status === "pending");
  if (pending) {
    const updated = await mcpCall("rewrite_resume", {
      assessment_id: uploaded.assessment_id,
      proposal_id: first.proposal_id,
      diff_id: pending.diff_id,
      approval_status: "approved",
    });
    if (updated.updated_diff?.approval_status !== "approved") {
      fail("approve/reject state not persisted");
    }
    ok("diff approve/reject persisted in D1");
  } else {
    ok("no pending diffs to approve (skipped)");
  }

  // Pipeline includes Agent 8 dossier
  const coreRes = await fetch(
    `${BASE}/api/assessments/${uploaded.assessment_id}/run-core`,
    {
      method: "POST",
      headers: { "X-User-Id": USER, "Content-Type": "application/json" },
      body: JSON.stringify({
        targets: [
          {
            target_job_title: "Senior Software Engineer",
            target_industry: "technology",
          },
        ],
      }),
    },
  );
  const core = await coreRes.json();
  if (!coreRes.ok || !core.ok) fail(`run-core failed: ${JSON.stringify(core)}`);
  if (core.agents?.agent7?.diffs == null) fail("missing agent7 in run-core");
  if (core.agents?.agent8?.recruiter_perspective?.length !== 10) {
    fail("agent8 must answer all 10 recruiter questions");
  }
  for (const item of core.agents.agent8.recruiter_perspective) {
    if (!["objective_finding", "subjective_judgement"].includes(item.kind)) {
      fail(`bad insight kind ${item.kind}`);
    }
  }
  ok("Agent 8 recruiter perspective (10/10) labeled objective vs subjective");

  await mcpCall("delete_candidate_assessment", {
    assessment_id: uploaded.assessment_id,
    confirm: true,
  });
  ok("cleanup delete");
  console.log("\nPHASE 5 EXIT GATE: PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
