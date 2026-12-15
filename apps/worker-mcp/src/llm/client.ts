import { z } from "zod";
import {
  assertNoGuardrailViolations,
  scanTextForGuardrailViolations,
} from "@resume-scrutiny/shared-schemas";

export type LlmProvider = "openai" | "anthropic" | "workers_ai" | "none";

export interface LlmClientConfig {
  provider: LlmProvider;
  apiKey?: string;
  zeroDataRetention?: boolean;
  noTraining?: boolean;
  model?: string;
}

export interface StructuredLlmRequest<T extends z.ZodTypeAny> {
  system: string;
  user: string;
  schema: T;
  temperature?: number;
}

export interface StructuredLlmResult<T> {
  data: T;
  provider: LlmProvider;
  used_model: string | null;
  mode: "llm" | "fallback_unavailable";
}

function parseProvider(raw?: string): LlmProvider {
  const v = (raw ?? "none").toLowerCase();
  if (v === "openai" || v === "anthropic" || v === "workers_ai") return v;
  return "none";
}

export function llmConfigFromEnv(env: {
  LLM_PROVIDER?: string;
  LLM_API_KEY?: string;
  LLM_ZERO_DATA_RETENTION?: string;
  LLM_NO_TRAINING?: string;
}): LlmClientConfig {
  return {
    provider: parseProvider(env.LLM_PROVIDER),
    apiKey: env.LLM_API_KEY?.trim() || undefined,
    zeroDataRetention: env.LLM_ZERO_DATA_RETENTION !== "false",
    noTraining: env.LLM_NO_TRAINING !== "false",
  };
}

/**
 * Provider-agnostic structured-output client.
 * When no API key / provider is configured, callers should use deterministic
 * analyzers — this client returns mode=fallback_unavailable rather than inventing content.
 */
export class StructuredLlmClient {
  constructor(private readonly config: LlmClientConfig) {}

  get isConfigured(): boolean {
    return (
      this.config.provider !== "none" &&
      Boolean(this.config.apiKey) &&
      this.config.provider !== "workers_ai"
    );
  }

  async completeJson<T extends z.ZodTypeAny>(
    request: StructuredLlmRequest<T>,
  ): Promise<StructuredLlmResult<z.infer<T>>> {
    // Always scan prompts for accidental protected-attribute instructions.
    assertNoGuardrailViolations(request.system);
    assertNoGuardrailViolations(request.user);

    if (!this.isConfigured) {
      return {
        data: undefined as never,
        provider: this.config.provider,
        used_model: null,
        mode: "fallback_unavailable",
      };
    }

    const raw =
      this.config.provider === "anthropic"
        ? await this.callAnthropic(request)
        : await this.callOpenAI(request);

    const guard = scanTextForGuardrailViolations(raw);
    if (!guard.ok) {
      throw new Error(
        `LLM output failed guardrails: ${guard.hits
          .map((h) => `${h.category}:${h.term}`)
          .join(", ")}`,
      );
    }

    const parsedJson = extractJsonObject(raw);
    const data = request.schema.parse(parsedJson);
    return {
      data,
      provider: this.config.provider,
      used_model: this.config.model ?? defaultModel(this.config.provider),
      mode: "llm",
    };
  }

  private zdrHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    // OpenAI / compatible zero-retention & no-training signals where supported.
    if (this.config.zeroDataRetention) {
      headers["OpenAI-Data-Retention"] = "none";
      headers["x-data-retention"] = "none";
    }
    if (this.config.noTraining) {
      headers["OpenAI-Do-Not-Train"] = "true";
      headers["x-no-training"] = "true";
    }
    return headers;
  }

  private async callOpenAI<T extends z.ZodTypeAny>(
    request: StructuredLlmRequest<T>,
  ): Promise<string> {
    const model = this.config.model ?? "gpt-4o-mini";
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
        ...this.zdrHeaders(),
      },
      body: JSON.stringify({
        model,
        temperature: request.temperature ?? 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.user },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI error ${res.status}: ${(await res.text()).slice(0, 400)}`);
    }
    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return body.choices?.[0]?.message?.content ?? "{}";
  }

  private async callAnthropic<T extends z.ZodTypeAny>(
    request: StructuredLlmRequest<T>,
  ): Promise<string> {
    const model = this.config.model ?? "claude-3-5-haiku-latest";
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": this.config.apiKey!,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
        ...(this.config.zeroDataRetention
          ? { "anthropic-beta": "zero-data-retention" }
          : {}),
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature: request.temperature ?? 0,
        system: `${request.system}\n\nReturn ONLY valid JSON matching the requested schema.`,
        messages: [{ role: "user", content: request.user }],
      }),
    });
    if (!res.ok) {
      throw new Error(
        `Anthropic error ${res.status}: ${(await res.text()).slice(0, 400)}`,
      );
    }
    const body = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    return body.content?.find((c) => c.type === "text")?.text ?? "{}";
  }
}

function defaultModel(provider: LlmProvider): string {
  if (provider === "anthropic") return "claude-3-5-haiku-latest";
  if (provider === "openai") return "gpt-4o-mini";
  return "none";
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("LLM did not return JSON");
  }
}

export const AGENT_SYSTEM_GUARDRAILS = [
  "Never invent qualifications, employers, dates, skills, or metrics.",
  "Cite immutable fact_id values from the supplied resume for every claim.",
  "Never infer or mention protected attributes (age, gender, ethnicity, religion, nationality, health, personality).",
  "Never accuse the candidate of fraud, dishonesty, or deception.",
  "Consistency labels must use only the approved credibility enum values.",
  "Separate objective findings from subjective judgement explicitly.",
].join(" ");
