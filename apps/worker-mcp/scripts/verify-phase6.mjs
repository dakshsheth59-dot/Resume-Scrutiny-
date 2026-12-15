#!/usr/bin/env node
/**
 * Phase 6 exit gate: real .xlsx (12 sheets + ≥5 charts) and .pdf (17 sections)
 * via MCP → report-service → R2/D1.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE = process.env.MCP_BASE_URL ?? "http://127.0.0.1:8787";
const REPORT_BASE = process.env.REPORT_SERVICE_URL ?? "http://127.0.0.1:8081";
const MCP_URL = `${BASE}/mcp`;
const API_KEY = process.env.MCP_API_KEY ?? "local-dev-mcp-key-phase2";
const USER = "phase6-user-a";

const SHEETS = [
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

const PDF_SECTIONS = [
  "1. Cover page",
  "2. Executive summary",
  "3. Candidate professional profile",
  "4. Resume structure evaluation",
  "5. ATS assessment",
  "6. Employment experience analysis",
  "7. Achievement evaluation",
  "8. Skills and qualifications analysis",
  "9. Job market suitability",
  "10. Recruiter perspective",
  "11. Consistency and credibility findings",
  "12. Skills gap analysis",
  "13. Recommended career paths",
  "14. Certification recommendations",
  "15. 30/60/90-day & 6-month development roadmap",
  "16. Resume improvement recommendations",
  "17. Final professional assessment",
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

function unescapeXml(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

async function inspectXlsx(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const workbookRaw = await zip.file("xl/workbook.xml")?.async("string");
  if (!workbookRaw) fail("xlsx missing xl/workbook.xml");
  const workbook = unescapeXml(workbookRaw);
  const found = SHEETS.filter((name) => workbook.includes(name));
  const chartFiles = Object.keys(zip.files).filter((k) =>
    /^xl\/charts\/chart\d+\.xml$/i.test(k),
  );
  return { found, chartCount: chartFiles.length };
}

function inspectPdf(pdfPath) {
  const py =
    process.env.REPORT_PYTHON ??
    path.resolve(ROOT, "../report-service/.venv/bin/python");
  const script = `
import sys
from pathlib import Path
path = Path(sys.argv[1])
text = ""
try:
    from pypdf import PdfReader
    reader = PdfReader(str(path))
    text = "\\n".join((p.extract_text() or "") for p in reader.pages)
except Exception as e:
    raw = path.read_bytes()
    text = raw.decode("latin-1", errors="ignore")
    print("WARN_EXTRACT", e, file=sys.stderr)
print(text)
`;
  const pythonBin = fs.existsSync(py) ? py : "python3";
  const out = execFileSync(pythonBin, ["-c", script, pdfPath], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
  const missing = PDF_SECTIONS.filter((s) => !out.includes(s));
  return { textLen: out.length, missing };
}

async function main() {
  console.log(`Phase 6 verification against worker=${BASE} report=${REPORT_BASE}`);

  const health = await (await fetch(`${BASE}/health`)).json();
  if (health.phase < 6) fail(`expected worker phase >= 6, got ${JSON.stringify(health)}`);
  ok(`GET /health phase=${health.phase}`);

  const rHealth = await (await fetch(`${REPORT_BASE}/health`)).json();
  if (rHealth.phase < 6)
    fail(`expected report-service phase >= 6, got ${JSON.stringify(rHealth)}`);
  ok(`report-service /health phase=${rHealth.phase}`);

  const bytes = fs.readFileSync(path.join(ROOT, "fixtures", "sample-resume.pdf"));
  const uploaded = await mcpCall("upload_resume", {
    filename: "sample-resume.pdf",
    mime_type: "application/pdf",
    content_base64: bytes.toString("base64"),
    target_job_title: "Senior Software Engineer",
    target_industry: "technology",
  });
  const assessmentId = uploaded.assessment_id;
  await mcpCall("extract_resume_information", { assessment_id: assessmentId }, 2);
  ok(`upload+extract ${assessmentId}`);

  const run = await fetch(`${BASE}/api/assessments/${assessmentId}/run-core`, {
    method: "POST",
    headers: {
      "X-User-Id": USER,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  const runJson = await run.json();
  if (!run.ok || !runJson.ok) fail(`run-core failed: ${JSON.stringify(runJson)}`);
  ok("run-core completed (agents + scores)");

  const excel = await mcpCall(
    "generate_excel_assessment",
    { assessment_id: assessmentId },
    3,
  );
  const pdf = await mcpCall(
    "generate_pdf_report",
    { assessment_id: assessmentId },
    4,
  );
  if (!excel.r2_key || !excel.artifact_id)
    fail(`excel artifact incomplete: ${JSON.stringify(excel)}`);
  if (!pdf.r2_key || !pdf.artifact_id)
    fail(`pdf artifact incomplete: ${JSON.stringify(pdf)}`);
  ok(`excel artifact ${excel.artifact_id} (${excel.byte_size} bytes)`);
  ok(`pdf artifact ${pdf.artifact_id} (${pdf.byte_size} bytes)`);

  const excelRes = await fetch(
    `${BASE}/api/assessments/${assessmentId}/artifacts/${excel.artifact_id}/download`,
    { headers: { "X-User-Id": USER } },
  );
  if (!excelRes.ok) fail(`excel download failed: ${excelRes.status}`);
  const excelBuf = new Uint8Array(await excelRes.arrayBuffer());
  const xInfo = await inspectXlsx(excelBuf);
  if (xInfo.found.length !== 12)
    fail(
      `expected 12 sheets, found ${xInfo.found.length}: ${xInfo.found.join(", ")}`,
    );
  if (xInfo.chartCount < 5)
    fail(`expected >=5 chart objects, found ${xInfo.chartCount}`);
  ok(`xlsx sheets=12 charts=${xInfo.chartCount}`);

  const pdfRes = await fetch(
    `${BASE}/api/assessments/${assessmentId}/artifacts/${pdf.artifact_id}/download`,
    { headers: { "X-User-Id": USER } },
  );
  if (!pdfRes.ok) fail(`pdf download failed: ${pdfRes.status}`);
  const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
  const tmpPdf = path.join(os.tmpdir(), `phase6-${assessmentId}.pdf`);
  const tmpXlsx = path.join(os.tmpdir(), `phase6-${assessmentId}.xlsx`);
  fs.writeFileSync(tmpPdf, pdfBuf);
  fs.writeFileSync(tmpXlsx, excelBuf);
  const pInfo = inspectPdf(tmpPdf);
  if (pInfo.missing.length)
    fail(`PDF missing sections: ${pInfo.missing.join(" | ")}`);
  ok(`pdf 17/17 sections present (text_len=${pInfo.textLen})`);
  ok(`sample files written: ${tmpXlsx} ${tmpPdf}`);

  try {
    await mcpCall(
      "delete_candidate_assessment",
      { assessment_id: assessmentId, confirm: true },
      5,
    );
    ok("cleanup delete");
  } catch (err) {
    console.warn(
      `WARN: cleanup delete skipped: ${err instanceof Error ? err.message : err}`,
    );
  }

  console.log("\nPHASE 6 EXIT GATE: PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
