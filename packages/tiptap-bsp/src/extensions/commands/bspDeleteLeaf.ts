import { Extension } from "@tiptap/core";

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
        ({ tr, dispatch }) => {
          if (!pos) {
            console.error("No position provided for deletion.");
            return false;
          }

          const leaf = tr.doc.nodeAt(pos);

          if (!leaf || leaf.type.name !== "bspLeaf") {
            console.error(
              "The node at the provided position is not a bspLeaf.",
            );
            return false;
          }

          const $leaf = tr.doc.resolve(pos);
          if ($leaf.parent.type.name !== "bspContainer") {
            console.error("The provided $leaf is not within a bspContainer.");
            return false;
          }

          const sibling = $leaf.parent.children.find((child) => child !== leaf);
          if (!sibling) {
            console.error("Could not find the other child.");
            return false;
          }

          if (!dispatch) {
            return true;
          }

          const from = $leaf.before($leaf.depth);
          const to = $leaf.after($leaf.depth);
          tr.replaceWith(from, to, sibling);
          dispatch(tr);

          return true;
        },
    };
  },
});
