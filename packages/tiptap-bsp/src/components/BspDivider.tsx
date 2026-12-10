import { useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import type { SplitDirection } from "../extensions/commands/bspSplitLeaf";

const MIN_PANE_SIZE = 120;
const MIN_RATIO = 0.1;
const MAX_RATIO = 0.9;

interface BspDividerProps {
  direction: SplitDirection;
  ratio: number;
  onRatioChange: (ratio: number) => void;
  onRatioPreview: (ratio: number | null) => void;
}

export const BspDivider = ({
  direction,
  ratio,
  onRatioChange,
  onRatioPreview,
}: BspDividerProps) => {
  const [isDragging, setIsDragging] = useState(false);

  const getRatioBounds = (container: HTMLElement) => {
    const bounds = container.getBoundingClientRect();
    const size =
      direction === "horizontal" ? bounds.width : bounds.height;
    const pixelLimit = size > 0 ? Math.min(0.5, MIN_PANE_SIZE / size) : 0;

    return {
      bounds,
      size,
      minRatio: Math.max(MIN_RATIO, pixelLimit),
      maxRatio: Math.min(MAX_RATIO, 1 - pixelLimit),
    };
  };

  const getRatioFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const container =
      event.currentTarget.closest<HTMLElement>("[data-bsp-node]");
    if (!container) return ratio;

    const { bounds, size, minRatio, maxRatio } =
      getRatioBounds(container);
    if (size <= 0) return ratio;

    const offset =
      direction === "horizontal"
        ? event.clientX - bounds.left
        : event.clientY - bounds.top;

    return Math.max(minRatio, Math.min(maxRatio, offset / size));
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);

    const nextRatio = getRatioFromPointer(event);
    onRatioPreview(nextRatio);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (isDragging) onRatioPreview(getRatioFromPointer(event));
  };

  const finishDragging = (
    event: PointerEvent<HTMLDivElement>,
    commit: boolean,
  ) => {
    if (!isDragging) return;

    if (commit) {
      const nextRatio = getRatioFromPointer(event);
      onRatioChange(nextRatio);
    }

    setIsDragging(false);
    onRatioPreview(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const container =
      event.currentTarget.closest<HTMLElement>("[data-bsp-node]");
    if (!container) return;

    const { minRatio, maxRatio } = getRatioBounds(container);
    const decreaseKey =
      direction === "horizontal" ? "ArrowLeft" : "ArrowUp";
    const increaseKey =
      direction === "horizontal" ? "ArrowRight" : "ArrowDown";
    const step = event.shiftKey ? 0.05 : 0.02;

    let nextRatio: number | null = null;
    if (event.key === decreaseKey) nextRatio = ratio - step;
    if (event.key === increaseKey) nextRatio = ratio + step;
    if (event.key === "Home") nextRatio = minRatio;
    if (event.key === "End") nextRatio = maxRatio;

    if (nextRatio !== null) {
      event.preventDefault();
      onRatioChange(
        Math.max(minRatio, Math.min(maxRatio, nextRatio)),
      );
    }
  };

  return (
    <div
      contentEditable={false}
      role="separator"
      aria-label="Resize panes"
      aria-orientation={direction === "horizontal" ? "vertical" : "horizontal"}
      aria-valuemin={Math.round(MIN_RATIO * 100)}
      aria-valuemax={Math.round(MAX_RATIO * 100)}
      aria-valuenow={Math.round(ratio * 100)}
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
              left: `${ratio * 100}%`,
              top: 0,
              bottom: 0,
              width: 12,
              transform: "translateX(-50%)",
            }
          : {
              top: `${ratio * 100}%`,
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
  );
};
