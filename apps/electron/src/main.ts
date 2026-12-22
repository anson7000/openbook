import { app, BrowserWindow } from "electron";
import path from "path";
import { isDev } from "./utils.js";

const createWindow = () => {
  const win = new BrowserWindow({
    width: 800,
    height: 600,
  });

  if (isDev()) {
    const port = process.env.ELECTRON_DEV_PORT || 5173;
    const devUrl = "http://localhost:" + port;
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(process.resourcesPath, "web", "index.html"));
  }
};

app.whenReady().then(() => {
  createWindow();
});
