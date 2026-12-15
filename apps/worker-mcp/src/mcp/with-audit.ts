import { logMcpToolCall } from "../db/audit.js";
import { getMcpState } from "./context.js";
import { errorToolResult, jsonToolResult } from "./tool-result.js";

export function withMcpAudit<TArgs extends Record<string, unknown>>(
  toolName: string,
  handler: (args: TArgs) => Promise<unknown>,
): (args: TArgs) => Promise<ReturnType<typeof jsonToolResult>> {
  return async (args: TArgs) => {
    const state = getMcpState();
    const started = Date.now();
    const assessmentId =
      typeof args.assessment_id === "string" ? args.assessment_id : undefined;
    const inputSummary = JSON.stringify(args).slice(0, 500);
    try {
      const data = await handler(args);
      await logMcpToolCall(state.env.DB, {
        user_id: state.auth.userId,
        tool_name: toolName,
        request_id: state.request_id,
        assessment_id: assessmentId,
        success: true,
        duration_ms: Date.now() - started,
        input_summary: inputSummary,
      });
      return jsonToolResult({ ok: true, data });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await logMcpToolCall(state.env.DB, {
        user_id: state.auth.userId,
        tool_name: toolName,
        request_id: state.request_id,
        assessment_id: assessmentId,
        success: false,
        error_message: message,
        duration_ms: Date.now() - started,
        input_summary: inputSummary,
      });
      return errorToolResult(message);
    }
  };
}
