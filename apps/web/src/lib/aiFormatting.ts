import type { AIConciseness, AIKeywordStyle } from "@openbook/tiptap-ai";

export type AIFormattingSettings = {
  autoShrink: boolean;
  conciseness: AIConciseness;
  keywordStyle: AIKeywordStyle;
  lineBreaks: boolean;
};

export const DEFAULT_KEYWORD_STYLE: AIKeywordStyle = {
  bold: true,
  italic: false,
  underline: false,
  highlight: "#fef08a",
};

export function normalizeKeywordStyle(
  value: Partial<AIKeywordStyle> | undefined,
): AIKeywordStyle {
  return {
    bold:
      typeof value?.bold === "boolean"
        ? value.bold
        : Boolean(DEFAULT_KEYWORD_STYLE.bold),
    italic:
      typeof value?.italic === "boolean"
        ? value.italic
        : Boolean(DEFAULT_KEYWORD_STYLE.italic),
    underline:
      typeof value?.underline === "boolean"
        ? value.underline
        : Boolean(DEFAULT_KEYWORD_STYLE.underline),
    highlight:
      typeof value?.highlight === "string"
        ? value.highlight
        : value?.highlight === null
          ? null
          : (DEFAULT_KEYWORD_STYLE.highlight ?? null),
  };
}

export type ConcisenessOption = {
  value: AIConciseness;
  label: string;
  description: string;
};

export const CONCISENESS_OPTIONS: readonly ConcisenessOption[] = [
  {
    value: "very-concise",
    label: "Very concise",
    description: "Keywords and short fragments only.",
  },
  {
    value: "concise",
    label: "Concise",
    description: "Short, scannable phrases and bullets.",
  },
  {
    value: "balanced",
    label: "Balanced",
    description: "Clear and compact without unnecessary detail.",
  },
  {
    value: "detailed",
    label: "Detailed",
    description: "More explanation and examples where useful.",
  },
];

export const DEFAULT_AI_FORMATTING_SETTINGS: AIFormattingSettings = {
  autoShrink: false,
  conciseness: "balanced",
  keywordStyle: DEFAULT_KEYWORD_STYLE,
  lineBreaks: true,
};

export function isAIConciseness(value: unknown): value is AIConciseness {
  return CONCISENESS_OPTIONS.some((option) => option.value === value);
}
