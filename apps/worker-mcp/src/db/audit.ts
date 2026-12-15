import { newId } from "../lib/ids.js";

export async function logMcpToolCall(
  db: D1Database,
  entry: {
    user_id?: string;
    tool_name: string;
    request_id?: string;
    assessment_id?: string;
    success: boolean;
    error_message?: string;
    duration_ms?: number;
    input_summary?: string;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO mcp_tool_audit_log (
        audit_id, user_id, tool_name, request_id, assessment_id,
        success, error_message, duration_ms, input_summary
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      newId("audit"),
      entry.user_id ?? null,
      entry.tool_name,
      entry.request_id ?? null,
      entry.assessment_id ?? null,
      entry.success ? 1 : 0,
      entry.error_message ?? null,
      entry.duration_ms ?? null,
      entry.input_summary ?? null,
    )
    .run();
}
