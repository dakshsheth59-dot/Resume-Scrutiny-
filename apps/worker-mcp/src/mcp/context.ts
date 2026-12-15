import { AsyncLocalStorage } from "node:async_hooks";
import type { AuthContext } from "../auth/middleware.js";
import type { Env } from "../env.js";

export interface McpRequestState {
  auth: AuthContext;
  env: Env;
  request_id: string;
}

export const mcpState = new AsyncLocalStorage<McpRequestState>();

export function getMcpState(): McpRequestState {
  const state = mcpState.getStore();
  if (!state) {
    throw new Error("MCP request state missing");
  }
  return state;
}
