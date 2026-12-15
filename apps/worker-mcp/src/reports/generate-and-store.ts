import { insertReportArtifact } from "../db/artifacts.js";
import type { Env } from "../env.js";
import { reportObjectKey } from "../storage/keys.js";
import { putUserObject } from "../storage/r2.js";
import { callReportService, type ReportKind } from "./client.js";
import { buildReportPayload } from "./payload.js";

export async function generateAndStoreReport(
  env: Env,
  input: {
    user_id: string;
    assessment_id: string;
    kind: ReportKind;
  },
): Promise<{
  artifact_id: string;
  r2_key: string;
  mime_type: string;
  byte_size: number;
  filename: string;
}> {
  const payload = await buildReportPayload(
    env.DB,
    input.user_id,
    input.assessment_id,
  );
  const report = await callReportService(env, input.kind, payload);
  const ext = input.kind === "excel" ? ".xlsx" : ".pdf";
  const filename = report.filename.includes(ext)
    ? report.filename
    : `assessment_${input.assessment_id}${ext}`;
  const r2Key = reportObjectKey(
    input.user_id,
    input.assessment_id,
    input.kind,
    filename,
  );
  await putUserObject(env.RESUME_BUCKET, input.user_id, r2Key, report.bytes, {
    contentType: report.mime_type,
    contentDisposition: `attachment; filename="${filename}"`,
  });
  const artifactId = await insertReportArtifact(env.DB, {
    user_id: input.user_id,
    assessment_id: input.assessment_id,
    kind: input.kind,
    r2_key: r2Key,
    mime_type: report.mime_type,
    byte_size: report.bytes.byteLength,
  });
  return {
    artifact_id: artifactId,
    r2_key: r2Key,
    mime_type: report.mime_type,
    byte_size: report.bytes.byteLength,
    filename,
  };
}
