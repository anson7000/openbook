import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import { useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import type { SplitDirection } from "../extensions/commands/bspSplitLeaf";

const MIN_PANE_SIZE = 120;
const MIN_RATIO = 0.1;
const MAX_RATIO = 0.9;

export const BspContainerView = ({ node, updateAttributes }: NodeViewProps) => {
  const direction: SplitDirection =
    node.attrs.direction === "vertical" ? "vertical" : "horizontal";
  const ratio = typeof node.attrs.ratio === "number" ? node.attrs.ratio : 0.5;
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const displayedRatio = dragRatio ?? ratio;

  const getRatioFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const container =
      event.currentTarget.closest<HTMLElement>("[data-bsp-node]");
    if (!container) return displayedRatio;

    const bounds = container.getBoundingClientRect();
    const size = direction === "horizontal" ? bounds.width : bounds.height;
    if (size <= 0) return displayedRatio;

    const offset =
      direction === "horizontal"
        ? event.clientX - bounds.left
        : event.clientY - bounds.top;
    const pixelLimit = Math.min(0.5, MIN_PANE_SIZE / size);
    const minRatio = Math.max(MIN_RATIO, pixelLimit);
    const maxRatio = Math.min(MAX_RATIO, 1 - pixelLimit);

    return Math.max(minRatio, Math.min(maxRatio, offset / size));
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    setDragRatio(getRatioFromPointer(event));
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (isDragging) setDragRatio(getRatioFromPointer(event));
  };

  const finishDragging = (
    event: PointerEvent<HTMLDivElement>,
    commit: boolean,
  ) => {
    if (!isDragging) return;

    if (commit) {
      updateAttributes({ ratio: getRatioFromPointer(event) });
    }
    setIsDragging(false);
    setDragRatio(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const horizontalKey = direction === "horizontal" ? "ArrowLeft" : "ArrowUp";
    const verticalKey = direction === "horizontal" ? "ArrowRight" : "ArrowDown";
    const pixelLimit = Math.min(
      0.5,
      MIN_PANE_SIZE /
        (direction === "horizontal"
          ? (event.currentTarget.parentElement?.getBoundingClientRect().width ??
            0)
          : (event.currentTarget.parentElement?.getBoundingClientRect()
              .height ?? 0)),
    );
    const minRatio = Math.max(MIN_RATIO, pixelLimit);
    const maxRatio = Math.min(MAX_RATIO, 1 - pixelLimit);
    const step = event.shiftKey ? 0.05 : 0.02;
    let nextRatio: number | null = null;

    if (event.key === horizontalKey) nextRatio = displayedRatio - step;
    if (event.key === verticalKey) nextRatio = displayedRatio + step;
    if (event.key === "Home") nextRatio = minRatio;
    if (event.key === "End") nextRatio = maxRatio;

    if (nextRatio !== null) {
      event.preventDefault();
      updateAttributes({
        ratio: Math.max(minRatio, Math.min(maxRatio, nextRatio)),
      });
    }
  };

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
      <div
        contentEditable={false}
        role="separator"
        aria-label="Resize panes"
        aria-orientation={
          direction === "horizontal" ? "vertical" : "horizontal"
        }
        aria-valuemin={Math.round(MIN_RATIO * 100)}
        aria-valuemax={Math.round(MAX_RATIO * 100)}
        aria-valuenow={Math.round(displayedRatio * 100)}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishDragging(event, true)}
        onPointerCancel={(event) => finishDragging(event, false)}
        onLostPointerCapture={(event) => finishDragging(event, false)}
        style={{
          position: "absolute",
          zIndex: 1,
          touchAction: "none",
          userSelect: "none",
          cursor: direction === "horizontal" ? "col-resize" : "row-resize",
          ...(direction === "horizontal"
            ? {
                left: `${displayedRatio * 100}%`,
                top: 0,
                bottom: 0,
                width: 12,
                transform: "translateX(-50%)",
              }
            : {
                top: `${displayedRatio * 100}%`,
                left: 0,
                right: 0,
                height: 12,
                transform: "translateY(-50%)",
              }),
        }}
      >
        <span
          aria-hidden="true"
          style={{
            display: "block",
            position: "absolute",
            background: isDragging ? "#2563eb" : "#9ca3af",
            borderRadius: 2,
            ...(direction === "horizontal"
              ? {
                  width: 2,
                  height: "100%",
                  left: "50%",
                  transform: "translateX(-50%)",
                }
              : {
                  height: 2,
                  width: "100%",
                  top: "50%",
                  transform: "translateY(-50%)",
                }),
          }}
        />
      </div>
    </NodeViewWrapper>
  );
};
