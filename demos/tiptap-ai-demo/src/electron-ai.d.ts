export {};

declare global {
  interface Window {
    aiChat: {
      start(request: { runId: string; input: unknown }): void;
      abort(runId: string): void;
      onEvent(callback: (event: ChatEvent) => void): () => void;
    };
  }

  type ChatEvent =
    | { runId: string; type: "chunk"; chunk: unknown }
    | { runId: string; type: "error"; message: string }
    | { runId: string; type: "done" };
}