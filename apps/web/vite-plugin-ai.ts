import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin, ViteDevServer } from "vite";
import {
  chat,
  chatParamsFromRequestBody,
  toServerSentEventsResponse,
} from "@tanstack/ai";
import { openaiCompatibleText } from "@tanstack/ai-openai/compatible";

const MAX_BODY_BYTES = 2_000_000;
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4o-mini";

type ThinkingMode = "enabled" | "disabled";

interface ProviderConfig {
  apiKey: string | undefined;
  baseURL: string;
  model: string;
  thinking: ThinkingMode | undefined;
}

/**
 * Dev-only middleware that lets the browser talk to the configured AI provider
 * when the Electron preload bridge (`window.aiChatAPI`) is not available. Any
 * OpenAI-compatible /chat/completions endpoint works; point AI_BASE_URL at it
 * and set AI_MODEL accordingly.
 */
export function aiMiddleware(env: Record<string, string>): Plugin {
  const thinking = env.AI_THINKING?.trim().toLowerCase();
  const config: ProviderConfig = {
    apiKey: env.AI_API_KEY?.trim() || env.OPENAI_API_KEY?.trim() || undefined,
    baseURL: (
      env.AI_BASE_URL?.trim() ||
      env.OPENAI_BASE_URL?.trim() ||
      DEFAULT_BASE_URL
    ).replace(/\/+$/, ""),
    model: env.AI_MODEL?.trim() || env.OPENAI_MODEL?.trim() || DEFAULT_MODEL,
    // DeepSeek-specific extra body field; only sent when explicitly configured.
    thinking:
      thinking === "enabled" || thinking === "disabled" ? thinking : undefined,
  };

  return {
    name: "openbook-ai-middleware",
    configureServer(server: ViteDevServer) {
      server.middlewares.use("/api/ai", (request, response) => {
        void handleRequest(request, response, config);
      });
    },
  };
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer: Buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    size += buffer.length;
    if (size > MAX_BODY_BYTES) {
      throw new Error("Request body too large.");
    }
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  config: ProviderConfig,
): Promise<void> {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "Use POST." });
    return;
  }

  if (!config.apiKey) {
    sendJson(response, 501, {
      error:
        "AI_API_KEY is not set. Add it to apps/web/.env and restart the dev server.",
    });
    return;
  }

  let body: unknown;
  try {
    body = await readJson(request);
  } catch (error) {
    sendJson(response, 400, {
      error: error instanceof Error ? error.message : "Invalid JSON body.",
    });
    return;
  }

  let params: Awaited<ReturnType<typeof chatParamsFromRequestBody>>;
  try {
    params = await chatParamsFromRequestBody(body);
  } catch (error) {
    sendJson(response, 400, {
      error: error instanceof Error ? error.message : "Invalid chat request.",
    });
    return;
  }

  const controller = new AbortController();
  response.on("close", () => {
    if (!response.writableEnded) controller.abort();
  });

  try {
    const stream = chat({
      adapter: openaiCompatibleText(config.model, {
        name: "openai-compatible",
        baseURL: config.baseURL,
        apiKey: config.apiKey,
        ...(config.thinking
          ? { defaultModelOptions: { thinking: { type: config.thinking } } }
          : {}),
      }),
      messages: params.messages,
      threadId: params.threadId,
      runId: params.runId,
      resume: params.resume,
      abortController: controller,
    });

    const sse = toServerSentEventsResponse(stream, {
      abortController: controller,
    });
    response.statusCode = sse.status;
    sse.headers.forEach((value, key) => response.setHeader(key, value));

    if (!sse.body) {
      response.end();
      return;
    }

    const reader = sse.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done || response.writableEnded || response.destroyed) break;
      response.write(value);
    }
    if (!response.writableEnded) response.end();
  } catch (error) {
    if (controller.signal.aborted) {
      if (!response.writableEnded) response.end();
      return;
    }

    if (response.headersSent) {
      if (!response.writableEnded && !response.destroyed) response.end();
    } else {
      sendJson(response, 502, {
        error: error instanceof Error ? error.message : "AI request failed.",
      });
    }
  }
}
