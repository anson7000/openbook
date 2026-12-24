import type { Node as ProseMirrorNode, ResolvedPos } from "@tiptap/pm/model";

export function findTargetLeaf(
  doc: ProseMirrorNode,
  selectionFrom: number,
  explicitPos?: number,
): { leafNode: ProseMirrorNode; leafPos: number } | null {
  if (typeof explicitPos === "number") {
    const node = doc.nodeAt(explicitPos);
    if (node && node.type.name === "bspLeaf") {
      return { leafNode: node, leafPos: explicitPos };
    }
    return null;
  }

  const $pos: ResolvedPos = doc.resolve(selectionFrom);
  for (let depth = $pos.depth; depth >= 0; depth--) {
    const node = $pos.node(depth);
    if (node.type.name === "bspLeaf") {
      const leafPos = depth === 0 ? 0 : $pos.before(depth);
      return { leafNode: node, leafPos };
    }
  }

  return null;
}
