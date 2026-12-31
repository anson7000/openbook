import { openaiCompatibleText } from "@tanstack/ai-openai/compatible";

export const DEFAULT_BASE_URL = "https://api.openai.com/v1";
export const DEFAULT_MODEL = "gpt-4o-mini";
export const PROVIDER_NAME = "openai-compatible";

export type ThinkingMode = "enabled" | "disabled";

export interface ChatAdapterConfig {
  apiKey: string;
  baseURL: string;
  model: string;
  thinking?: ThinkingMode;
}

export function resolveApiKey(
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const apiKey = env.AI_API_KEY?.trim() || env.OPENAI_API_KEY?.trim();
  return apiKey || undefined;
}

export function requireApiKey(env: NodeJS.ProcessEnv = process.env): string {
  const apiKey = resolveApiKey(env);
  if (!apiKey) {
    throw new Error(
      "AI_API_KEY is not set in the Electron main process. Add it to apps/electron/.env.",
    );
  }
  return apiKey;
}

export function resolveBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const baseURL =
    env.AI_BASE_URL?.trim() ||
    env.OPENAI_BASE_URL?.trim() ||
    DEFAULT_BASE_URL;
  return baseURL.replace(/\/+$/, "");
}

export function resolveModel(env: NodeJS.ProcessEnv = process.env): string {
  return env.AI_MODEL?.trim() || env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

// DeepSeek-specific extra body field; only sent when explicitly configured.
export function resolveThinking(
  env: NodeJS.ProcessEnv = process.env,
): ThinkingMode | undefined {
  const thinking = env.AI_THINKING?.trim().toLowerCase();
  return thinking === "enabled" || thinking === "disabled"
    ? thinking
    : undefined;
}

export function createChatAdapter(options: Partial<ChatAdapterConfig> = {}) {
  const thinking = options.thinking ?? resolveThinking();

  return openaiCompatibleText(options.model ?? resolveModel(), {
    name: PROVIDER_NAME,
    baseURL: options.baseURL ?? resolveBaseUrl(),
    apiKey: options.apiKey ?? requireApiKey(),
    ...(thinking ? { defaultModelOptions: { thinking: { type: thinking } } } : {}),
  });
}
