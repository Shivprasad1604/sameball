/** Server-only AI configuration from environment variables. */
export const DEFAULT_FAST_MODEL = "claude-haiku-5-5";
export const DEFAULT_SMART_MODEL = "claude-sonnet-5-5";
export const GEMINI_FAST_MODEL = "gemini-flash-lite-latest";
export const GEMINI_SMART_MODEL = "gemini-flash-latest";

export type Provider = "anthropic" | "gemini";

/** ANTHROPIC_API_KEY wins if both are set; GEMINI_API_KEY is the alternative. */
export function aiConfig() {
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const provider: Provider | null = anthropicKey ? "anthropic" : geminiKey ? "gemini" : null;
  const gemini = provider === "gemini";
  return {
    live: provider !== null,
    provider,
    key: (anthropicKey || geminiKey) ?? null,
    fastModel:
      process.env.AI_FAST_MODEL?.trim() || (gemini ? GEMINI_FAST_MODEL : DEFAULT_FAST_MODEL),
    smartModel:
      process.env.AI_SMART_MODEL?.trim() || (gemini ? GEMINI_SMART_MODEL : DEFAULT_SMART_MODEL),
  };
}
