import { contextBridge, ipcRenderer } from "electron";

type ChatEvent =
  | { runId: string; type: "chunk"; chunk: unknown }
  | { runId: string; type: "error"; message: string }
  | { runId: string; type: "done" };

type StartRequest = {
  runId: string;
  input: unknown;
};

contextBridge.exposeInMainWorld("aiChat", {
  start(request: StartRequest) {
    ipcRenderer.send("openbook:ai:run", request);
  },

  abort(runId: string) {
    ipcRenderer.send("openbook:ai:abort", runId);
  },

  onEvent(callback: (event: ChatEvent) => void) {
    const listener = (_event: Electron.IpcRendererEvent, value: ChatEvent) => {
      callback(value);
    };

    ipcRenderer.on("openbook:ai:event", listener);
    return () => ipcRenderer.removeListener("openbook:ai:event", listener);
  },
});