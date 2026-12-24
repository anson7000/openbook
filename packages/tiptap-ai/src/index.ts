export { AIToolkit } from "./extension";
export { getToolkit, defineTool, AI_TOOLKIT_NAME } from "./toolkit";
export type {
  AIToolkitInstance,
  AIToolkitOptions,
  AIToolkitStorage,
} from "./toolkit";

export { executeToolCall, runAgentTurn } from "./execute";
export type {
  AIMaterial,
  RunAgentTurnOptions,
  RunAgentTurnResult,
} from "./execute";

export { createHttpTransport } from "./transport";
export type {
  AICompletionRequest,
  AIStreamHandlers,
  AITransport,
} from "./transport";

export { BlockIds, ensureBlockIds } from "./extensions/block-ids";
export type { BlockIdsOptions } from "./extensions/block-ids";

export { buildBlockOutline, createDocumentTools } from "./tools/document";
export type { BlockOutlineEntry } from "./tools/document";

export type {
  AIConciseness,
  AIFormattingOptions,
  AIKeywordStyle,
  AITool,
  AIToolContext,
  AssistantMessage,
  ChatMessage,
  ToolCall,
  ToolCallResult,
  ToolDefinition,
  ToolParameters,
  ToolPropertySchema,
  ToolResult,
} from "./types";
