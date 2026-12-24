import type { Editor } from "@tiptap/core";

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ToolResult {
  ok: boolean;
  /** JSON-serializable payload that is sent back to the model. */
  data?: unknown;
  error?: string;
}

export type ToolCallResult = { toolCallId: string } & ToolResult;

export interface ToolPropertySchema {
  type?: "string" | "number" | "integer" | "boolean" | "object" | "array" | "null";
  description?: string;
  enum?: readonly unknown[];
}

export interface ToolParameters {
  type: "object";
  properties: Record<string, ToolPropertySchema>;
  required?: readonly string[];
  additionalProperties?: false;
}

export type AIConciseness = "very-concise" | "concise" | "balanced" | "detailed";

export interface AIKeywordStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  highlight?: string | null;
}

export interface AIFormattingOptions {
  /** Ask the model to keep wording compact enough to fit the tile. */
  autoShrink?: boolean;
  /** How terse the generated wording should be. */
  conciseness?: AIConciseness;
  /** Font markings applied to key terms when summarizing or emphasizing words. */
  keywordStyle?: AIKeywordStyle;
  /** Allow line breaks in AI-written text. When false, line breaks are removed. */
  lineBreaks?: boolean;
}

export interface AIToolContext {
  editor: Editor;
  signal?: AbortSignal;
  formatting?: AIFormattingOptions;
}

export interface AITool<Args extends Record<string, unknown> = Record<string, unknown>> {
  name: string;
  description: string;
  parameters: ToolParameters;
  requiresConfirmation?: boolean;
  execute(args: Args, context: AIToolContext): ToolResult | Promise<ToolResult>;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: ToolParameters;
}

export interface AssistantMessage {
  role: "assistant";
  content: string | null;
  toolCalls?: ToolCall[];
  /**
   * Opaque provider reasoning that must be echoed back verbatim on later
   * requests (DeepSeek returns `reasoning_content` when thinking is enabled
   * and rejects tool-calling requests that omit it).
   */
  reasoningContent?: string;
}

export type ChatMessage =
  | { role: "user"; content: string }
  | AssistantMessage
  | { role: "tool"; results: ToolCallResult[] };
