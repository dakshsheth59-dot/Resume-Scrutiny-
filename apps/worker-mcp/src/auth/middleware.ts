import type { Env } from "../env.js";
import { timingSafeEqualString } from "../lib/crypto.js";
import { isUuidLike } from "../lib/ids.js";

export interface AuthContext {
  userId: string;
  email?: string;
  source: "mcp_bearer" | "cf_access" | "local_dev";
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim();
}

/**
 * Protect /mcp with MCP_API_KEY bearer token.
 * User scoping comes from X-User-Id (service callers / Cursor MCP config).
 */
export function requireMcpBearer(
  request: Request,
  env: Env,
): AuthContext {
  const expected = env.MCP_API_KEY;
  if (!expected) {
    throw new AuthError("MCP_API_KEY is not configured", 503);
  }
  const token = bearerToken(request);
  if (!token || !timingSafeEqualString(token, expected)) {
    throw new AuthError("Invalid or missing MCP bearer token");
  }
  const userId =
    request.headers.get("X-User-Id")?.trim() ||
    request.headers.get("x-user-id")?.trim();
  if (!userId || !isUuidLike(userId)) {
    throw new AuthError(
      "X-User-Id header required (8–128 url-safe characters)",
      400,
    );
  }
  return { userId, source: "mcp_bearer" };
}

interface AccessCerts {
  keys: JsonWebKey[];
  fetched_at: number;
}

let certCache: AccessCerts | null = null;

async function fetchAccessCerts(teamDomain: string): Promise<JsonWebKey[]> {
  const now = Date.now();
  if (certCache && now - certCache.fetched_at < 60 * 60 * 1000) {
    return certCache.keys;
  }
  const url = `https://${teamDomain}/cdn-cgi/access/certs`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new AuthError("Unable to fetch Cloudflare Access certs", 503);
  }
  const body = (await res.json()) as { keys?: JsonWebKey[] };
  certCache = { keys: body.keys ?? [], fetched_at: now };
  return certCache.keys;
}

function b64urlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  const bin = atob(padded + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Validate Cloudflare Access JWT on /api/* when CF_ACCESS_AUD is configured.
 * In local development (no aud), accept X-User-Id for smoke tests only.
 */
export async function requireAccessOrLocal(
  request: Request,
  env: Env,
): Promise<AuthContext> {
  const aud = env.CF_ACCESS_AUD?.trim();
  const team = env.CF_ACCESS_TEAM_DOMAIN?.trim();

  if (!aud || !team) {
    if (env.ENVIRONMENT === "production") {
      throw new AuthError("Cloudflare Access is not configured", 503);
    }
    const userId = request.headers.get("X-User-Id")?.trim();
    if (!userId || !isUuidLike(userId)) {
      throw new AuthError("Local API requires X-User-Id header", 401);
    }
    return { userId, source: "local_dev" };
  }

  const assertion = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!assertion) {
    throw new AuthError("Missing Cf-Access-Jwt-Assertion");
  }

  const [headerB64, payloadB64, signatureB64] = assertion.split(".");
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new AuthError("Malformed Access JWT");
  }

  const header = JSON.parse(
    new TextDecoder().decode(b64urlToBytes(headerB64)),
  ) as { kid?: string; alg?: string };
  const payload = JSON.parse(
    new TextDecoder().decode(b64urlToBytes(payloadB64)),
  ) as {
    aud?: string | string[];
    sub?: string;
    email?: string;
    exp?: number;
  };

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(aud)) {
    throw new AuthError("Access JWT audience mismatch", 403);
  }
  if (payload.exp && payload.exp * 1000 < Date.now()) {
    throw new AuthError("Access JWT expired");
  }

  const keys = await fetchAccessCerts(team);
  const jwk = keys.find((k) => (k as { kid?: string }).kid === header.kid) ?? keys[0];
  if (!jwk) {
    throw new AuthError("No Access signing keys available", 503);
  }

  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = b64urlToBytes(signatureB64);
  const sigCopy = new Uint8Array(signature.byteLength);
  sigCopy.set(signature);
  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    sigCopy.buffer,
    data,
  );
  if (!ok) {
    throw new AuthError("Access JWT signature invalid");
  }

  const userId = payload.sub || payload.email;
  if (!userId || !isUuidLike(userId.replace(/[^0-9a-zA-Z_-]/g, "_"))) {
    throw new AuthError("Access JWT missing subject", 403);
  }

  return {
    userId: userId.replace(/[^0-9a-zA-Z_-]/g, "_"),
    email: payload.email,
    source: "cf_access",
  };
}
