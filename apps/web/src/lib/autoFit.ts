import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import { BASE_FONT_SIZE_PX } from "./fontSizeStrut";

const MIN_FONT_SIZE_PX = 5;
const MIN_SCALE = 0.25;
const MAX_SCALE = 1;
const BINARY_SEARCH_STEPS = 8;

type TextRun = {
  from: number;
  to: number;
  baseSize: number;
};

function fontSizeFromMarks(node: ProseMirrorNode): number {
  const textStyle = node.marks.find((mark) => mark.type.name === "textStyle");
  const size = Number.parseFloat(textStyle?.attrs.fontSize ?? "");
  return Number.isFinite(size) ? size : BASE_FONT_SIZE_PX;
}

function collectTextRuns(editor: Editor): TextRun[] {
  const runs: TextRun[] = [];

  editor.state.doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    runs.push({
      from: pos,
      to: pos + node.nodeSize,
      baseSize: fontSizeFromMarks(node),
    });
  });

  return runs;
}

function fitsBox(element: HTMLElement): boolean {
  return (
    element.scrollHeight <= element.clientHeight + 0.5 &&
    element.scrollWidth <= element.clientWidth + 0.5
  );
}

/**
 * Shrink the text in a tile just enough to fit its box. Uses font size rather
 * than scaling the block so lines reflow and fill the available width.
 */
export function autoFitEditorToBox(editor: Editor): void {
  if (editor.isDestroyed) return;

  const contentElement = editor.view.dom as HTMLElement;
  if (contentElement.clientWidth <= 0 || contentElement.clientHeight <= 0) {
    return;
  }
  if (fitsBox(contentElement)) return;

  const markType = editor.schema.marks.textStyle;
  if (!markType) return;

  const runs = collectTextRuns(editor);
  if (runs.length === 0) return;

  const elements = [
    contentElement,
    ...contentElement.querySelectorAll<HTMLElement>("*"),
  ];
  const computedSizes = elements.map(
    (element) => getComputedStyle(element).fontSize,
  );

  elements.forEach((element, index) => {
    element.style.setProperty("--auto-fit-base-size", computedSizes[index]);
  });
  contentElement.classList.add("auto-fit-measuring");

  const fitsAtScale = (scale: number) => {
    contentElement.style.setProperty("--auto-fit-scale", String(scale));
    return fitsBox(contentElement);
  };

  let low = MIN_SCALE;
  let high = MAX_SCALE;
  let bestScale = MIN_SCALE;

  if (fitsAtScale(MAX_SCALE)) {
    bestScale = MAX_SCALE;
  } else {
    for (let step = 0; step < BINARY_SEARCH_STEPS; step += 1) {
      const mid = (low + high) / 2;
      if (fitsAtScale(mid)) {
        bestScale = mid;
        low = mid;
      } else {
        high = mid;
      }
    }
  }

  contentElement.classList.remove("auto-fit-measuring");
  contentElement.style.removeProperty("--auto-fit-scale");
  elements.forEach((element) => {
    element.style.removeProperty("--auto-fit-base-size");
  });

  if (bestScale >= 0.999) return;

  const { state, view } = editor;
  const transaction = state.tr;

  for (const run of runs) {
    const scaledSize = Math.max(
      MIN_FONT_SIZE_PX,
      Math.floor(run.baseSize * bestScale * 4) / 4,
    );
    if (scaledSize >= run.baseSize) continue;

    transaction.addMark(
      run.from,
      run.to,
      markType.create({ fontSize: `${scaledSize}px` }),
    );
  }

  if (transaction.docChanged) {
    view.dispatch(transaction);
  }
}
