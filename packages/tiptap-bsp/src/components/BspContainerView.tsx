import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import type { SplitDirection } from "../extensions/commands/bspSplitLeaf";

export const BspContainerView = ({ node }: NodeViewProps) => {
  const direction: SplitDirection =
    node.attrs.direction === "vertical" ? "vertical" : "horizontal";
  const ratio: number = node.attrs.ratio ?? 0.5;

  return (
    <NodeViewWrapper
      data-bsp-node=""
      style={{
        display: "grid",
        gridTemplateColumns:
          direction === "horizontal" ? `${ratio * 100}% 1fr` : "1fr",
        gridTemplateRows:
          direction === "vertical" ? `${ratio * 100}% 1fr` : "1fr",
        minHeight: 280,
        width: "100%",
      }}
    >
      <NodeViewContent data-bsp-children="" style={{ display: "contents" }} />
    </NodeViewWrapper>
  );
};
