import { useEffect, useRef, useState } from "react";
import { useChat, type UIMessage } from "@tanstack/ai-react";
import { aiConnection } from "../lib/electronConnection";

function SendIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 2.75 3.5 7.25l1.06 1.06L7.25 5.62v7.63h1.5V5.62l2.69 2.69 1.06-1.06L8 2.75Z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="12"
      height="12"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="8" height="8" rx="1.5" />
    </svg>
  );
}

function messageText(message: UIMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.content : ""))
    .join("");
}

export default function AIPanel() {
  const [prompt, setPrompt] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const { messages, sendMessage, stop, isLoading, error } = useChat({
    connection: aiConnection,
    threadId: "openbook-agent",
  });

  // In dev the Vite middleware provides the HTTP fallback when there is no
  // Electron preload bridge.
  const chatAvailable =
    typeof window !== "undefined" &&
    (Boolean(window.aiChatAPI) || import.meta.env.DEV);
  const canSend = chatAvailable && prompt.trim().length > 0 && !isLoading;

  const entries = messages.filter(
    (message) =>
      (message.role === "user" || message.role === "assistant") &&
      messageText(message).length > 0,
  );
  const lastMessage = messages[messages.length - 1];
  const showTyping =
    isLoading &&
    (lastMessage?.role !== "assistant" || messageText(lastMessage).length === 0);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
  }, [messages, isLoading]);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 120)}px`;
  }, [prompt]);

  const run = () => {
    const text = prompt.trim();
    if (!text || isLoading || !chatAvailable) return;
    setPrompt("");
    void sendMessage(text);
  };

  return (
    <section
      aria-label="AI agent"
      className="flex min-h-0 flex-1 flex-col border-t"
    >
      <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2.5">
        <span className="flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-semibold">
          AI
        </span>
        <div className="min-w-0">
          <h2 className="text-sm leading-none font-semibold">Agent</h2>
          <p className="mt-1 text-[11px] leading-none text-muted-foreground">
            Chat with your AI assistant
          </p>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-4"
      >
        {entries.length === 0 && !showTyping ? (
          <div className="m-auto flex flex-col items-center gap-3 px-2 py-4 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-muted text-xs font-semibold">
              AI
            </span>
            <div>
              <p className="text-sm font-medium">How can I help?</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Ask a question to start the conversation.
              </p>
            </div>
          </div>
        ) : (
          entries.map((message) => {
            const text = messageText(message);
            if (message.role === "user") {
              return (
                <div
                  key={message.id}
                  className="flex max-w-[85%] flex-col items-end gap-1"
                >
                  <div className="rounded-2xl rounded-br-sm bg-muted px-3 py-2 text-sm break-words whitespace-pre-wrap">
                    {text}
                  </div>
                </div>
              );
            }

            return (
              <div key={message.id} className="flex gap-2">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold">
                  AI
                </span>
                <div className="min-w-0 flex-1 text-sm leading-relaxed break-words whitespace-pre-wrap">
                  {text}
                </div>
              </div>
            );
          })
        )}

        {showTyping && (
          <div className="flex gap-2">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold">
              AI
            </span>
            <div className="flex items-center gap-1 py-1.5 text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-current" />
              <span className="size-1.5 animate-pulse rounded-full bg-current [animation-delay:150ms]" />
              <span className="size-1.5 animate-pulse rounded-full bg-current [animation-delay:300ms]" />
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t p-3">
        {error && (
          <div
            role="alert"
            className="mb-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {error.message}
          </div>
        )}

        <div className="flex items-end gap-2 rounded-xl border bg-background p-2 focus-within:ring-1 focus-within:ring-ring">
          <textarea
            ref={textareaRef}
            rows={1}
            className="max-h-[120px] min-h-6 flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-40"
            placeholder={
              chatAvailable
                ? "Ask the agent anything…"
                : "AI chat is only available in the desktop app."
            }
            aria-label="AI prompt"
            value={prompt}
            disabled={!chatAvailable}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey) return;
              if (event.nativeEvent.isComposing) return;
              event.preventDefault();
              run();
            }}
          />

          {isLoading ? (
            <button
              type="button"
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted transition-colors hover:bg-border"
              aria-label="Stop generating"
              title="Stop"
              onClick={stop}
            >
              <StopIcon />
            </button>
          ) : (
            <button
              type="button"
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
              aria-label="Send message"
              title="Send"
              disabled={!canSend}
              onClick={run}
            >
              <SendIcon />
            </button>
          )}
        </div>

        <p className="mt-1.5 px-1 text-[11px] text-muted-foreground">
          Enter to send · Shift + Enter for a new line
        </p>
      </div>
    </section>
  );
}
