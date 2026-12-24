import type {
  AssistantMessage,
  ChatMessage,
  ToolDefinition,
} from "./types";

export interface AICompletionRequest {
  system: string;
  messages: ChatMessage[];
  tools: ToolDefinition[];
  signal?: AbortSignal;
}

export interface AIStreamHandlers {
  /** Called with assistant text as it arrives. */
  onDelta?: (text: string) => void;
}

/**
 * Provider-agnostic bridge to a model. Implementations live wherever the API
 * key is safe; the extension only needs the normalized response shape.
 */
export interface AITransport {
  complete(request: AICompletionRequest): Promise<AssistantMessage>;
  /** Optional streaming path; falls back to `complete` when absent. */
  completeStream?(
    request: AICompletionRequest,
    handlers?: AIStreamHandlers,
  ): Promise<AssistantMessage>;
}

type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "done"; message: AssistantMessage }
  | { type: "error"; error: string };

export function createHttpTransport(endpoint = "/api/ai"): AITransport {
  const post = (request: AICompletionRequest, stream: boolean) => {
    const { system, messages, tools, signal } = request;
    return fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ system, messages, tools, stream }),
      signal,
    });
  };

  return {
    async complete(request) {
      const response = await post(request, false);

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(
          `AI request failed (${response.status})${detail ? `: ${detail}` : ""}`,
        );
      }

      return (await response.json()) as AssistantMessage;
    },

    async completeStream(request, handlers) {
      const response = await post(request, true);

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(
          `AI request failed (${response.status})${detail ? `: ${detail}` : ""}`,
        );
      }

      if (!response.body) {
        throw new Error("This browser does not support streaming responses.");
      }

      const state: { final: AssistantMessage | null } = { final: null };

      const handlePayload = (payload: string) => {
        if (!payload || payload === "[DONE]") return;

        const event = JSON.parse(payload) as StreamEvent;
        if (event.type === "delta") {
          handlers?.onDelta?.(event.text);
        } else if (event.type === "done") {
          state.final = event.message;
        } else if (event.type === "error") {
          throw new Error(event.error);
        }
      };

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer = (buffer + decoder.decode(value, { stream: true })).replace(
          /\r\n/g,
          "\n",
        );

        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          const chunk = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);

          for (const line of chunk.split("\n")) {
            if (line.startsWith("data:")) handlePayload(line.slice(5).trim());
          }

          boundary = buffer.indexOf("\n\n");
        }
      }

      for (const line of buffer.split("\n")) {
        if (line.startsWith("data:")) handlePayload(line.slice(5).trim());
      }

      if (!state.final) {
        throw new Error("The AI stream ended without a final message.");
      }

      return state.final;
    },
  };
}
