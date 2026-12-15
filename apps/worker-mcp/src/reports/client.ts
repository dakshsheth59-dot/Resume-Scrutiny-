import type { Env } from "../env.js";

export type ReportKind = "excel" | "pdf";

const MIME: Record<ReportKind, string> = {
  excel:
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
};

export interface ReportServiceResult {
  bytes: Uint8Array;
  mime_type: string;
  filename: string;
}

function requireReportConfig(env: Env): {
  url: string;
  token: string;
} {
  const url = env.REPORT_SERVICE_URL?.replace(/\/$/, "");
  const token = env.REPORT_SERVICE_TOKEN;
  if (!url) {
    throw new Error("REPORT_SERVICE_URL is not configured");
  }
  if (!token) {
    throw new Error("REPORT_SERVICE_TOKEN is not configured");
  }
  return { url, token };
}

/**
 * Call apps/report-service to generate Excel or PDF bytes.
 * Accepts either raw binary responses or JSON `{content_base64, filename, mime_type}`.
 */
export async function callReportService(
  env: Env,
  kind: ReportKind,
  payload: unknown,
): Promise<ReportServiceResult> {
  const { url, token } = requireReportConfig(env);
  const path = kind === "excel" ? "/v1/excel" : "/v1/pdf";
  const res = await fetch(`${url}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: `${MIME[kind]}, application/json`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Report service ${kind} failed (${res.status}): ${text.slice(0, 400)}`,
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const json = (await res.json()) as {
      content_base64?: string;
      filename?: string;
      mime_type?: string;
    };
    if (!json.content_base64) {
      throw new Error("Report service JSON response missing content_base64");
    }
    const binary = Uint8Array.from(atob(json.content_base64), (c) =>
      c.charCodeAt(0),
    );
    return {
      bytes: binary,
      mime_type: json.mime_type ?? MIME[kind],
      filename:
        json.filename ??
        (kind === "excel" ? "assessment.xlsx" : "assessment.pdf"),
    };
  }

  const buf = new Uint8Array(await res.arrayBuffer());
  const disposition = res.headers.get("content-disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  return {
    bytes: buf,
    mime_type: contentType.split(";")[0]?.trim() || MIME[kind],
    filename:
      match?.[1] ??
      (kind === "excel" ? "assessment.xlsx" : "assessment.pdf"),
  };
}
