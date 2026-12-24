import { Extension } from "@tiptap/core";
import type { AITool } from "./types";
import {
  AI_TOOLKIT_NAME,
  getToolkit,
  type AIToolkitOptions,
  type AIToolkitStorage,
} from "./toolkit";

export const AIToolkit = Extension.create<AIToolkitOptions, AIToolkitStorage>({
  name: AI_TOOLKIT_NAME,

  addOptions() {
    return { tools: [] };
  },

  addStorage() {
    return { tools: new Map<string, AITool>(), seeded: false };
  },

  addCommands() {
    return {
      registerAITool: (tool: AITool) => ({ editor }) => {
        getToolkit(editor).storage.tools.set(tool.name, tool);
        return true;
      },
      unregisterAITool: (name: string) => ({ editor }) =>
        getToolkit(editor).storage.tools.delete(name),
    };
  },
});

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    aiToolkit: {
      registerAITool: (tool: AITool) => ReturnType;
      unregisterAITool: (name: string) => ReturnType;
    };
  }
}
