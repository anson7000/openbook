import type { Editor } from "@tiptap/core";
import type { AITool, ToolCall, ToolResult } from "./types";

export const AI_TOOLKIT_NAME = "aiToolkit";

export interface AIToolkitOptions {
  tools: AITool[];
  /** Return false to veto a tool call the model made. */
  requestApproval?: (call: ToolCall, tool: AITool) => boolean | Promise<boolean>;
  onToolCall?: (call: ToolCall, result: ToolResult) => void;
}

export interface AIToolkitStorage {
  tools: Map<string, AITool>;
  seeded: boolean;
}

export interface AIToolkitInstance {
  name: string;
  options: AIToolkitOptions;
  storage: AIToolkitStorage;
}

export function getToolkit(editor: Editor): AIToolkitInstance {
  const extension = editor.extensionManager.extensions.find(
    (candidate) => candidate.name === AI_TOOLKIT_NAME,
  );

  if (!extension) {
    throw new Error(
      "@openbook/tiptap-ai: the AIToolkit extension is not registered on this editor.",
    );
  }

  // `extension.storage` re-runs addStorage() on every access, so it returns a
  // fresh Map each time. The live instance is the editor's storage snapshot.
  const storage = (editor.storage as Record<string, unknown>)[AI_TOOLKIT_NAME] as
    | AIToolkitStorage
    | undefined;

  if (!storage) {
    throw new Error(
      "@openbook/tiptap-ai: the AI toolkit storage is not initialized yet.",
    );
  }

  const options = extension.options as AIToolkitOptions;

  // Seed lazily: Tiptap emits `create` asynchronously, so relying on onCreate
  // leaves the registry empty for anything that runs earlier.
  if (!storage.seeded) {
    for (const tool of options.tools) {
      storage.tools.set(tool.name, tool);
    }
    storage.seeded = true;
  }

  return { name: extension.name, options, storage };
}

/**
 * Narrows the argument type of a tool without fighting the default
 * `Record<string, unknown>` signature. Arguments come from the model, so they
 * are always validated at runtime before `execute` runs.
 */
export function defineTool<Args extends Record<string, unknown>>(
  tool: AITool<Args>,
): AITool {
  return tool as unknown as AITool;
}
