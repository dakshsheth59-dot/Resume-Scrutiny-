#!/usr/bin/env node
/**
 * Phase 3 exit gate against wrangler dev:
 * upload → extract → parallel core analysis → conflicts → scores → guardrails
 * Also starts a durable Workflow instance and polls for completion when available.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE = process.env.MCP_BASE_URL ?? "http://127.0.0.1:8787";
const MCP_URL = `${BASE}/mcp`;
const API_KEY = process.env.MCP_API_KEY ?? "local-dev-mcp-key-phase2";
const USER = "phase3-user-a";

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
  if (!res.ok || payload.error) {
    fail(`${name} failed: ${text.slice(0, 500)}`);
  }
  const content = payload.result?.content?.[0]?.text;
  const structured = payload.result?.structuredContent;
  const parsed = structured ?? JSON.parse(content);
  if (!parsed?.ok) fail(`${name} tool error: ${JSON.stringify(parsed)}`);
  return parsed.data;
}

function assertNoForbidden(obj) {
  const text = JSON.stringify(obj);
  if (/\b(fraud|fraudulent|dishonest|liar|deceptive)\b/i.test(text)) {
    fail("Forbidden fraud language in outputs");
  }
  if (
    /\b(ethnicity|gender|religion|nationality|personality|mbti)\b/i.test(text)
  ) {
    fail("Forbidden protected-attribute language in outputs");
  }
}

async function main() {
  console.log(`Phase 3 verification against ${BASE}`);

  const health = await (await fetch(`${BASE}/health`)).json();
  if (typeof health.phase !== "number" || health.phase < 3) {
    fail(`expected phase >= 3, got ${JSON.stringify(health)}`);
  }
  ok(`GET /health phase=${health.phase}`);

  const bytes = fs.readFileSync(path.join(ROOT, "fixtures", "sample-resume.pdf"));
  const uploaded = await mcpCall("upload_resume", {
    filename: "sample-resume.pdf",
    mime_type: "application/pdf",
    content_base64: bytes.toString("base64"),
    target_job_title: "Senior Software Engineer",
  });
  ok(`upload_resume ${uploaded.assessment_id}`);

  await mcpCall("extract_resume_information", {
    assessment_id: uploaded.assessment_id,
  });
  ok("extract_resume_information");

  // MCP analysis tools (Agents 2/3/6 surfaces)
  const structure = await mcpCall("analyse_resume_structure", {
    assessment_id: uploaded.assessment_id,
  });
  const ats = await mcpCall("run_ats_audit", {
    assessment_id: uploaded.assessment_id,
  });
  const experience = await mcpCall("analyse_professional_experience", {
    assessment_id: uploaded.assessment_id,
  });
  const achievements = await mcpCall("analyse_achievements", {
    assessment_id: uploaded.assessment_id,
  });
  const consistency = await mcpCall("audit_resume_consistency", {
    assessment_id: uploaded.assessment_id,
  });
  ok("MCP analysis tools returned");
  assertNoForbidden({ structure, ats, experience, achievements, consistency });

  // Parallel sync pipeline via API
  const coreRes = await fetch(
    `${BASE}/api/assessments/${uploaded.assessment_id}/run-core`,
    {
      method: "POST",
      headers: { "X-User-Id": USER },
    },
  );
  const core = await coreRes.json();
  if (!coreRes.ok || !core.ok) fail(`run-core failed: ${JSON.stringify(core)}`);
  ok(
    `run-core parallel mode conflicts=${core.conflicts.length} overall=${core.scores.overall}`,
  );
  assertNoForbidden(core);
  if (!core.scores.insufficient_categories?.includes("target_role_alignment")) {
    fail("expected target_role_alignment to be insufficient pre-Agent 4");
  }
  if (!core.scores.disclaimer) fail("missing scoring disclaimer");

  for (const f of core.agents.agent6.findings) {
    const allowed = [
      "Verified against supplied documentation",
      "Internally consistent",
      "Requires clarification",
      "Unsupported claim",
      "Potential discrepancy",
    ];
    if (!allowed.includes(f.classification)) {
      fail(`bad credibility label: ${f.classification}`);
    }
  }
  ok("credibility labels restricted to approved enums");

  // Durable workflow
  const wfRes = await fetch(
    `${BASE}/api/assessments/${uploaded.assessment_id}/workflow`,
    {
      method: "POST",
      headers: { "X-User-Id": USER },
    },
  );
  const wf = await wfRes.json();
  if (!wfRes.ok || !wf.ok) fail(`workflow create failed: ${JSON.stringify(wf)}`);
  ok(`workflow started instance=${wf.instance_id}`);

  let terminal = null;
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const stRes = await fetch(
      `${BASE}/api/assessments/${uploaded.assessment_id}/workflow/${wf.instance_id}`,
      { headers: { "X-User-Id": USER } },
    );
    const st = await stRes.json();
    const status = st.status?.status ?? st.status;
    if (status === "complete" || status === "errored" || status === "terminated") {
      terminal = st;
      break;
    }
  }
  if (!terminal) fail("workflow did not reach a terminal state in time");
  const finalStatus = terminal.status?.status ?? terminal.status;
  if (finalStatus === "errored") {
    fail(`workflow errored: ${JSON.stringify(terminal).slice(0, 600)}`);
  }
  ok(`workflow terminal status=${finalStatus}`);
  assertNoForbidden(terminal.status?.output ?? {});

  await mcpCall("delete_candidate_assessment", {
    assessment_id: uploaded.assessment_id,
    confirm: true,
  });
  ok("cleanup delete");

  console.log("\nPHASE 3 EXIT GATE: PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
