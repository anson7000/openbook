import { app, BrowserWindow, ipcMain, type WebContents } from "electron";
import type { ChatEvent, StartRequest } from "@openbook/types";
import { chat, chatParamsFromRequestBody } from "@tanstack/ai";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createChatAdapter } from "./ai/adapter.js";
import { isDev } from "./utils.js";

const currentDir = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.resolve(currentDir, "../.env") });

const activeRuns = new Map<string, AbortController>();

function isStartRequest(value: unknown): value is StartRequest {
  return (
    typeof value === "object" &&
    value !== null &&
    "runId" in value &&
    typeof value.runId === "string" &&
    "input" in value
  );
}

function send(sender: WebContents, event: ChatEvent) {
  if (!sender.isDestroyed()) {
    sender.send("openbook:ai:event", event);
  }
}

ipcMain.on("openbook:ai:run", (event, value: unknown) => {
  if (!isStartRequest(value)) {
    console.error("Ignoring invalid AI run request");
    return;
  }

  const { runId, input } = value;
  const key = `${event.sender.id}:${runId}`;

  if (activeRuns.has(key)) {
    send(event.sender, {
      runId,
      type: "error",
      message: "A run with this ID is already active.",
    });
    send(event.sender, { runId, type: "done" });
    return;
  }

  const controller = new AbortController();
  activeRuns.set(key, controller);

  void (async () => {
    try {
      const {
        messages,
        threadId,
        runId: parsedRunId,
        resume,
      } = await chatParamsFromRequestBody(input);

      const stream = chat({
        adapter: createChatAdapter(),
        messages,
        threadId,
        runId: parsedRunId ?? runId,
        resume,
        abortController: controller,
      });

      for await (const chunk of stream) {
        if (controller.signal.aborted) break;
        send(event.sender, { runId, type: "chunk", chunk });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        send(event.sender, {
          runId,
          type: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    } finally {
      activeRuns.delete(key);
      send(event.sender, { runId, type: "done" });
    }
  })();
});

ipcMain.on("openbook:ai:abort", (event, value: unknown) => {
  if (typeof value !== "string") return;
  activeRuns.get(`${event.sender.id}:${value}`)?.abort();
});

/* This part is added to prevent any potential startup race that results in a blank window. */
const DEV_LOAD_RETRY_MS = 500;
const DEV_LOAD_MAX_ATTEMPTS = 60;

/** Electron can start before the Vite dev server is listening; retry until it is. */
const loadDevUrl = async (win: BrowserWindow, url: string) => {
  for (let attempt = 1; attempt <= DEV_LOAD_MAX_ATTEMPTS; attempt++) {
    if (win.isDestroyed()) return;

    try {
      await win.loadURL(url);
      return;
    } catch {
      if (win.isDestroyed() || attempt === DEV_LOAD_MAX_ATTEMPTS) {
        console.error(`Failed to load ${url}`);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, DEV_LOAD_RETRY_MS));
    }
  }
};

const createWindow = () => {
  const win = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      preload: path.join(currentDir, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev()) {
    const port = process.env.ELECTRON_DEV_PORT || 5173;
    void loadDevUrl(win, `http://localhost:${port}`);
  } else {
    win.loadFile(path.join(process.resourcesPath, "web", "index.html"));
  }
};

app.whenReady().then(createWindow);
