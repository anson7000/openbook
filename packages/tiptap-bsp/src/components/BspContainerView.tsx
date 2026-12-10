import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import { useState } from "react";
import type { SplitDirection } from "../extensions/commands/bspSplitLeaf";
import { BspDivider } from "./BspDivider";

export const BspContainerView = ({ node, updateAttributes }: NodeViewProps) => {
  const direction: SplitDirection =
    node.attrs.direction === "vertical" ? "vertical" : "horizontal";
  const ratio = typeof node.attrs.ratio === "number" ? node.attrs.ratio : 0.5;
  const [previewRatio, setPreviewRatio] = useState<number | null>(null);
  const displayedRatio = previewRatio ?? ratio;

  return (
    <NodeViewWrapper
      data-bsp-node=""
      style={{
        display: "grid",
        gridTemplateColumns:
          direction === "horizontal"
            ? `${displayedRatio * 100}% minmax(0, 1fr)`
            : "minmax(0, 1fr)",
        gridTemplateRows:
          direction === "vertical"
            ? `${displayedRatio * 100}% minmax(0, 1fr)`
            : "minmax(0, 1fr)",
        position: "relative",
        minHeight: 280,
        width: "100%",
      }}
    >
      <NodeViewContent data-bsp-children="" style={{ display: "contents" }} />
      <BspDivider
        direction={direction}
        ratio={displayedRatio}
        onRatioChange={(nextRatio) => updateAttributes({ ratio: nextRatio })}
        onRatioPreview={setPreviewRatio}
      />
    </NodeViewWrapper>
  );
};
