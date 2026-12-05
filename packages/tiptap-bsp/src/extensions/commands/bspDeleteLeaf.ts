import { Extension } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { findTargetLeaf } from "../../lib/findTargeLeaf";

export interface DeleteLeafOptions {
  pos?: number;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    bspDeleteLeaf: {
      /**
       * Deletes the active (or targeted) bspLeaf from the BSP tree.
       */
      deleteLeaf: (options?: DeleteLeafOptions) => ReturnType;
    };
  }
}

export const BspDeleteLeaf = Extension.create({
  name: "bspDeleteLeaf",

  addCommands() {
    return {
      deleteLeaf:
        ({ pos } = {}) =>
        ({ state, tr, dispatch }) => {
          const target = findTargetLeaf(state.doc, state.selection.from, pos);
          if (!target) {
            console.error(
              "No bspLeaf found to delete at the current selection or specified position.",
            );
            return false;
          }

          const { leafPos } = target;
          const $leafPos = state.doc.resolve(leafPos + 1);
          const leafDepth = $leafPos.depth;
          const parentDepth = leafDepth - 1;
          const parentNode = $leafPos.node(parentDepth);

          if (parentDepth === 0 || parentNode.type.name !== "bspContainer") {
            console.error(
              "Cannot delete a bspLeaf without a bspContainer parent.",
            );
            return false;
          }

          const parentPos = $leafPos.before(parentDepth);
          let leafIndex = -1;
          parentNode.forEach((_, offset, index) => {
            if (parentPos + offset + 1 === leafPos) {
              leafIndex = index;
            }
          });

          if (leafIndex === -1 || parentNode.childCount < 2) {
            console.error(
              "Could not find the bspLeaf among its bspContainer children.",
            );
            return false;
          }

          if (!dispatch) {
            return true;
          }

          const remainingChildren: ProseMirrorNode[] = [];
          parentNode.forEach((child, _offset, index) => {
            if (index !== leafIndex) {
              remainingChildren.push(child);
            }
          });

          const replacement =
            remainingChildren.length === 1
              ? remainingChildren[0]
              : parentNode.type.create(
                  parentNode.attrs,
                  remainingChildren,
                  parentNode.marks,
                );

          if (!replacement) {
            console.error(
              "Failed to create a replacement node after deleting the bspLeaf.",
            );
            return false;
          }

          tr.replaceWith(
            parentPos,
            parentPos + parentNode.nodeSize,
            replacement,
          );
          dispatch(tr);

          return true;
        },
    };
  },
});
