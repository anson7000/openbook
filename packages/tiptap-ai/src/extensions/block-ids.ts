import { Extension, type Editor } from "@tiptap/core";
import type { Attrs } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";

const DEFAULT_TYPES = [
  "paragraph",
  "heading",
  "blockquote",
  "listItem",
  "taskItem",
  "codeBlock",
];

export interface BlockIdsOptions {
  /** Node types that receive a stable `id` attribute. */
  types: string[];
}

function createId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `block-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  );
}

function collectMissingIds(editor: Editor): Array<{ pos: number; attrs: Attrs }> {
  const missing: Array<{ pos: number; attrs: Attrs }> = [];

  editor.state.doc.descendants((node, pos) => {
    if (node.isTextblock && !node.attrs.id) {
      missing.push({ pos, attrs: node.attrs });
    }
    return true;
  });

  return missing;
}

/**
 * Stamps stable ids on textblocks. Ids are what AI tools use to address blocks,
 * because absolute positions drift after every edit.
 */
export const BlockIds = Extension.create<BlockIdsOptions>({
  name: "blockIds",

  addOptions() {
    return { types: DEFAULT_TYPES };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          id: {
            default: null,
            parseHTML: (element) => element.getAttribute("data-id"),
            renderHTML: (attributes) =>
              attributes.id ? { "data-id": attributes.id } : {},
          },
        },
      },
    ];
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some((transaction) => transaction.docChanged)) {
            return null;
          }

          const transaction = newState.tr;

          newState.doc.descendants((node, pos) => {
            if (node.isTextblock && !node.attrs.id) {
              transaction.setNodeMarkup(pos, undefined, {
                ...node.attrs,
                id: createId(),
              });
            }
            return true;
          });

          return transaction.docChanged ? transaction : null;
        },
      }),
    ];
  },
});

/**
 * Adds ids to every textblock that is missing one. Safe to call repeatedly; it
 * only creates a transaction when something actually needs an id.
 */
export function ensureBlockIds(editor: Editor): boolean {
  const missing = collectMissingIds(editor);
  if (missing.length === 0) return false;

  return editor.commands.command(({ tr }) => {
    for (const { pos, attrs } of missing) {
      tr.setNodeMarkup(pos, undefined, { ...attrs, id: createId() });
    }
    return true;
  });
}
