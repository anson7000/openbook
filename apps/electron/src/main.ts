import { app, BrowserWindow } from "electron";
import path from "path";
import { isDev } from "./utils.js";

async function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });

  if (isDev()) {
    await win.loadURL("http://localhost:6767");
  } else {
    await win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

app
  .whenReady()
  .then(() => void createWindow())
  .catch((err) => {
    console.error("App failed to start:", err);
    app.quit();
  });