/**
 * Server-only wrapper around the Claude API for every AI feature.
 *
 * Rules (spec §8): structured JSON validated with Zod, one retry on invalid
 * JSON, a hard timeout (fast 4s, smart 8s), then the caller falls back to its
 * rule-based path. Every call returns a metadata record for the Debug Drawer.
 * Never import this from client code: it reads the API key.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { toJSONSchema, type z } from "zod";
import { aiConfig } from "./config";

export type Tier = "fast" | "smart";

export interface AiCallMeta {
  id: string;
  feature: string;
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  cacheHit: boolean;
  fallback: boolean;
  /** "pass" / "fail" once the fact guard ran, "n/a" when it does not apply. */
  guard: "pass" | "fail" | "n/a";
  attempts: number;
  error?: string;
}

export const TIMEOUT_MS: Record<Tier, number> = { fast: 4000, smart: 8000 };

let client: Anthropic | null = null;
let clientKey: string | null = null;
function getClient(key: string) {
  if (!client || clientKey !== key) {
    // Retries are ours (one, on invalid JSON only); a slow or rate-limited API
    // means "use the fallback now", not "make the fan wait longer".
    client = new Anthropic({ apiKey: key, maxRetries: 0 });
    clientKey = key;
  }
  return client;
}

let seq = 0;
export const newCallId = (feature: string) => `${feature}-${Date.now().toString(36)}-${++seq}`;

export function fallbackMeta(feature: string, error: string, cacheHit = false): AiCallMeta {
  return {
    id: newCallId(feature),
    feature,
    model: "fallback",
    latencyMs: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheHit,
    fallback: true,
    guard: "n/a",
    attempts: 0,
    error,
  };
}

/** Test seam: replace the network call. */
export type Transport = (args: {
  model: string;
  tier: Tier;
  system: string;
  user: string;
  maxTokens: number;
  schema: z.ZodType;
}) => Promise<{ parsed: unknown; inputTokens: number; outputTokens: number; refused?: boolean }>;

const anthropicTransport: Transport = async ({ model, tier, system, user, maxTokens, schema }) => {
  const cfg = aiConfig();
  const res = await getClient(cfg.key!).messages.parse(
    {
      model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: user }],
      // Short classification/writing tasks: low effort keeps latency inside the
      // budget. The fast model also skips thinking entirely.
      ...(tier === "fast" ? { thinking: { type: "disabled" as const } } : {}),
      output_config: { format: zodOutputFormat(schema), effort: "low" },
    },
    { timeout: TIMEOUT_MS[tier] },
  );
  return {
    parsed: res.stop_reason === "refusal" ? null : res.parsed_output,
    refused: res.stop_reason === "refusal",
    inputTokens: res.usage.input_tokens,
    outputTokens: res.usage.output_tokens,
  };
};

/** Gemini errors carry a short reason for the Debug Drawer. */
class GeminiError extends Error {}

/**
 * Gemini over its REST API (no extra dependency). It is asked for JSON and
 * shown the schema; Zod in callStructured is still the real check. Gemini
 * gets a little more time than Claude because its flash models may think.
 */
const GEMINI_TIMEOUT_MS: Record<Tier, number> = { fast: 8000, smart: 12000 };
const geminiTransport: Transport = async ({ model, tier, system, user, maxTokens, schema }) => {
  const cfg = aiConfig();
  const jsonSchema = JSON.stringify(zodToJsonSchema(schema));
  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": cfg.key! },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: `${system}\n\nReply with only a JSON object that matches this JSON Schema:\n${jsonSchema}`,
              },
            ],
          },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens },
        }),
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS[tier]),
      },
    );
  } catch (e) {
    throw new GeminiError(
      e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network error",
    );
  }
  if (!res.ok) {
    if (res.status === 429) throw new GeminiError("rate limited (429)");
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      const body = await res.text().catch(() => "");
      throw new GeminiError(/API key/i.test(body) ? "bad API key" : `API error ${res.status}`);
    }
    throw new GeminiError(`API error ${res.status}`);
  }
  const body = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };
  const cand = body.candidates?.[0];
  const refused = !!body.promptFeedback?.blockReason || cand?.finishReason === "SAFETY" || !cand;
  const text = cand?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  return {
    // A JSON.parse SyntaxError here counts as invalid JSON: one retry.
    parsed: refused ? null : JSON.parse(text),
    refused,
    inputTokens: body.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: body.usageMetadata?.candidatesTokenCount ?? 0,
  };
};

function zodToJsonSchema(schema: z.ZodType): unknown {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { $schema, ...rest } = toJSONSchema(schema) as Record<string, unknown>;
  return rest;
}

const defaultTransport: Transport = (args) =>
  aiConfig().provider === "gemini" ? geminiTransport(args) : anthropicTransport(args);

let transport: Transport = defaultTransport;
export function setTransport(t: Transport | null) {
  transport = t ?? defaultTransport;
}

export async function callStructured<T>(opts: {
  feature: string;
  tier: Tier;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  maxTokens?: number;
}): Promise<{ data: T | null; meta: AiCallMeta }> {
  const cfg = aiConfig();
  const model = opts.tier === "fast" ? cfg.fastModel : cfg.smartModel;
  if (!cfg.live && transport === defaultTransport) {
    return { data: null, meta: fallbackMeta(opts.feature, "no API key") };
  }
  const started = Date.now();
  const meta: AiCallMeta = {
    id: newCallId(opts.feature),
    feature: opts.feature,
    model,
    latencyMs: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheHit: false,
    fallback: false,
    guard: "n/a",
    attempts: 0,
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    meta.attempts = attempt + 1;
    try {
      const r = await transport({
        model,
        tier: opts.tier,
        system: opts.system,
        user: opts.user,
        maxTokens: opts.maxTokens ?? 2048,
        schema: opts.schema,
      });
      meta.inputTokens += r.inputTokens;
      meta.outputTokens += r.outputTokens;
      if (r.refused) {
        meta.error = "refusal";
        break;
      }
      const checked = opts.schema.safeParse(r.parsed);
      if (checked.success) {
        meta.latencyMs = Date.now() - started;
        return { data: checked.data, meta };
      }
      meta.error = "invalid JSON";
    } catch (e) {
      meta.error = describeError(e);
      // Network, timeout, rate limit or server errors: fall back immediately.
      if (!isParseError(e)) break;
    }
  }
  meta.latencyMs = Date.now() - started;
  meta.fallback = true;
  return { data: null, meta };
}

function isParseError(e: unknown) {
  return (
    !(e instanceof Anthropic.APIError) &&
    !(e instanceof GeminiError) &&
    (e instanceof SyntaxError || /json|pars/i.test(String(e)))
  );
}

function describeError(e: unknown): string {
  if (e instanceof GeminiError) return e.message;
  if (e instanceof SyntaxError) return "invalid JSON";
  if (e instanceof Anthropic.APIConnectionTimeoutError) return "timeout";
  if (e instanceof Anthropic.RateLimitError) return "rate limited (429)";
  if (e instanceof Anthropic.AuthenticationError) return "bad API key";
  if (e instanceof Anthropic.APIError) return `API error ${e.status ?? ""}`.trim();
  return e instanceof Error ? e.message.slice(0, 80) : "unknown error";
}
