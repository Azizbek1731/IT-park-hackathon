import OpenAI from "openai";

let client: OpenAI | null = null;

export function isOpenAIConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

export function getOpenAI(): OpenAI {
  // One retry, not the SDK's two: a patient is waiting, and every caller has a fallback or a retry button.
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 1 });
  return client;
}

/**
 * Text model for companion replies and summaries; override with OPENAI_MODEL.
 * gpt-5.4 gave the fastest and most natural short Uzbek replies of the models
 * available to the team's key (compared against gpt-5.6-luna/terra, gpt-4o-mini).
 * Reasoning effort is left alone: this model's default is already "none", the
 * fastest ("low" spent 131 reasoning tokens on a ten-word reply).
 */
export const TEXT_MODEL = process.env.OPENAI_MODEL || "gpt-5.4";

/**
 * One-shot text generation through the Responses API. Measured on 2026-12-20:
 * a reply takes ~1.5 s, a session report ~3.5 s, a doctor summary ~5 s, so a
 * call that passes its `timeoutMs` is stuck and is better given up.
 */
export async function generateText({
  instructions,
  input,
  timeoutMs,
  maxRetries,
  maxOutputTokens,
}: {
  instructions: string;
  input: string | { role: "user" | "assistant"; content: string }[];
  /** Per attempt; with one retry the caller can wait twice as long. */
  timeoutMs: number;
  maxRetries: number;
  /** Only a ceiling for a runaway answer: the texts themselves take 20–220 tokens. */
  maxOutputTokens: number;
}): Promise<string> {
  const response = await getOpenAI().responses.create(
    {
      model: TEXT_MODEL,
      instructions,
      input,
      max_output_tokens: maxOutputTokens,
      // Patient data: do not keep the request and the answer on OpenAI's side for later retrieval.
      store: false,
    },
    { timeout: timeoutMs, maxRetries },
  );
  return response.output_text.trim();
}
