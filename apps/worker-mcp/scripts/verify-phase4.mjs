#!/usr/bin/env node
/**
 * Phase 4 exit gate: one resume vs two target roles → separate assessments
 * + 5-tier skill matrices via MCP + run-core API.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE = process.env.MCP_BASE_URL ?? "http://127.0.0.1:8787";
const MCP_URL = `${BASE}/mcp`;
const API_KEY = process.env.MCP_API_KEY ?? "local-dev-mcp-key-phase2";
const USER = "phase4-user-a";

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
  console.log(`Phase 4 verification against ${BASE}`);
  const health = await (await fetch(`${BASE}/health`)).json();
  if (typeof health.phase !== "number" || health.phase < 4) {
    fail(`expected phase >= 4, got ${JSON.stringify(health)}`);
  }
  ok(`GET /health phase=${health.phase}`);

  const bytes = fs.readFileSync(path.join(ROOT, "fixtures", "sample-resume.pdf"));
  const uploaded = await mcpCall("upload_resume", {
    filename: "sample-resume.pdf",
    mime_type: "application/pdf",
    content_base64: bytes.toString("base64"),
    target_job_title: "Senior Software Engineer",
  });
  ok(`upload ${uploaded.assessment_id}`);
  await mcpCall("extract_resume_information", {
    assessment_id: uploaded.assessment_id,
  });
  ok("extract");

  const market = await mcpCall("research_job_market", {
    assessment_id: uploaded.assessment_id,
    target_job_title: "Senior Software Engineer",
    target_industry: "technology",
  });
  if (!market.data_sources_used?.includes("bundled_onet_esco_taxonomy")) {
    fail("missing taxonomy fallback source");
  }
  ok(`research_job_market sources=${market.data_sources_used.join(",")}`);

  const dual = await mcpCall("evaluate_role_suitability", {
    assessment_id: uploaded.assessment_id,
    targets: [
      {
        target_job_title: "Senior Software Engineer",
        target_industry: "technology",
        job_description_text:
          "Requirements: TypeScript, Python, CI/CD, Cloudflare Workers, system design",
      },
      {
        target_job_title: "Data Analyst",
        target_industry: "analytics",
        job_description_text:
          "Requirements: SQL, Tableau, statistics, dashboards, stakeholder communication",
      },
    ],
  });
  if (dual.assessments?.length !== 2) fail("expected 2 role assessments");
  ok(
    `evaluate_role_suitability eng=${dual.assessments[0].suitability_score_input} analyst=${dual.assessments[1].suitability_score_input}`,
  );

  const gapsEng = await mcpCall("identify_skills_gaps", {
    assessment_id: uploaded.assessment_id,
    target_job_title: "Senior Software Engineer",
    target_industry: "technology",
  });
  const gapsAnalyst = await mcpCall("identify_skills_gaps", {
    assessment_id: uploaded.assessment_id,
    target_job_title: "Data Analyst",
    target_industry: "analytics",
  });
  const tiers = [
    "Demonstrated",
    "Mentioned but not sufficiently evidenced",
    "Partially demonstrated",
    "Missing or not demonstrated",
    "Not applicable",
  ];
  for (const row of [...gapsEng.skill_matrix, ...gapsAnalyst.skill_matrix]) {
    if (!tiers.includes(row.tier)) fail(`bad skill tier ${row.tier}`);
  }
  ok(
    `identify_skills_gaps eng=${gapsEng.skill_matrix.length} analyst=${gapsAnalyst.skill_matrix.length}`,
  );

  const certs = await mcpCall("recommend_certifications", {
    assessment_id: uploaded.assessment_id,
    target_job_title: "Data Analyst",
  });
  if (!certs.certifications?.length) fail("expected certifications");
  ok(`recommend_certifications count=${certs.certifications.length}`);

  const roadmap = await mcpCall("generate_career_roadmap", {
    assessment_id: uploaded.assessment_id,
    target_job_title: "Senior Software Engineer",
  });
  for (const key of ["day_30", "day_60", "day_90", "month_6"]) {
    if (!roadmap.development_plan?.[key]?.length) fail(`missing roadmap ${key}`);
  }
  ok("generate_career_roadmap 30/60/90/6-month present");

  const compare = await mcpCall("compare_job_description", {
    assessment_id: uploaded.assessment_id,
    target_job_title: "Platform Engineer",
    job_description_text:
      "We need Kubernetes, Terraform, CI/CD, Linux, monitoring, Python. Nice to have: AWS.",
  });
  if (!compare.assessments?.[0]) fail("compare_job_description empty");
  ok("compare_job_description");

  const coreRes = await fetch(
    `${BASE}/api/assessments/${uploaded.assessment_id}/run-core`,
    {
      method: "POST",
      headers: {
        "X-User-Id": USER,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        targets: [
          { target_job_title: "Senior Software Engineer", target_industry: "technology" },
          { target_job_title: "Data Analyst", target_industry: "analytics" },
        ],
      }),
    },
  );
  const core = await coreRes.json();
  if (!coreRes.ok || !core.ok) fail(`run-core failed: ${JSON.stringify(core)}`);
  if (core.agents?.agent4?.assessments?.length !== 2) {
    fail("run-core missing dual agent4 assessments");
  }
  if (!core.agents?.agent5?.skill_matrix?.length) fail("run-core missing agent5 matrix");
  const targetCat = core.scores.categories.find(
    (c) => c.category === "target_role_alignment",
  );
  if (targetCat?.value === "INSUFFICIENT_EVIDENCE") {
    fail("target_role_alignment should be scored after Agent 4");
  }
  ok(
    `run-core dual roles scored target=${targetCat?.value} overall=${core.scores.overall}`,
  );

  await mcpCall("delete_candidate_assessment", {
    assessment_id: uploaded.assessment_id,
    confirm: true,
  });
  ok("cleanup delete");
  console.log("\nPHASE 4 EXIT GATE: PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
