import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin, ViteDevServer } from "vite";
import type {
  AssistantMessage,
  ChatMessage,
  ToolCall,
  ToolDefinition,
} from "@openbook/tiptap-ai";

const MAX_BODY_BYTES = 2_000_000;
const REQUEST_TIMEOUT_MS = 90_000;

interface ChatRequestBody {
  system: string;
  messages: ChatMessage[];
  tools: ToolDefinition[];
  stream?: boolean;
}

interface ProviderToolCall {
  id: string;
  type?: string;
  function: { name: string; arguments: string };
}

interface ProviderMessage {
  role: "assistant";
  content: string | null;
  reasoning_content?: string | null;
  tool_calls?: ProviderToolCall[];
}

type ThinkingMode = "enabled" | "disabled";

interface ProviderResponse {
  choices?: Array<{ message?: ProviderMessage }>;
  error?: { message?: string };
}

interface ProviderConfig {
  apiKey: string | undefined;
  baseUrl: string;
  model: string;
  thinking: ThinkingMode | undefined;
}

interface ResolvedProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  thinking: ThinkingMode | undefined;
}

/**
 * Dev-only middleware that lets the browser talk to a model without shipping an
 * API key to the client. Any OpenAI-compatible chat-completions endpoint works;
 * point AI_BASE_URL at it and set AI_MODEL accordingly.
 */
export function aiMiddleware(env: Record<string, string>): Plugin {
  const thinking = (env.AI_THINKING ?? process.env.AI_THINKING)?.trim().toLowerCase();

  const config: ProviderConfig = {
    apiKey: env.AI_API_KEY ?? process.env.AI_API_KEY,
    baseUrl: (env.AI_BASE_URL ?? process.env.AI_BASE_URL ?? "https://api.openai.com/v1").replace(
      /\/+$/,
      "",
    ),
    model: env.AI_MODEL ?? process.env.AI_MODEL ?? "gpt-4o-mini",
    // DeepSeek-specific extra body field; opt-in so other providers never see it.
    thinking: thinking === "enabled" || thinking === "disabled" ? thinking : undefined,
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

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  config: ProviderConfig,
): Promise<void> {
  response.setHeader("content-type", "application/json");

  if (request.method !== "POST") {
    response.statusCode = 405;
    response.end(JSON.stringify({ error: "Use POST." }));
    return;
  }

  if (!config.apiKey) {
    response.statusCode = 501;
    response.end(
      JSON.stringify({
        error:
          "AI_API_KEY is not set. Add it to apps/web/.env and restart the dev server.",
      }),
    );
    return;
  }

  let body: ChatRequestBody;
  try {
    body = (await readJson(request)) as ChatRequestBody;
  } catch (error) {
    response.statusCode = 400;
    response.end(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Invalid JSON body.",
      }),
    );
    return;
  }

  if (
    typeof body.system !== "string" ||
    !Array.isArray(body.messages) ||
    !Array.isArray(body.tools) ||
    (body.stream !== undefined && typeof body.stream !== "boolean")
  ) {
    response.statusCode = 400;
    response.end(
      JSON.stringify({ error: "Expected { system, messages, tools, stream? }." }),
    );
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  response.on("close", () => {
    if (!response.writableEnded) controller.abort();
  });

  const resolved: ResolvedProviderConfig = {
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    model: config.model,
    thinking: config.thinking,
  };

  try {
    if (body.stream === true) {
      await completeStreaming(resolved, body, controller.signal, response);
      return;
    }

    const assistant = await complete(resolved, body, controller.signal);
    if (!response.writableEnded && !response.destroyed) {
      response.statusCode = 200;
      response.end(JSON.stringify(assistant));
    }
  } catch (error) {
    const aborted =
      controller.signal.aborted ||
      (error instanceof Error && error.name === "AbortError");
    const message = aborted
      ? "AI request aborted."
      : error instanceof Error
        ? error.message
        : "AI request failed.";

    if (response.headersSent) {
      if (!response.writableEnded && !response.destroyed) {
        response.write(
          `data: ${JSON.stringify({ type: "error", error: message })}\n\n`,
        );
        response.end();
      }
    } else if (!response.writableEnded && !response.destroyed) {
      response.statusCode = aborted ? 499 : 502;
      response.end(JSON.stringify({ error: message }));
    }
  } finally {
    clearTimeout(timeout);
  }
}

function buildPayload(
  config: ResolvedProviderConfig,
  body: ChatRequestBody,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    model: config.model,
    messages: toProviderMessages(body.system, body.messages),
  };

  if (body.tools.length > 0) {
    payload.tools = body.tools.map(toProviderTool);
    payload.tool_choice = "auto";
  }

  if (config.thinking) {
    payload.thinking = { type: config.thinking };
  }

  return payload;
}

async function complete(
  config: ResolvedProviderConfig,
  body: ChatRequestBody,
  signal: AbortSignal,
): Promise<AssistantMessage> {
  const payload = buildPayload(config, body);

  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(payload),
    signal,
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(
      extractProviderError(text) ?? `Provider responded with ${response.status}.`,
    );
  }

  const data = JSON.parse(text) as ProviderResponse;
  const message = data.choices?.[0]?.message;
  if (!message) {
    throw new Error("Provider returned no message.");
  }

  const toolCalls: ToolCall[] = (message.tool_calls ?? []).map((call) => ({
    id: call.id,
    name: call.function.name,
    arguments: parseArguments(call.function.arguments),
  }));

  const assistant: AssistantMessage = {
    role: "assistant",
    content: message.content ?? null,
  };
  if (message.reasoning_content) {
    assistant.reasoningContent = message.reasoning_content;
  }
  if (toolCalls.length > 0) {
    assistant.toolCalls = toolCalls;
  }

  return assistant;
}

interface ProviderStreamPayload {
  choices?: Array<{
    delta?: {
      content?: string | null;
      reasoning_content?: string | null;
      tool_calls?: Array<{
        index?: number;
        id?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
  }>;
  error?: { message?: string };
}

async function completeStreaming(
  config: ResolvedProviderConfig,
  body: ChatRequestBody,
  signal: AbortSignal,
  response: ServerResponse,
): Promise<void> {
  const upstream = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({ ...buildPayload(config, body), stream: true }),
    signal,
  });

  if (!upstream.ok) {
    const text = await upstream.text().catch(() => "");
    throw new Error(
      extractProviderError(text) ?? `Provider responded with ${upstream.status}.`,
    );
  }

  if (!upstream.body) {
    throw new Error("Provider returned no stream.");
  }

  response.statusCode = 200;
  response.setHeader("content-type", "text/event-stream; charset=utf-8");
  response.setHeader("cache-control", "no-cache, no-transform");
  response.setHeader("connection", "keep-alive");
  response.flushHeaders();

  const send = (event: unknown) => {
    if (!response.writableEnded && !response.destroyed) {
      response.write(`data: ${JSON.stringify(event)}\n\n`);
    }
  };

  let content = "";
  let reasoning = "";
  const toolCalls = new Map<
    number,
    { id: string; name: string; arguments: string }
  >();

  const handlePayload = (payload: string) => {
    if (!payload || payload === "[DONE]") return;

    const data = JSON.parse(payload) as ProviderStreamPayload;
    if (data.error?.message) {
      throw new Error(data.error.message);
    }

    const delta = data.choices?.[0]?.delta;
    if (!delta) return;

    if (delta.reasoning_content) {
      reasoning += delta.reasoning_content;
    }

    if (delta.content) {
      content += delta.content;
      send({ type: "delta", text: delta.content });
    }

    (delta.tool_calls ?? []).forEach((call, fallbackIndex) => {
      const index = call.index ?? fallbackIndex;
      const current = toolCalls.get(index) ?? { id: "", name: "", arguments: "" };
      if (call.id) current.id = call.id;
      if (call.function?.name) current.name = call.function.name;
      if (call.function?.arguments) current.arguments += call.function.arguments;
      toolCalls.set(index, current);
    });
  };

  const reader = upstream.body.getReader();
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

  const assistant: AssistantMessage = {
    role: "assistant",
    content: content || null,
  };
  if (reasoning) {
    assistant.reasoningContent = reasoning;
  }

  const calls = [...toolCalls.values()].filter((call) => call.name);
  if (calls.length > 0) {
    assistant.toolCalls = calls.map((call, index) => ({
      id: call.id || `call_${index + 1}`,
      name: call.name,
      arguments: parseArguments(call.arguments),
    }));
  }

  send({ type: "done", message: assistant });
  response.end();
}

function toProviderMessages(
  system: string,
  messages: ChatMessage[],
): Array<Record<string, unknown>> {
  const output: Array<Record<string, unknown>> = [
    { role: "system", content: system },
  ];

  for (const message of messages) {
    if (message.role === "user") {
      output.push({ role: "user", content: message.content });
      continue;
    }

    if (message.role === "assistant") {
      const entry: Record<string, unknown> = {
        role: "assistant",
        content: message.content,
      };

      if (message.reasoningContent) {
        entry.reasoning_content = message.reasoningContent;
      }

      if (message.toolCalls?.length) {
        entry.tool_calls = message.toolCalls.map((call) => ({
          id: call.id,
          type: "function",
          function: {
            name: call.name,
            arguments: JSON.stringify(call.arguments),
          },
        }));
      }

      output.push(entry);
      continue;
    }

    for (const result of message.results) {
      output.push({
        role: "tool",
        tool_call_id: result.toolCallId,
        content: JSON.stringify(
          result.ok
            ? { ok: true, data: result.data }
            : { ok: false, error: result.error },
        ),
      });
    }
  }

  return output;
}

function toProviderTool(tool: ToolDefinition) {
  return {
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  };
}

function parseArguments(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function extractProviderError(text: string): string | null {
  try {
    const parsed = JSON.parse(text) as ProviderResponse;
    return parsed.error?.message ?? null;
  } catch {
    return text.slice(0, 500) || null;
  }
}

function readJson(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;

    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("Request body is too large."));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });

    request.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("Invalid JSON body."));
      }
    });

    request.on("error", reject);
  });
}
