import { useState } from "react";
import { useChat } from "@tanstack/ai-react";
import { electronConnection } from "../libs/electronConnection";

export function AIChat() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, stop, isLoading, error } = useChat({
    connection: electronConnection,
    threadId: "tiptap-ai",
    onError: (err) => console.error("AI chat failed:", err),
  });

  return (
    <section>
      {messages.map((message) => (
        <div key={message.id}>
          {message.parts.map((part, index) =>
            part.type === "text" ? <p key={index}>{part.content}</p> : null,
          )}
        </div>
      ))}

      {error && <p role="alert">{error.message}</p>}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!input.trim()) return;
          void sendMessage(input);
          setInput("");
        }}
      >
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        {isLoading ? (
          <button type="button" onClick={stop}>
            Stop
          </button>
        ) : (
          <button type="submit">Send</button>
        )}
      </form>
    </section>
  );
}
