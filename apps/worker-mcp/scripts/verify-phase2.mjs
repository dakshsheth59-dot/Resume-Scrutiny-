#!/usr/bin/env node
/**
 * Phase 2 exit gate: upload PDF & DOCX → R2 → extract → retrieve → hard delete
 * against a running `wrangler dev` instance.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE = process.env.MCP_BASE_URL ?? "http://127.0.0.1:8787";
const MCP_URL = `${BASE}/mcp`;
const API_KEY = process.env.MCP_API_KEY ?? "local-dev-mcp-key-phase2";
const USER_A = "phase2-user-a";
const USER_B = "phase2-user-b";

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exitCode = 1;
  throw new Error(msg);
}

function ok(msg) {
  console.log(`OK: ${msg}`);
}

async function mcpCall(userId, name, args, id = 1, { allowError = false } = {}) {
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "X-User-Id": userId,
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
    // SSE-ish response: grab last data JSON line
    const dataLines = text
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim())
      .filter(Boolean);
    const last = dataLines.at(-1);
    if (!last) fail(`Non-JSON MCP response for ${name}: ${text.slice(0, 400)}`);
    payload = JSON.parse(last);
  }
  if (!res.ok) {
    fail(`HTTP ${res.status} for ${name}: ${text.slice(0, 400)}`);
  }
  if (payload.error) {
    fail(`RPC error for ${name}: ${JSON.stringify(payload.error)}`);
  }
  const content = payload.result?.content?.[0]?.text;
  const structured = payload.result?.structuredContent;
  const parsed = structured ?? (content ? JSON.parse(content) : null);
  if (!parsed?.ok) {
    if (allowError) return { ok: false, error: parsed?.error ?? parsed };
    fail(`Tool ${name} returned error: ${JSON.stringify(parsed)}`);
  }
  return parsed.data;
}

async function mcpInitialize() {
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "X-User-Id": USER_A,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 0,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "phase2-verify", version: "0.1.0" },
      },
    }),
  });
  const text = await res.text();
  if (!res.ok) fail(`initialize failed: ${res.status} ${text.slice(0, 300)}`);
  ok(`MCP initialize HTTP ${res.status}`);
}

async function runFixture(userId, filename, mime) {
  const bytes = fs.readFileSync(path.join(ROOT, "fixtures", filename));
  const content_base64 = bytes.toString("base64");
  const uploaded = await mcpCall(userId, "upload_resume", {
    filename,
    mime_type: mime,
    content_base64,
    target_job_title: "Senior Software Engineer",
    target_company: "Northwind Labs",
  });
  if (!uploaded.assessment_id || !uploaded.r2_key?.startsWith(`users/${userId}/`)) {
    fail(`upload_resume bad payload: ${JSON.stringify(uploaded)}`);
  }
  ok(`upload_resume ${filename} → ${uploaded.assessment_id}`);

  const extracted = await mcpCall(userId, "extract_resume_information", {
    assessment_id: uploaded.assessment_id,
  });
  if (!extracted.agent?.resume?.extracted_facts?.length) {
    fail(`extract produced no facts: ${JSON.stringify(extracted).slice(0, 500)}`);
  }
  ok(
    `extract_resume_information facts=${extracted.fact_count} name=${extracted.agent.resume.contact?.full_name}`,
  );

  await mcpCall(userId, "save_candidate_assessment", {
    assessment_id: uploaded.assessment_id,
    bundle: {
      phase: 2,
      fact_count: extracted.fact_count,
      source: filename,
    },
  });
  ok("save_candidate_assessment");

  const retrieved = await mcpCall(userId, "retrieve_previous_assessment", {
    assessment_id: uploaded.assessment_id,
  });
  if (!retrieved.assessment || !retrieved.extracted_resume) {
    fail(`retrieve missing data: ${JSON.stringify(retrieved).slice(0, 400)}`);
  }
  ok("retrieve_previous_assessment");

  return uploaded.assessment_id;
}

async function assertIsolation(assessmentId) {
  const result = await mcpCall(
    USER_B,
    "retrieve_previous_assessment",
    { assessment_id: assessmentId },
    99,
    { allowError: true },
  );
  if (result?.ok === false && /not found/i.test(String(result.error))) {
    ok("cross-tenant retrieve blocked for User B");
    return;
  }
  fail(
    `User B retrieved User A assessment — isolation broken: ${JSON.stringify(result)}`,
  );
}

async function main() {
  console.log(`Phase 2 verification against ${MCP_URL}`);

  const health = await fetch(`${BASE}/health`);
  const healthJson = await health.json();
  if (!health.ok || healthJson.phase !== 2) {
    fail(`health check failed: ${JSON.stringify(healthJson)}`);
  }
  ok("GET /health");

  // Unauthorized MCP rejected
  const unauth = await fetch(MCP_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-User-Id": USER_A },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
  if (unauth.status === 401 || unauth.status === 400) {
    ok(`unauthorized MCP rejected (${unauth.status})`);
  } else {
    fail(`expected 401 for missing bearer, got ${unauth.status}`);
  }

  await mcpInitialize();

  const pdfAssessment = await runFixture(
    USER_A,
    "sample-resume.pdf",
    "application/pdf",
  );
  const docxAssessment = await runFixture(
    USER_A,
    "sample-resume.docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );

  await assertIsolation(pdfAssessment);

  // API local access
  const api = await fetch(`${BASE}/api/assessments`, {
    headers: { "X-User-Id": USER_A },
  });
  const apiJson = await api.json();
  if (!api.ok || !apiJson.ok) fail(`API list failed: ${JSON.stringify(apiJson)}`);
  ok(`GET /api/assessments count=${apiJson.assessments.length}`);

  for (const id of [pdfAssessment, docxAssessment]) {
    const deleted = await mcpCall(USER_A, "delete_candidate_assessment", {
      assessment_id: id,
      confirm: true,
    });
    if (!deleted.deleted) fail(`delete failed for ${id}`);
    ok(`delete_candidate_assessment ${id} r2=${deleted.r2_objects_deleted}`);
  }

  const after = await mcpCall(USER_A, "retrieve_previous_assessment", {});
  const remaining = (after.assessments ?? []).filter((a) =>
    [pdfAssessment, docxAssessment].includes(a.assessment_id),
  );
  if (remaining.length) fail("deleted assessments still listed");
  ok("hard delete verified — assessments gone from list");

  console.log("\nPHASE 2 EXIT GATE: PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
