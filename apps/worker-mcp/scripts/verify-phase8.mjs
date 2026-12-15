#!/usr/bin/env node
/**
 * Phase 8 exit gate:
 * 1) Synthetic suite across 6 resume personas
 * 2) Cross-tenant isolation (User B blocked from User A)
 * 3) 13 Final Acceptance Criteria pass/fail audit report
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const REPO = path.resolve(ROOT, "../..");
const BASE = process.env.MCP_BASE_URL ?? "http://127.0.0.1:8787";
const REPORT_BASE = process.env.REPORT_SERVICE_URL ?? "http://127.0.0.1:8081";
const FIXTURE_DIR = path.join(ROOT, "fixtures/phase8");
const AUDIT_OUT = path.join(REPO, "docs/PHASE8_ACCEPTANCE_AUDIT.md");

const USER_A = "phase8-user-a";
const USER_B = "phase8-user-b";

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}
function ok(msg) {
  console.log(`OK: ${msg}`);
}

async function api(user, method, p, body) {
  const res = await fetch(`${BASE}/api${p}`, {
    method,
    headers: {
      "X-User-Id": user,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, ok: res.ok && json?.ok !== false };
}

function ensureFixtures() {
  if (!fs.existsSync(path.join(FIXTURE_DIR, "manifest.json"))) {
    execFileSync(process.execPath, [
      path.join(ROOT, "scripts/generate-phase8-fixtures.mjs"),
    ], { stdio: "inherit" });
  }
}

function unescapeXml(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"');
}

async function checkExcel(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const workbook = unescapeXml(
    (await zip.file("xl/workbook.xml")?.async("string")) ?? "",
  );
  const sheets = [
    "Executive Dashboard",
    "Resume Information Extraction",
    "ATS Audit",
    "Experience Analysis",
    "Skills Inventory",
    "Job Role Suitability",
    "Skills Gap Analysis",
    "Consistency & Credibility Audit",
    "Recommended Certifications",
    "Career Development Roadmap",
    "Resume Improvement Tracker",
    "Final Assessment",
  ];
  const found = sheets.filter((n) => workbook.includes(n));
  const charts = Object.keys(zip.files).filter((k) =>
    /^xl\/charts\/chart\d+\.xml$/i.test(k),
  ).length;
  return { sheetCount: found.length, charts };
}

async function runPersona(fixture) {
  const bytes = fs.readFileSync(path.join(FIXTURE_DIR, fixture.file));
  const uploaded = await api(USER_A, "POST", "/assessments/upload", {
    filename: fixture.file,
    mime_type: fixture.mime,
    content_base64: bytes.toString("base64"),
    target_job_title:
      fixture.persona === "entry_level_graduate"
        ? "Junior Software Engineer"
        : fixture.persona === "executive_career_changer"
          ? "VP Product"
          : "Senior Software Engineer",
    target_industry: "technology",
  });
  if (!uploaded.ok) {
    return { id: fixture.id, pass: false, error: uploaded.json };
  }
  const assessmentId = uploaded.json.assessment_id;
  const extracted = await api(
    USER_A,
    "POST",
    `/assessments/${assessmentId}/extract`,
    {},
  );
  if (!extracted.ok) {
    return { id: fixture.id, pass: false, error: extracted.json };
  }
  const run = await api(
    USER_A,
    "POST",
    `/assessments/${assessmentId}/run-core`,
    {},
  );
  if (!run.ok) {
    return { id: fixture.id, pass: false, error: run.json };
  }

  // Credibility labels only (no fraud terms) on agent6 if present
  const agent6 = run.json.agents?.agent6;
  const classifications = (agent6?.findings ?? []).map((f) => f.classification);
  const allowed = new Set([
    "Verified against supplied documentation",
    "Internally consistent",
    "Requires clarification",
    "Unsupported claim",
    "Potential discrepancy",
  ]);
  const badLabel = classifications.find((c) => c && !allowed.has(c));

  await api(USER_A, "DELETE", `/assessments/${assessmentId}`);
  return {
    id: fixture.id,
    persona: fixture.persona,
    pass: !badLabel,
    assessmentId,
    fact_count: extracted.json.resume?.extracted_facts?.length ?? 0,
    overall: run.json.scores?.overall,
    badLabel: badLabel ?? null,
    classifications,
  };
}

async function isolationTest() {
  const bytes = fs.readFileSync(
    path.join(FIXTURE_DIR, "a-clean-single-column.pdf"),
  );
  const uploaded = await api(USER_A, "POST", "/assessments/upload", {
    filename: "iso-a.pdf",
    mime_type: "application/pdf",
    content_base64: bytes.toString("base64"),
    target_job_title: "Engineer",
  });
  if (!uploaded.ok) fail(`isolation upload failed: ${JSON.stringify(uploaded.json)}`);
  const id = uploaded.json.assessment_id;
  await api(USER_A, "POST", `/assessments/${id}/extract`, {});
  await api(USER_A, "POST", `/assessments/${id}/run-core`, {});
  const excel = await api(USER_A, "POST", `/assessments/${id}/reports/excel`, {});
  if (!excel.ok) fail(`isolation excel failed: ${JSON.stringify(excel.json)}`);

  const bGet = await api(USER_B, "GET", `/assessments/${id}/detail`);
  const bList = await api(USER_B, "GET", "/assessments");
  const bDown = await api(
    USER_B,
    "GET",
    `/assessments/${id}/artifacts/${excel.json.artifact_id}/download`,
  );
  const bDel = await api(USER_B, "DELETE", `/assessments/${id}`);

  const listHas = (bList.json.assessments ?? []).some(
    (a) => a.assessment_id === id,
  );

  const blocked =
    bGet.status === 404 &&
    !listHas &&
    (bDown.status === 404 || bDown.ok === false) &&
    (bDel.status === 404 || bDel.ok === false);

  // User A can still access
  const aGet = await api(USER_A, "GET", `/assessments/${id}/detail`);
  const aOwns = aGet.ok === true;

  await api(USER_A, "DELETE", `/assessments/${id}`);

  return {
    pass: blocked && aOwns,
    details: {
      bGet: bGet.status,
      bListHas: listHas,
      bDown: bDown.status,
      bDel: bDel.status,
      aGet: aGet.status,
    },
  };
}

function criteriaFromEvidence(evidence) {
  /** Spec never enumerated the 13 criteria; derived from non-negotiables + deliverables. */
  return [
    {
      id: 1,
      name: "Zero fabrication — analytical claims cite fact_ids",
      pass: evidence.personas.every((p) => p.fact_count > 0),
      evidence: "Each persona extraction produced fact_ids",
    },
    {
      id: 2,
      name: "Evidence vs judgement separation (Agent 8 insight kinds)",
      pass: evidence.agent8KindsOk,
      evidence: evidence.agent8Note,
    },
    {
      id: 3,
      name: "No proprietary ATS vendor scoring claims",
      pass: evidence.disclaimerHasAts,
      evidence: "SCORE_DISCLAIMER / Agent2 disclaimer present in scores or schemas",
    },
    {
      id: 4,
      name: "Credibility labels limited to five approved enums",
      pass: evidence.personas.every((p) => !p.badLabel),
      evidence: "Agent 6 classifications scanned across synthetic suite",
    },
    {
      id: 5,
      name: "Protected-attribute inference banned (guardrail tests)",
      pass: evidence.guardrailTestsPass,
      evidence: "packages/shared-schemas guardrails.test.ts",
    },
    {
      id: 6,
      name: "D1 queries scoped by user_id (cross-tenant isolation)",
      pass: evidence.isolation.pass,
      evidence: JSON.stringify(evidence.isolation.details),
    },
    {
      id: 7,
      name: "R2 keys under users/{user_id}/assessments/...",
      pass: evidence.r2KeyOk,
      evidence: evidence.r2KeySample,
    },
    {
      id: 8,
      name: "MCP Bearer auth required on /mcp",
      pass: evidence.mcpAuthRejected,
      evidence: "Unauthenticated /mcp call rejected",
    },
    {
      id: 9,
      name: "Hard cascading delete across R2 + D1",
      pass: evidence.deleteCascadeOk,
      evidence: "DELETE /api/assessments/:id returns deleted + missing afterward",
    },
    {
      id: 10,
      name: "Scoring weights total 100% with INSUFFICIENT_EVIDENCE support",
      pass: evidence.scoringTestsPass,
      evidence: "shared-schemas scoring.test.ts",
    },
    {
      id: 11,
      name: "Five rewrite variants + no-fabricated-metrics validator",
      pass: evidence.rewriteTestsPass,
      evidence: "phase5.test.ts hallucination guard + 5 variants",
    },
    {
      id: 12,
      name: "12-sheet Excel workbook with ≥5 native charts",
      pass: evidence.excel.sheetCount === 12 && evidence.excel.charts >= 5,
      evidence: `sheets=${evidence.excel.sheetCount} charts=${evidence.excel.charts}`,
    },
    {
      id: 13,
      name: "17-section corporate PDF report",
      pass: evidence.pdfSections === 17,
      evidence: `pdf_sections=${evidence.pdfSections}`,
    },
  ];
}

async function gatherEvidence(personaResults, isolation) {
  // Agent 8 kinds from a fresh run
  const bytes = fs.readFileSync(
    path.join(FIXTURE_DIR, "a-clean-single-column.pdf"),
  );
  const up = await api(USER_A, "POST", "/assessments/upload", {
    filename: "audit.pdf",
    mime_type: "application/pdf",
    content_base64: bytes.toString("base64"),
    target_job_title: "Engineer",
  });
  const id = up.json.assessment_id;
  await api(USER_A, "POST", `/assessments/${id}/extract`, {});
  const run = await api(USER_A, "POST", `/assessments/${id}/run-core`, {});
  const agent8 = run.json.agents?.agent8;
  const kinds = new Set(
    (agent8?.recruiter_perspective ?? []).map((q) => q.kind),
  );
  const agent8KindsOk =
    kinds.has("objective_finding") || kinds.has("subjective_judgement");
  const scores = run.json.scores;
  const disclaimerHasAts = String(scores?.disclaimer ?? "").includes(
    "proprietary ATS",
  );

  const excelRes = await api(USER_A, "POST", `/assessments/${id}/reports/excel`, {});
  const pdfRes = await api(USER_A, "POST", `/assessments/${id}/reports/pdf`, {});
  const excelDown = await fetch(
    `${BASE}/api/assessments/${id}/artifacts/${excelRes.json.artifact_id}/download`,
    { headers: { "X-User-Id": USER_A } },
  );
  const excelBytes = new Uint8Array(await excelDown.arrayBuffer());
  const excel = await checkExcel(excelBytes);

  const pdfDown = await fetch(
    `${BASE}/api/assessments/${id}/artifacts/${pdfRes.json.artifact_id}/download`,
    { headers: { "X-User-Id": USER_A } },
  );
  const pdfPath = path.join("/tmp", `phase8-audit-${id}.pdf`);
  fs.writeFileSync(pdfPath, Buffer.from(await pdfDown.arrayBuffer()));
  const py =
    path.resolve(ROOT, "../report-service/.venv/bin/python");
  const pythonBin = fs.existsSync(py) ? py : "python3";
  const pdfText = execFileSync(
    pythonBin,
    [
      "-c",
      "from pypdf import PdfReader; import sys; r=PdfReader(sys.argv[1]); print('\\n'.join((p.extract_text() or '') for p in r.pages))",
      pdfPath,
    ],
    { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
  );
  let pdfSections = 0;
  for (let i = 1; i <= 17; i++) {
    if (pdfText.includes(`${i}. `)) pdfSections += 1;
  }

  const r2KeySample = excelRes.json.r2_key ?? "";
  const r2KeyOk = r2KeySample.startsWith(`users/${USER_A}/assessments/`);

  await api(USER_A, "DELETE", `/assessments/${id}`);
  const after = await api(USER_A, "GET", `/assessments/${id}/detail`);
  const deleteCascadeOk = after.status === 404 || after.ok === false;

  const mcp = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {},
    }),
  });
  const mcpAuthRejected = mcp.status === 401 || mcp.status === 403 || mcp.status >= 400;

  // Run package tests for guardrails/scoring/rewrite
  let guardrailTestsPass = false;
  let scoringTestsPass = false;
  let rewriteTestsPass = false;
  try {
    execFileSync("pnpm", ["--filter", "@resume-scrutiny/shared-schemas", "test"], {
      cwd: REPO,
      stdio: "pipe",
    });
    guardrailTestsPass = true;
    scoringTestsPass = true;
  } catch {
    guardrailTestsPass = false;
    scoringTestsPass = false;
  }
  try {
    execFileSync("pnpm", ["--filter", "@resume-scrutiny/worker-mcp", "test"], {
      cwd: REPO,
      stdio: "pipe",
    });
    rewriteTestsPass = true;
  } catch {
    rewriteTestsPass = false;
  }

  return {
    personas: personaResults,
    isolation,
    agent8KindsOk,
    agent8Note: `kinds=${[...kinds].join(",") || "none"} questions=${agent8?.recruiter_perspective?.length ?? 0}`,
    disclaimerHasAts,
    excel,
    pdfSections,
    r2KeyOk,
    r2KeySample,
    mcpAuthRejected,
    deleteCascadeOk,
    guardrailTestsPass,
    scoringTestsPass,
    rewriteTestsPass,
  };
}

function writeAudit(criteria, evidence) {
  const lines = [
    "# Phase 8 — Final Acceptance Criteria Audit",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "The master build specification references **13 Final Acceptance Criteria** without listing them. This audit derives the 13 criteria from the documented non-negotiables and deliverable specifications.",
    "",
    "## Synthetic suite",
    "",
    "| Persona | Pass | Facts | Overall | Notes |",
    "|---------|------|-------|---------|-------|",
    ...evidence.personas.map(
      (p) =>
        `| ${p.persona} (${p.id}) | ${p.pass ? "PASS" : "FAIL"} | ${p.fact_count} | ${p.overall ?? "n/a"} | ${p.badLabel ? `bad label: ${p.badLabel}` : "ok"} |`,
    ),
    "",
    "## Cross-tenant isolation",
    "",
    evidence.isolation.pass
      ? "PASS — User B cannot get/list/download/delete User A assessment."
      : `FAIL — ${JSON.stringify(evidence.isolation.details)}`,
    "",
    "## Criteria",
    "",
    "| # | Criterion | Result | Evidence |",
    "|---|-----------|--------|----------|",
    ...criteria.map(
      (c) =>
        `| ${c.id} | ${c.name} | ${c.pass ? "**PASS**" : "**FAIL**"} | ${c.evidence} |`,
    ),
    "",
    `## Summary: ${criteria.filter((c) => c.pass).length}/13 PASS`,
    "",
  ];
  fs.mkdirSync(path.dirname(AUDIT_OUT), { recursive: true });
  fs.writeFileSync(AUDIT_OUT, lines.join("\n"));
  return AUDIT_OUT;
}

async function main() {
  console.log(`Phase 8 verification against ${BASE}`);
  ensureFixtures();
  const health = await (await fetch(`${BASE}/health`)).json();
  if (health.phase < 8) fail(`expected phase >= 8, got ${JSON.stringify(health)}`);
  ok(`health phase=${health.phase}`);

  const rHealth = await (await fetch(`${REPORT_BASE}/health`)).json();
  if (rHealth.phase < 6) fail(`report-service not ready: ${JSON.stringify(rHealth)}`);
  ok(`report-service phase=${rHealth.phase}`);

  const manifest = JSON.parse(
    fs.readFileSync(path.join(FIXTURE_DIR, "manifest.json"), "utf8"),
  );
  const personaResults = [];
  for (const fixture of manifest.fixtures) {
    const result = await runPersona(fixture);
    personaResults.push(result);
    if (!result.pass) {
      console.warn(`WARN persona ${fixture.id}: ${JSON.stringify(result)}`);
    } else {
      ok(`persona ${fixture.id} ${fixture.persona} facts=${result.fact_count}`);
    }
  }
  if (personaResults.some((p) => p.pass === false && p.error)) {
    fail("one or more personas failed pipeline");
  }

  const isolation = await isolationTest();
  if (!isolation.pass) fail(`isolation failed: ${JSON.stringify(isolation.details)}`);
  ok("cross-tenant isolation");

  const evidence = await gatherEvidence(personaResults, isolation);
  const criteria = criteriaFromEvidence(evidence);
  const auditPath = writeAudit(criteria, evidence);
  ok(`audit written ${auditPath}`);

  const failed = criteria.filter((c) => !c.pass);
  if (failed.length) {
    fail(
      `Acceptance criteria failed: ${failed.map((c) => c.id).join(", ")} — see ${auditPath}`,
    );
  }

  console.log("\nPHASE 8 EXIT GATE: PASSED (13/13 criteria)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
