import { app, BrowserWindow } from "electron";
import path from "path";
import { isDev } from "./utils.js";

const createWindow = () => {
  const win = new BrowserWindow({
    width: 800,
    height: 600
  })

  if (isDev()) {
    win.loadURL("http://localhost:3001");
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

app.whenReady().then(() => {
  createWindow()
})