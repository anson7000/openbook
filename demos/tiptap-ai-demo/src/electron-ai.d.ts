import type { ChatEvent, StartRequest } from "@openbook/types";

export {};

declare global {
  interface Window {
    aiChat: {
      start(request: StartRequest): void;
      abort(runId: string): void;
      onEvent(callback: (event: ChatEvent) => void): () => void;
    };
  }
}
