import { create } from "zustand";
import { type Editor } from "@tiptap/react";
import {
  DEFAULT_AI_FORMATTING_SETTINGS,
  isAIConciseness,
  normalizeKeywordStyle,
  normalizeMaxSteps,
  type AIFormattingSettings,
} from "../lib/aiFormatting";

const AI_FORMATTING_STORAGE_KEY = "openbook.aiFormatting";

function loadAIFormatting(): AIFormattingSettings {
  try {
    const raw = localStorage.getItem(AI_FORMATTING_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_FORMATTING_SETTINGS;

    const parsed = JSON.parse(raw) as Partial<AIFormattingSettings>;
    return {
      autoShrink:
        typeof parsed.autoShrink === "boolean"
          ? parsed.autoShrink
          : DEFAULT_AI_FORMATTING_SETTINGS.autoShrink,
      conciseness: isAIConciseness(parsed.conciseness)
        ? parsed.conciseness
        : DEFAULT_AI_FORMATTING_SETTINGS.conciseness,
      keywordStyle: normalizeKeywordStyle(parsed.keywordStyle),
      lineBreaks:
        typeof parsed.lineBreaks === "boolean"
          ? parsed.lineBreaks
          : DEFAULT_AI_FORMATTING_SETTINGS.lineBreaks,
      maxSteps: normalizeMaxSteps(parsed.maxSteps),
    };
  } catch {
    return DEFAULT_AI_FORMATTING_SETTINGS;
  }
}

function saveAIFormatting(settings: AIFormattingSettings) {
  try {
    localStorage.setItem(AI_FORMATTING_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be unavailable (private mode / quota); settings stay in memory.
  }
}

export type TileEditorEntry = {
  pageId: string;
  tileId: string;
  name: string;
  editor: Editor;
};

type EditorState = {
  selectedCheatsheetId: string | null;
  selectedPageId: string | null;
  selectedTileId: string | null;
  selectedEditor: Editor | null;
  /** Every mounted tile editor, keyed by tile id. Used to target tiles without selecting them. */
  tileEditors: Record<string, TileEditorEntry>;
  /** Formatting preferences applied to AI output. */
  aiFormatting: AIFormattingSettings;
  setSelectedCheatsheetId: (id: string | null) => void;
  setSelectedPageId: (id: string) => void;
  setSelectedTileId: (id: string | null) => void;
  setSelectedEditor: (editor: Editor | null) => void;
  registerTileEditor: (entry: TileEditorEntry) => void;
  unregisterTileEditor: (tileId: string) => void;
  setAIFormatting: (settings: Partial<AIFormattingSettings>) => void;
};

export const useEditorStore = create<EditorState>((set) => ({
  selectedCheatsheetId: null,
  selectedPageId: null,
  selectedTileId: null,
  selectedEditor: null,
  tileEditors: {},
  aiFormatting: loadAIFormatting(),
  setSelectedCheatsheetId: (id) => set({ selectedCheatsheetId: id }),
  setSelectedPageId: (id) => set({ selectedPageId: id }),
  setSelectedTileId: (id) => set({ selectedTileId: id }),
  setSelectedEditor: (editor) => set({ selectedEditor: editor }),
  registerTileEditor: (entry) =>
    set((state) => {
      const existing = state.tileEditors[entry.tileId];
      if (
        existing &&
        existing.editor === entry.editor &&
        existing.name === entry.name &&
        existing.pageId === entry.pageId
      ) {
        return {};
      }
      return { tileEditors: { ...state.tileEditors, [entry.tileId]: entry } };
    }),
  unregisterTileEditor: (tileId) =>
    set((state) => {
      if (!(tileId in state.tileEditors)) return {};
      const next = { ...state.tileEditors };
      delete next[tileId];
      return { tileEditors: next };
    }),
  setAIFormatting: (settings) =>
    set((state) => {
      const aiFormatting: AIFormattingSettings = {
        ...state.aiFormatting,
        ...settings,
        keywordStyle: normalizeKeywordStyle(
          settings.keywordStyle ?? state.aiFormatting.keywordStyle,
        ),
        maxSteps: normalizeMaxSteps(
          settings.maxSteps ?? state.aiFormatting.maxSteps,
        ),
      };
      saveAIFormatting(aiFormatting);
      return { aiFormatting };
    }),
}));
