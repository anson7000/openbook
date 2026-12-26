import { restoreInboundChunk, uiMessagesToWire } from "@tanstack/ai/client";
import type { ConnectConnectionAdapter } from "@tanstack/ai-react";

export const electronConnection: ConnectConnectionAdapter = {
  async *connect(messages, data, abortSignal, runContext) {
    if (abortSignal?.aborted) return;

    const runId = runContext.runId;
    const queuedChunks: unknown[] = [];
    let finished = false;
    let failure: Error | undefined;
    let wake: (() => void) | undefined;

    const notify = () => {
      wake?.();
      wake = undefined;
    };

    const unsubscribe = window.aiChatAPI.onEvent((event) => {
      if (event.runId !== runId) return;

      if (event.type === "chunk") {
        queuedChunks.push(event.chunk);
      } else if (event.type === "error") {
        failure = new Error(event.message);
        finished = true;
      } else {
        finished = true;
      }

      notify();
    });

    const onAbort = () => {
      window.aiChatAPI.abort(runId);
      finished = true;
      notify();
    };

    abortSignal?.addEventListener("abort", onAbort, { once: true });

    try {
      window.aiChatAPI.start({
        runId,
        input: {
          threadId: runContext.threadId,
          runId,
          ...(runContext.parentRunId
            ? { parentRunId: runContext.parentRunId }
            : {}),
          ...(runContext.resume ? { resume: runContext.resume } : {}),
          state: {},
          messages: uiMessagesToWire(messages),
          tools: runContext.clientTools ?? [],
          context: [],
          forwardedProps: { ...runContext.forwardedProps, ...data },
        },
      });

      while (true) {
        const chunk = queuedChunks.shift();

        if (chunk != undefined) {
          yield restoreInboundChunk(
            chunk as Parameters<typeof restoreInboundChunk>[0],
          );
          continue;
        }

        if (finished) {
          if (failure) throw failure;
          return;
        }

        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
    } finally {
      unsubscribe();
      abortSignal?.removeEventListener("abort", onAbort);

      if (!finished) {
        window.aiChatAPI.abort(runId);
      }
    }
  },
};