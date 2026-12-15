export function jsonToolResult(data: unknown, isError = false) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
    structuredContent: data as Record<string, unknown>,
    isError,
  };
}

export function errorToolResult(message: string) {
  return jsonToolResult({ ok: false, error: message }, true);
}
