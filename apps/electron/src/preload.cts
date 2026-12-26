import { contextBridge, ipcRenderer } from "electron";
import type { ChatEvent, StartRequest } from "@openbook/types";

contextBridge.exposeInMainWorld("aiChatAPI", {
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
