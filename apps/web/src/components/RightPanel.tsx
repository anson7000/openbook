import { useEffect, useState } from "react";
import { useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import RotateIcon from "../assets/rotate_googleicons.svg?react";
import AIPanel from "./AIPanel";
import { BASE_FONT_SIZE_PX } from "../lib/fontSizeStrut";
import { HIGHLIGHT_COLORS } from "../lib/highlightColors";
import { db } from "../lib/db";
import { exportSaveFile, importSaveFile } from "../lib/export";
import { useEditorStore } from "../store/useEditorStore";

type MarkState = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  fontSize: string;
  highlight: boolean;
  highlightColor: string | null;
};

const inactiveMarks: MarkState = {
  bold: false,
  italic: false,
  underline: false,
  fontSize: "",
  highlight: false,
  highlightColor: null,
};

const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 32, 48, 60, 72, 96];

const BASE_FONT_SIZE = `${BASE_FONT_SIZE_PX}px`;

export default function RightPanel() {
  const { selectedEditor: editor, selectedPageId } = useEditorStore();
  const [marks, setMarks] = useState(inactiveMarks);
  const importInputRef = useRef<HTMLInputElement>(null);

  const page = useLiveQuery(
    () => (selectedPageId ? db.pages.get(selectedPageId) : undefined),
    [selectedPageId],
  );

  const orientation = page?.orientation ?? "portrait";

  const toggleOrientation = () => {
    if (!page) return;

    db.pages.update(page.id, {
      orientation: orientation === "portrait" ? "landscape" : "portrait",
    });
  };

  const handleExport = async () => {
    try {
      await exportSaveFile();
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Unable to export save file",
      );
    }
  };

  const handleImport = () => {
    importInputRef.current?.click();
  };

  const handleImportFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (
      !window.confirm(
        "Importing a save file will replace your local data. Continue?",
      )
    ) {
      return;
    }

    try {
      await importSaveFile(file);
      window.location.reload();
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Unable to import save file",
      );
    }
  };

  useEffect(() => {
    if (!editor) {
      setMarks(inactiveMarks);
      return;
    }

    const updateMarks = () => {
      setMarks({
        bold: editor.isActive("bold"),
        italic: editor.isActive("italic"),
        underline: editor.isActive("underline"),
        fontSize: (editor.getAttributes("textStyle").fontSize as string) ?? "",
        highlight: editor.isActive("highlight"),
        highlightColor:
          (editor.getAttributes("highlight").color as string | null) ?? null,
      });
    };

    updateMarks();
    editor.on("selectionUpdate", updateMarks);
    editor.on("transaction", updateMarks);

    return () => {
      editor.off("selectionUpdate", updateMarks);
      editor.off("transaction", updateMarks);
    };
  }, [editor]);

  const formatButtonClass =
    "flex size-9 items-center justify-center rounded text-sm transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40";

  const fontSizeOptions = FONT_SIZES.map((size) => `${size}px`);
  if (marks.fontSize && !fontSizeOptions.includes(marks.fontSize)) {
    fontSizeOptions.unshift(marks.fontSize);
  }

  const applyFontSize = (fontSize: string) => {
    if (!editor) return;

    editor.chain().focus().setFontSize(fontSize).run();
  };

  const applyHighlight = (color: string) => {
    if (!editor) return;

    if (marks.highlight && marks.highlightColor === color) {
      editor.chain().focus().unsetHighlight().run();
      return;
    }

    editor.chain().focus().setHighlight({ color }).run();
  };

  const currentFontSize = Number.parseFloat(marks.fontSize || BASE_FONT_SIZE);

  const nextFontSize = (direction: -1 | 1) => {
    const sizes =
      direction > 0
        ? FONT_SIZES.filter((size) => size > currentFontSize)
        : FONT_SIZES.filter((size) => size < currentFontSize);
    const next = direction > 0 ? sizes[0] : sizes.at(-1);

    return next === undefined ? null : `${next}px`;
  };

  const smallerFontSize = nextFontSize(-1);
  const largerFontSize = nextFontSize(1);

  return (
    <aside
      aria-label="Formatting panel"
      className="flex h-full w-80 shrink-0 flex-col border-l bg-background"
    >
      <div className="shrink-0 p-6 pb-4">
        <div className="mt-4 flex justify-end">
        <input
          ref={importInputRef}
          type="file"
          accept=".openbook,application/vnd.openbook+zip"
          className="hidden"
          onChange={handleImportFile}
        />
        <div className="mr-2 flex gap-1">
          <button
            type="button"
            className="rounded px-2 py-1 text-sm transition-colors hover:bg-muted"
            onClick={handleExport}
          >
            export
          </button>
          <button
            type="button"
            className="rounded px-2 py-1 text-sm transition-colors hover:bg-muted"
            onClick={handleImport}
          >
            import
          </button>
        </div>
        <button
          type="button"
          className="flex size-9 items-center justify-center rounded transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Toggle page orientation"
          aria-pressed={orientation === "landscape"}
          title={
            orientation === "portrait"
              ? "Page is vertical — switch to horizontal"
              : "Page is horizontal — switch to vertical"
          }
          disabled={!page}
          onClick={toggleOrientation}
        >
          <RotateIcon className="size-6" aria-hidden="true" />
        </button>
      </div>

      <div
        className="mt-4 flex gap-1"
        role="toolbar"
        aria-label="Text formatting"
      >
        <button
          type="button"
          className={`${formatButtonClass} font-bold ${
            marks.bold ? "bg-muted" : ""
          }`}
          aria-label="Bold"
          aria-pressed={marks.bold}
          title="Bold"
          disabled={!editor}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          B
        </button>
        <button
          type="button"
          className={`${formatButtonClass} italic ${
            marks.italic ? "bg-muted" : ""
          }`}
          aria-label="Italic"
          aria-pressed={marks.italic}
          title="Italic"
          disabled={!editor}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          I
        </button>
        <button
          type="button"
          className={`${formatButtonClass} underline ${
            marks.underline ? "bg-muted" : ""
          }`}
          aria-label="Underline"
          aria-pressed={marks.underline}
          title="Underline"
          disabled={!editor}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          U
        </button>
        <button
          type="button"
          className={formatButtonClass}
          aria-label="Decrease font size"
          title="Decrease font size"
          disabled={!editor || !smallerFontSize}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (smallerFontSize) applyFontSize(smallerFontSize);
          }}
        >
          -
        </button>
        <select
          aria-label="Font size"
          title="Font size"
          className="h-9 rounded border bg-background px-1 text-sm disabled:cursor-not-allowed disabled:opacity-40"
          value={marks.fontSize || BASE_FONT_SIZE}
          disabled={!editor}
          onChange={(event) => applyFontSize(event.target.value)}
        >
          {fontSizeOptions.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={formatButtonClass}
          aria-label="Increase font size"
          title="Increase font size"
          disabled={!editor || !largerFontSize}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (largerFontSize) applyFontSize(largerFontSize);
          }}
        >
          +
        </button>
      </div>

      <div
        className="mt-2 flex flex-wrap items-center gap-1"
        role="group"
        aria-label="Highlight colors"
      >
        <span className="mr-1 text-xs text-muted-foreground">Highlighter</span>
        {HIGHLIGHT_COLORS.map((color) => {
          const active =
            marks.highlight &&
            marks.highlightColor?.toLowerCase() === color.value;
          return (
            <button
              key={color.value}
              type="button"
              className={`size-6 rounded-full border border-black/10 transition-shadow ${
                active ? "ring-2 ring-foreground/60 ring-offset-1" : ""
              }`}
              style={{ backgroundColor: color.value }}
              aria-label={`Highlight ${color.name}`}
              aria-pressed={active}
              title={`Highlight ${color.name}`}
              disabled={!editor}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => applyHighlight(color.value)}
            />
          );
        })}
        <button
          type="button"
          className="flex size-6 items-center justify-center rounded-full border text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Remove highlight"
          title="Remove highlight"
          disabled={!editor || !marks.highlight}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor?.chain().focus().unsetHighlight().run()}
        >
          ×
        </button>
      </div>
        {!editor && (
          <p className="mt-3 text-sm text-muted-foreground">
            Select a text tile to format its content.
          </p>
        )}
      </div>

      <AIPanel />
    </aside>
  );
}
