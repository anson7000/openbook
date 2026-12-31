import { restoreInboundChunk, uiMessagesToWire } from "@tanstack/ai/client";
import {
  fetchServerSentEvents,
  type ConnectConnectionAdapter,
} from "@tanstack/ai-react";

/**
 * Forwards a TanStack AI chat run to the Electron main process through the
 * preload bridge (`window.aiChatAPI`) and replays its streamed chunks back
 * into the client.
 */
export const electronConnection: ConnectConnectionAdapter = {
  async *connect(messages, data, abortSignal, runContext) {
    if (abortSignal?.aborted) return;

    const api = window.aiChatAPI;
    if (!api) {
      throw new Error("AI chat is only available in the Electron desktop app.");
    }

    const runId = runContext.runId;
    const queuedChunks: unknown[] = [];
    let finished = false;
    let failure: Error | undefined;
    let wake: (() => void) | undefined;

    const notify = () => {
      wake?.();
      wake = undefined;
    };

    const unsubscribe = api.onEvent((event) => {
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
      api.abort(runId);
      finished = true;
      notify();
    };

    abortSignal?.addEventListener("abort", onAbort, { once: true });

    try {
      api.start({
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
        api.abort(runId);
      }
    }
  },
};

/**
 * Runs over Electron IPC when the preload bridge exists. In the browser dev
 * server there is no bridge, so the Vite middleware at /api/ai serves the
 * same run over HTTP.
 */
export const aiConnection: ConnectConnectionAdapter = window.aiChatAPI
  ? electronConnection
  : import.meta.env.DEV
    ? fetchServerSentEvents("/api/ai")
    : electronConnection;
