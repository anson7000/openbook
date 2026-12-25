import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { runAgentTurn } from "@openbook/tiptap-ai";
import type { Editor } from "@tiptap/react";
import { findLeaves } from "../lib/bspTree";
import { db } from "../lib/db";
import { aiTransport } from "../lib/ai";
import {
  CONCISENESS_OPTIONS,
  MAX_MAX_STEPS,
  MIN_MAX_STEPS,
  normalizeMaxSteps,
} from "../lib/aiFormatting";
import { autoFitEditorToBox } from "../lib/autoFit";
import { HIGHLIGHT_COLORS } from "../lib/highlightColors";
import {
  ACCEPTED_MATERIAL_FILES,
  MAX_MATERIAL_CHARS_TOTAL,
  extractMaterialContent,
  type ChatMaterial,
} from "../lib/materials";
import { resolveTileTarget } from "../lib/tileTarget";
import { useEditorStore } from "../store/useEditorStore";

type TileTarget = {
  tileId: string;
  name: string;
  index: number;
  label: string;
  editor: Editor;
};

type ChatEntry = {
  id: string;
  role: "user" | "assistant" | "status" | "error";
  text: string;
  attachments?: string[];
};

const STARTER_PROMPT = 'Change tile 1 to "Key formulas"';

function SendIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 2.75 3.5 7.25l1.06 1.06L7.25 5.62v7.63h1.5V5.62l2.69 2.69 1.06-1.06L8 2.75Z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="12"
      height="12"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="8" height="8" rx="1.5" />
    </svg>
  );
}

function PaperclipIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.5 4.5 5.75 9.25a1.75 1.75 0 0 0 2.47 2.47l4.96-4.95a3 3 0 0 0-4.24-4.25L3.7 7.77a4.25 4.25 0 0 0 6.01 6.01l4.6-4.6" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="2.2" />
      <path d="M8 1.75v1.5M8 12.75v1.5M14.25 8h-1.5M3.25 8h-1.5M12.42 3.58l-1.06 1.06M4.64 11.36l-1.06 1.06M12.42 12.42l-1.06-1.06M4.64 4.64 3.58 3.58" />
    </svg>
  );
}

export default function AIPanel() {
  const {
    selectedPageId,
    selectedTileId,
    setSelectedTileId,
    tileEditors,
    aiFormatting,
    setAIFormatting,
  } = useEditorStore();
  const [prompt, setPrompt] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [targetChoice, setTargetChoice] = useState("auto");
  const [busyPageId, setBusyPageId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<Record<string, ChatEntry[]>>({});
  const [materialsByPage, setMaterialsByPage] = useState<
    Record<string, ChatMaterial[]>
  >({});
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<{
    id: string;
    sessionId: string;
    text: string;
  } | null>(null);

  const pageId = selectedPageId ?? "none";
  const busy = busyPageId !== null;
  const entries = sessions[pageId] ?? [];
  const materials = materialsByPage[pageId] ?? [];

  const page = useLiveQuery(
    () => (selectedPageId ? db.pages.get(selectedPageId) : undefined),
    [selectedPageId],
  );

  const tiles = useMemo<TileTarget[]>(() => {
    if (!page) return [];

    const result: TileTarget[] = [];
    findLeaves(page.bspTree).forEach((leaf, index) => {
      const entry = tileEditors[leaf.id];
      if (!entry) return;
      result.push({
        tileId: entry.tileId,
        name: entry.name,
        index: index + 1,
        label: `Tile ${index + 1}${entry.name ? ` — ${entry.name}` : ""}`,
        editor: entry.editor,
      });
    });
    return result;
  }, [page, tileEditors]);

  useEffect(() => {
    if (
      targetChoice !== "auto" &&
      !tiles.some((tile) => tile.tileId === targetChoice)
    ) {
      setTargetChoice("auto");
    }
  }, [tiles, targetChoice]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
  }, [entries, busyPageId]);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 120)}px`;
  }, [prompt]);

  const updateSession = (
    sessionId: string,
    updater: (previous: ChatEntry[]) => ChatEntry[],
  ) => {
    setSessions((previous) => ({
      ...previous,
      [sessionId]: updater(previous[sessionId] ?? []),
    }));
  };

  const pushEntry = (
    sessionId: string,
    role: ChatEntry["role"],
    text: string,
    attachments?: string[],
  ) => {
    updateSession(sessionId, (previous) => [
      ...previous,
      {
        id: crypto.randomUUID(),
        role,
        text,
        ...(attachments?.length ? { attachments } : {}),
      },
    ]);
  };

  const updateMaterials = (
    sessionId: string,
    updater: (previous: ChatMaterial[]) => ChatMaterial[],
  ) => {
    setMaterialsByPage((previous) => ({
      ...previous,
      [sessionId]: updater(previous[sessionId] ?? []),
    }));
  };

  const handleMaterialFiles = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    const sessionId = pageId;
    let usedChars = materials.reduce(
      (total, material) => total + material.content.length,
      0,
    );
    const added: ChatMaterial[] = [];

    for (const file of files) {
      const remaining = MAX_MATERIAL_CHARS_TOTAL - usedChars;
      if (remaining <= 0) {
        pushEntry(
          sessionId,
          "error",
          `Material limit reached (${MAX_MATERIAL_CHARS_TOTAL.toLocaleString()} characters). Remove a material before uploading more.`,
        );
        break;
      }

      try {
        const extracted = await extractMaterialContent(file, remaining);
        usedChars += extracted.content.length;
        added.push({
          id: crypto.randomUUID(),
          name: file.name,
          size: file.size,
          content: extracted.content,
          truncated: extracted.truncated,
        });
      } catch (error) {
        pushEntry(
          sessionId,
          "error",
          error instanceof Error ? error.message : `Could not read ${file.name}.`,
        );
      }
    }

    if (added.length > 0) {
      updateMaterials(sessionId, (previous) => [...previous, ...added]);
    }
  };

  const removeMaterial = (materialId: string) => {
    updateMaterials(pageId, (previous) =>
      previous.filter((material) => material.id !== materialId),
    );
  };

  const appendDelta = (sessionId: string, chunk: string) => {
    const active = streamRef.current;

    if (!active) {
      const id = crypto.randomUUID();
      streamRef.current = { id, sessionId, text: chunk };
      updateSession(sessionId, (previous) => [
        ...previous,
        { id, role: "assistant", text: chunk },
      ]);
      return;
    }

    active.text += chunk;
    const { id, text } = active;
    updateSession(active.sessionId, (previous) =>
      previous.map((entry) =>
        entry.id === id ? { ...entry, text } : entry,
      ),
    );
  };

  const finalizeStream = (text?: string) => {
    const active = streamRef.current;
    if (!active) return;

    if (text !== undefined) {
      const { id, sessionId } = active;
      updateSession(sessionId, (previous) =>
        previous.map((entry) =>
          entry.id === id ? { ...entry, text } : entry,
        ),
      );
    }

    streamRef.current = null;
  };

  const run = async () => {
    if (busy) return;
    const text = prompt.trim();
    if (!text) return;
    if (tiles.length === 0) return;

    const target = resolveTileTarget({
      tiles,
      prompt: text,
      selectedTileId,
      explicitTileId: targetChoice,
    });

    const sessionId = pageId;

    if (!target) {
      pushEntry(
        sessionId,
        "error",
        'Which tile should I edit? Try "Change tile 2 to …" or pick a target above.',
      );
      return;
    }

    pushEntry(
      sessionId,
      "user",
      text,
      materials.map((material) => material.name),
    );
    setPrompt("");
    setSelectedTileId(target.tileId);
    const activeMaterials = materials.map(({ name, content, truncated }) => ({
      name,
      content,
      truncated,
    }));
    const formatting = {
      autoShrink: aiFormatting.autoShrink,
      conciseness: aiFormatting.conciseness,
      keywordStyle: { ...aiFormatting.keywordStyle },
      lineBreaks: aiFormatting.lineBreaks,
    };

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusyPageId(sessionId);
    let producedText = false;
    const beforeDoc = target.editor.state.doc;

    try {
      const result = await runAgentTurn(target.editor, {
        prompt: text,
        transport: aiTransport,
        signal: controller.signal,
        maxSteps: aiFormatting.maxSteps,
        context: `You are editing "${target.label}" (tile ${target.index} of ${tiles.length}) on page "${page?.name ?? "Untitled"}". Only this tile's editor is available; you cannot read or change other tiles.`,
        materials: activeMaterials.length > 0 ? activeMaterials : undefined,
        formatting,
        onTextDelta: (chunk) => {
          producedText = true;
          appendDelta(sessionId, chunk);
        },
        onToolCall: (call, toolResult) => {
          finalizeStream();
          pushEntry(
            sessionId,
            "status",
            toolResult.ok
              ? `✓ ${call.name}`
              : `✕ ${call.name} — ${toolResult.error ?? "failed"}`,
          );
        },
      });

      if (streamRef.current) {
        finalizeStream(result.text);
        producedText = true;
      } else if (result.text) {
        pushEntry(sessionId, "assistant", result.text);
        producedText = true;
      }

      if (!producedText) {
        pushEntry(
          sessionId,
          "assistant",
          result.truncated
            ? "Stopped after reaching the step limit."
            : "Done.",
        );
      }

      if (
        formatting.autoShrink &&
        target.editor.state.doc !== beforeDoc
      ) {
        autoFitEditorToBox(target.editor);
      }
    } catch (error) {
      finalizeStream();
      if (error instanceof DOMException && error.name === "AbortError") {
        pushEntry(sessionId, "status", "Cancelled.");
      } else {
        pushEntry(
          sessionId,
          "error",
          error instanceof Error ? error.message : "The AI request failed.",
        );
      }
    } finally {
      streamRef.current = null;
      setBusyPageId(null);
      abortRef.current = null;
    }
  };

  const canSend = tiles.length > 0 && prompt.trim().length > 0;
  const concisenessOption =
    CONCISENESS_OPTIONS.find(
      (option) => option.value === aiFormatting.conciseness,
    ) ?? CONCISENESS_OPTIONS[0];

  return (
    <section
      aria-label="AI agent"
      className="flex min-h-0 flex-1 flex-col border-t"
    >
      <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2.5">
        <span className="flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-semibold">
          AI
        </span>
        <div className="min-w-0">
          <h2 className="text-sm leading-none font-semibold">Agent</h2>
          <p className="mt-1 text-[11px] leading-none text-muted-foreground">
            {tiles.length === 1
              ? "1 tile on this page"
              : `${tiles.length} tiles on this page`}
          </p>
        </div>
        <button
          type="button"
          className="ml-auto flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Agent settings"
          aria-expanded={settingsOpen}
          aria-controls="agent-settings"
          title="Agent settings"
          onClick={() => setSettingsOpen((open) => !open)}
        >
          <SettingsIcon />
        </button>
      </div>

      {settingsOpen && (
        <div
          id="agent-settings"
          className="shrink-0 space-y-3 border-b px-4 py-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <label
                htmlFor="ai-auto-shrink"
                className="text-xs font-medium"
              >
                Auto-shrink text to fit tile
              </label>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                Shrink AI-edited tile text so it stays inside its box.
              </p>
            </div>
            <input
              id="ai-auto-shrink"
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-foreground"
              checked={aiFormatting.autoShrink}
              onChange={(event) =>
                setAIFormatting({ autoShrink: event.target.checked })
              }
            />
          </div>

          <div className="flex items-start justify-between gap-3">
            <div>
              <label
                htmlFor="ai-line-breaks"
                className="text-xs font-medium"
              >
                Line breaks in AI edits
              </label>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                Allow line breaks in future AI edits. Turn off to keep AI-edited
                blocks on one line.
              </p>
            </div>
            <input
              id="ai-line-breaks"
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-foreground"
              checked={aiFormatting.lineBreaks}
              onChange={(event) =>
                setAIFormatting({ lineBreaks: event.target.checked })
              }
            />
          </div>

          <div>
            <label
              htmlFor="ai-conciseness"
              className="text-xs font-medium"
            >
              Wording conciseness
            </label>
            <select
              id="ai-conciseness"
              className="mt-1 h-7 w-full rounded border bg-background px-2 text-xs"
              value={aiFormatting.conciseness}
              onChange={(event) =>
                setAIFormatting({
                  conciseness: event.target
                    .value as typeof aiFormatting.conciseness,
                })
              }
            >
              {CONCISENESS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              {concisenessOption.description}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium">Keyword style</p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              Applied to keywords and important words when the AI summarizes.
            </p>
            <div
              className="mt-1.5 flex items-center gap-1"
              role="group"
              aria-label="Keyword text style"
            >
              {(
                [
                  { key: "bold", label: "B", aria: "Bold keywords" },
                  { key: "italic", label: "I", aria: "Italic keywords" },
                  { key: "underline", label: "U", aria: "Underline keywords" },
                ] as const
              ).map((item) => {
                const active = Boolean(aiFormatting.keywordStyle[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`flex size-7 items-center justify-center rounded border text-xs transition-colors hover:bg-muted ${
                      active ? "bg-muted" : ""
                    } ${item.key === "bold" ? "font-bold" : ""} ${
                      item.key === "italic" ? "italic" : ""
                    } ${item.key === "underline" ? "underline" : ""}`}
                    aria-label={item.aria}
                    aria-pressed={active}
                    title={item.aria}
                    onClick={() =>
                      setAIFormatting({
                        keywordStyle: {
                          ...aiFormatting.keywordStyle,
                          [item.key]: !active,
                        },
                      })
                    }
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div
              className="mt-1.5 flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Keyword highlight color"
            >
              {HIGHLIGHT_COLORS.map((color) => {
                const active =
                  aiFormatting.keywordStyle.highlight?.toLowerCase() ===
                  color.value;
                return (
                  <button
                    key={color.value}
                    type="button"
                    className={`size-5 rounded-full border border-black/10 ${
                      active ? "ring-2 ring-foreground/60 ring-offset-1" : ""
                    }`}
                    style={{ backgroundColor: color.value }}
                    aria-label={`Highlight keywords ${color.name}`}
                    aria-pressed={active}
                    title={`Highlight keywords ${color.name}`}
                    onClick={() =>
                      setAIFormatting({
                        keywordStyle: {
                          ...aiFormatting.keywordStyle,
                          highlight: color.value,
                        },
                      })
                    }
                  />
                );
              })}
              <button
                type="button"
                className={`flex size-5 items-center justify-center rounded-full border text-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${
                  aiFormatting.keywordStyle.highlight === null
                    ? "ring-2 ring-foreground/60 ring-offset-1"
                    : ""
                }`}
                aria-label="No keyword highlight"
                aria-pressed={aiFormatting.keywordStyle.highlight === null}
                title="No keyword highlight"
                onClick={() =>
                  setAIFormatting({
                    keywordStyle: {
                      ...aiFormatting.keywordStyle,
                      highlight: null,
                    },
                  })
                }
              >
                ×
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="ai-max-steps"
              className="text-xs font-medium"
            >
              Step limit
            </label>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              Maximum AI model round-trips per request.
            </p>
            <input
              id="ai-max-steps"
              type="number"
              min={MIN_MAX_STEPS}
              max={MAX_MAX_STEPS}
              step={1}
              className="mt-1 h-7 w-full rounded border bg-background px-2 text-xs"
              value={aiFormatting.maxSteps}
              onChange={(event) => {
                const parsed = Number.parseInt(event.target.value, 10);
                if (!Number.isFinite(parsed)) return;
                setAIFormatting({ maxSteps: normalizeMaxSteps(parsed) });
              }}
            />
          </div>

          <p className="text-[11px] leading-snug text-muted-foreground">
            Changes apply to future AI edits only.
          </p>
        </div>
      )}

      <div
        ref={scrollRef}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-4"
      >
        {entries.length === 0 && !(busy && busyPageId === pageId) ? (
          <div className="m-auto flex flex-col items-center gap-3 px-2 py-4 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-muted text-xs font-semibold">
              AI
            </span>
            <div>
              <p className="text-sm font-medium">How can I help?</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Describe an edit and name the tile — no selection needed.
              </p>
            </div>
            <button
              type="button"
              className="rounded-full border px-3 py-1 text-xs transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              disabled={tiles.length === 0}
              onClick={() => setPrompt(STARTER_PROMPT)}
            >
              {STARTER_PROMPT}
            </button>
          </div>
        ) : (
          entries.map((entry) => {
            if (entry.role === "user") {
              return (
                <div
                  key={entry.id}
                  className="flex max-w-[85%] flex-col items-end gap-1"
                >
                  {entry.attachments && entry.attachments.length > 0 && (
                    <div className="flex flex-wrap justify-end gap-1">
                      {entry.attachments.map((name, index) => (
                        <span
                          key={`${entry.id}-${index}`}
                          className="max-w-full truncate rounded-full border bg-background px-2 py-0.5 text-[10px] text-muted-foreground"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="rounded-2xl rounded-br-sm bg-muted px-3 py-2 text-sm break-words whitespace-pre-wrap">
                    {entry.text}
                  </div>
                </div>
              );
            }

            if (entry.role === "assistant") {
              return (
                <div key={entry.id} className="flex gap-2">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold">
                    AI
                  </span>
                  <div className="min-w-0 flex-1 text-sm leading-relaxed break-words whitespace-pre-wrap">
                    {entry.text}
                  </div>
                </div>
              );
            }

            if (entry.role === "error") {
              return (
                <div
                  key={entry.id}
                  className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {entry.text}
                </div>
              );
            }

            return (
              <div
                key={entry.id}
                className="pl-8 text-[11px] text-muted-foreground"
              >
                {entry.text}
              </div>
            );
          })
        )}

        {busy && busyPageId === pageId && (
          <div className="flex gap-2">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold">
              AI
            </span>
            <div className="flex items-center gap-1 py-1.5 text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-current" />
              <span className="size-1.5 animate-pulse rounded-full bg-current [animation-delay:150ms]" />
              <span className="size-1.5 animate-pulse rounded-full bg-current [animation-delay:300ms]" />
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t p-3">
        {tiles.length > 1 && (
          <div className="mb-2 flex items-center gap-2">
            <label
              className="text-[11px] text-muted-foreground"
              htmlFor="ai-target"
            >
              Target
            </label>
            <select
              id="ai-target"
              className="h-7 flex-1 rounded border bg-background px-1 text-xs disabled:cursor-not-allowed disabled:opacity-40"
              value={targetChoice}
              disabled={busy}
              onChange={(event) => setTargetChoice(event.target.value)}
            >
              <option value="auto">Auto (from prompt)</option>
              {tiles.map((tile) => (
                <option key={tile.tileId} value={tile.tileId}>
                  {tile.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {materials.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {materials.map((material) => (
              <span
                key={material.id}
                className="flex max-w-full items-center gap-1 rounded-full border bg-muted/50 px-2 py-0.5 text-[11px]"
                title={`${material.name}${material.truncated ? " (truncated)" : ""}`}
              >
                <span className="truncate">
                  {material.name}
                  {material.truncated ? " (truncated)" : ""}
                </span>
                <button
                  type="button"
                  className="rounded-full text-muted-foreground hover:text-foreground"
                  aria-label={`Remove ${material.name}`}
                  onClick={() => removeMaterial(material.id)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_MATERIAL_FILES}
          multiple
          className="hidden"
          onChange={(event) => void handleMaterialFiles(event)}
        />

        <div className="flex items-end gap-2 rounded-xl border bg-background p-2 focus-within:ring-1 focus-within:ring-ring">
          <textarea
            ref={textareaRef}
            rows={1}
            className="max-h-[120px] min-h-6 flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-40"
            placeholder="Ask for an edit or about your materials…"
            aria-label="AI prompt"
            value={prompt}
            disabled={tiles.length === 0}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey) return;
              if (event.nativeEvent.isComposing) return;
              event.preventDefault();
              void run();
            }}
          />

          <button
            type="button"
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Upload materials"
            title="Upload materials"
            disabled={tiles.length === 0}
            onClick={() => fileInputRef.current?.click()}
          >
            <PaperclipIcon />
          </button>

          {busy ? (
            <button
              type="button"
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted transition-colors hover:bg-border"
              aria-label="Stop generating"
              title="Stop"
              onClick={() => abortRef.current?.abort()}
            >
              <StopIcon />
            </button>
          ) : (
            <button
              type="button"
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
              aria-label="Send message"
              title="Send"
              disabled={!canSend}
              onClick={() => void run()}
            >
              <SendIcon />
            </button>
          )}
        </div>

        <p className="mt-1.5 px-1 text-[11px] text-muted-foreground">
          {tiles.length === 0
            ? "This page has no text tiles yet."
            : "Enter to send · Shift + Enter for a new line · Attach text, Markdown, HTML, PDF, or DOCX"}
        </p>
      </div>
    </section>
  );
}
