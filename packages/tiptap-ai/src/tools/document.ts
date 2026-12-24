import type { ChainedCommands, Editor } from "@tiptap/core";
import type { Mark, Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { AITool } from "../types";
import { defineTool } from "../toolkit";
import { ensureBlockIds } from "../extensions/block-ids";

export interface BlockOutlineEntry {
  id: string | null;
  type: string;
  text: string;
  pos: number;
}

interface BlockMatch {
  node: ProseMirrorNode;
  pos: number;
}

const MARK_TOGGLES: Record<string, (chain: ChainedCommands) => ChainedCommands> = {
  bold: (chain) => chain.toggleMark("bold"),
  italic: (chain) => chain.toggleMark("italic"),
  strike: (chain) => chain.toggleMark("strike"),
  code: (chain) => chain.toggleMark("code"),
};

export function buildBlockOutline(editor: Editor): BlockOutlineEntry[] {
  const blocks: BlockOutlineEntry[] = [];

  editor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    blocks.push({
      id: (node.attrs.id as string | undefined) ?? null,
      type: node.type.name,
      text: node.textContent.slice(0, 300),
      pos,
    });
    return false;
  });

  return blocks;
}

function findBlock(editor: Editor, id: string): BlockMatch | null {
  let match: BlockMatch | null = null;

  editor.state.doc.descendants((node, pos) => {
    if (match) return false;
    if (node.attrs.id === id) {
      match = { node, pos };
      return false;
    }
    return true;
  });

  return match;
}

interface TextSegment {
  startText: number;
  endText: number;
  startPos: number;
}

function collectBlockSegments(block: BlockMatch): {
  text: string;
  segments: TextSegment[];
} {
  const segments: TextSegment[] = [];
  let text = "";

  block.node.forEach((child, offset) => {
    if (!child.isText || !child.text) return;

    const startText = text.length;
    text += child.text;
    segments.push({
      startText,
      endText: text.length,
      startPos: block.pos + 1 + offset,
    });
  });

  return { text, segments };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeLineBreaks(
  text: string,
  lineBreaks: boolean | undefined,
): string {
  if (lineBreaks !== false) return text;
  return text.replace(/[ \t]*(?:\r\n?|\n)+[ \t]*/g, " ").trim();
}

export function createDocumentTools(): AITool[] {
  return [
    defineTool({
      name: "get_outline",
      description:
        "Return every block in the document with its id, node type, text preview, and absolute position. Call this before editing when you are unsure which blocks exist.",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: (_args, { editor }) => {
        ensureBlockIds(editor);
        const { from, to } = editor.state.selection;

        return {
          ok: true,
          data: {
            blocks: buildBlockOutline(editor),
            selection: {
              from,
              to,
              text: editor.state.doc.textBetween(from, to, " ").slice(0, 500),
            },
          },
        };
      },
    }),

    defineTool<{ afterId?: string; text: string }>({
      name: "insert_paragraph",
      description:
        "Insert a new paragraph after the block with the given id. Omit afterId to append at the end of the document.",
      parameters: {
        type: "object",
        properties: {
          afterId: { type: "string", description: "Id of the block to insert after." },
          text: { type: "string", description: "Text for the new paragraph." },
        },
        required: ["text"],
        additionalProperties: false,
      },
      execute: ({ afterId, text }, { editor, formatting }) => {
        let position = editor.state.doc.content.size;

        if (afterId) {
          const block = findBlock(editor, afterId);
          if (!block) {
            return { ok: false, error: `No block found with id "${afterId}".` };
          }
          position = block.pos + block.node.nodeSize;
        }

        const safeText = sanitizeLineBreaks(text, formatting?.lineBreaks);
        editor
          .chain()
          .focus()
          .insertContentAt(position, {
            type: "paragraph",
            content: safeText ? [{ type: "text", text: safeText }] : [],
          })
          .run();

        ensureBlockIds(editor);
        const insertedNode = editor.state.doc.nodeAt(position);
        const id = (insertedNode?.attrs.id as string | undefined) ?? null;

        return { ok: true, data: { insertedAt: position, id } };
      },
    }),

    defineTool<{ id: string; text: string }>({
      name: "replace_block_text",
      description:
        "Replace all text inside a single block, preserving its node type and attributes.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Id of the block to rewrite." },
          text: { type: "string", description: "Replacement text." },
        },
        required: ["id", "text"],
        additionalProperties: false,
      },
      execute: ({ id, text }, { editor, formatting }) => {
        const block = findBlock(editor, id);
        if (!block) {
          return { ok: false, error: `No block found with id "${id}".` };
        }
        if (!block.node.isTextblock) {
          return { ok: false, error: `Block "${id}" cannot hold text directly.` };
        }

        const from = block.pos + 1;
        const to = block.pos + block.node.nodeSize - 1;
        const safeText = sanitizeLineBreaks(text, formatting?.lineBreaks);
        const chain = editor.chain().focus();

        if (safeText) chain.insertContentAt({ from, to }, { type: "text", text: safeText });
        else chain.deleteRange({ from, to });

        chain.run();
        return { ok: true };
      },
    }),

    defineTool<{ id: string }>({
      name: "delete_block",
      description: "Delete the block with the given id.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Id of the block to delete." },
        },
        required: ["id"],
        additionalProperties: false,
      },
      execute: ({ id }, { editor }) => {
        const block = findBlock(editor, id);
        if (!block) {
          return { ok: false, error: `No block found with id "${id}".` };
        }

        const deleted = editor
          .chain()
          .focus()
          .deleteRange({ from: block.pos, to: block.pos + block.node.nodeSize })
          .run();

        return deleted
          ? { ok: true }
          : { ok: false, error: "The document must keep at least one block." };
      },
    }),

    defineTool<{ mark: string }>({
      name: "toggle_mark",
      description:
        "Toggle an inline mark on the current selection. Fails when nothing is selected.",
      parameters: {
        type: "object",
        properties: {
          mark: {
            type: "string",
            enum: ["bold", "italic", "strike", "code"],
            description: "Mark to toggle.",
          },
        },
        required: ["mark"],
        additionalProperties: false,
      },
      execute: ({ mark }, { editor }) => {
        const toggle = MARK_TOGGLES[mark];
        if (!toggle) {
          return { ok: false, error: `Unsupported mark "${mark}".` };
        }
        if (!editor.schema.marks[mark]) {
          return {
            ok: false,
            error: `The "${mark}" mark is not registered in this editor.`,
          };
        }
        if (editor.state.selection.empty) {
          return { ok: false, error: "Nothing is selected in the document." };
        }

        toggle(editor.chain().focus()).run();
        return { ok: true };
      },
    }),

    defineTool<{ id: string; keywords: string[] }>({
      name: "format_keywords",
      description:
        "Apply the user's configured keyword style (bold, italic, underline, highlight) to every occurrence of the given keywords or short phrases inside a block. Use this after writing a summary to emphasize key or important words.",
      parameters: {
        type: "object",
        properties: {
          id: {
            type: "string",
            description: "Id of the block containing the keywords.",
          },
          keywords: {
            type: "array",
            description: "Keywords or short phrases to format.",
          },
        },
        required: ["id", "keywords"],
        additionalProperties: false,
      },
      execute: ({ id, keywords }, { editor, formatting }) => {
        const style = formatting?.keywordStyle;
        if (!style) {
          return { ok: false, error: "No keyword style is configured." };
        }

        const markSchemas = editor.schema.marks;
        const marks: Mark[] = [];

        if (style.bold && markSchemas.bold) {
          marks.push(markSchemas.bold.create());
        }
        if (style.italic && markSchemas.italic) {
          marks.push(markSchemas.italic.create());
        }
        if (style.underline && markSchemas.underline) {
          marks.push(markSchemas.underline.create());
        }
        if (style.highlight && markSchemas.highlight) {
          marks.push(markSchemas.highlight.create({ color: style.highlight }));
        }

        if (marks.length === 0) {
          return {
            ok: false,
            error:
              "No keyword style marks are configured or available in this editor.",
          };
        }

        if (
          !Array.isArray(keywords) ||
          keywords.some((keyword) => typeof keyword !== "string")
        ) {
          return { ok: false, error: '"keywords" must be an array of strings.' };
        }

        const cleaned = [
          ...new Set(keywords.map((keyword) => keyword.trim()).filter(Boolean)),
        ];
        if (cleaned.length === 0) {
          return { ok: false, error: "No keywords were provided." };
        }

        const block = findBlock(editor, id);
        if (!block) {
          return { ok: false, error: `No block found with id "${id}".` };
        }
        if (!block.node.isTextblock) {
          return {
            ok: false,
            error: `Block "${id}" cannot contain inline text.`,
          };
        }

        const { text, segments } = collectBlockSegments(block);
        if (!text || segments.length === 0) {
          return { ok: true, data: { matched: 0 } };
        }

        const pattern = cleaned
          .sort((a, b) => b.length - a.length)
          .map(escapeRegExp)
          .join("|");
        const regex = new RegExp(pattern, "gi");
        const matches = Array.from(text.matchAll(regex), (match) => ({
          start: match.index ?? 0,
          end: (match.index ?? 0) + match[0].length,
        })).filter((match) => match.end > match.start);

        if (matches.length === 0) {
          return { ok: true, data: { matched: 0 } };
        }

        const transaction = editor.state.tr;
        let applied = 0;

        for (const match of matches) {
          let matchApplied = false;
          for (const segment of segments) {
            const start = Math.max(match.start, segment.startText);
            const end = Math.min(match.end, segment.endText);
            if (start >= end) continue;

            const from = segment.startPos + (start - segment.startText);
            const to = segment.startPos + (end - segment.startText);
            for (const mark of marks) {
              transaction.addMark(from, to, mark);
            }
            matchApplied = true;
          }
          if (matchApplied) applied += 1;
        }

        if (transaction.docChanged) {
          editor.view.dispatch(transaction);
        }

        return { ok: true, data: { matched: applied } };
      },
    }),

    defineTool<{ text?: string }>({
      name: "insert_component",
      description:
        "Insert the custom 'reactComponent' block from @openbook/tiptap-bsp at the cursor. Only available when that node is registered.",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string", description: "Text inside the component." },
        },
        additionalProperties: false,
      },
      execute: ({ text }, { editor, formatting }) => {
        if (!editor.schema.nodes.reactComponent) {
          return {
            ok: false,
            error: "This editor does not include the reactComponent node.",
          };
        }

        const safeText = text
          ? sanitizeLineBreaks(text, formatting?.lineBreaks)
          : text;
        editor
          .chain()
          .focus()
          .insertContent({
            type: "reactComponent",
            content: safeText ? [{ type: "text", text: safeText }] : [],
          })
          .run();

        return { ok: true };
      },
    }),
  ];
}
