import { BrowserWindow, app, dialog, shell } from "electron";
import fs from "fs";
import path from "path";
import { cancelAll } from "./downloads";
import { cancelAllFiles, registerIpc } from "./ipc";

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
let win: BrowserWindow | null = null;

/** Appends to %APPDATA%/Clipdock/clipdock.log so startup problems can be diagnosed. */
function log(...parts: unknown[]) {
  const line = `[${new Date().toISOString()}] ${parts.map(String).join(" ")}\n`;
  console.log(line.trim());
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.appendFileSync(path.join(app.getPath("userData"), "clipdock.log"), line);
  } catch { /* logging must never crash the app */ }
}

process.on("uncaughtException", (err) => {
  log("uncaughtException", err.stack ?? err);
  dialog.showErrorBox("Clipdock hit an unexpected error", String(err.stack ?? err));
});

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 980,
    minHeight: 640,
    show: false,
    title: "Clipdock",
    backgroundColor: "#0A0D1A",
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#0A0D1A", symbolColor: "#C9CCE0", height: 40 },
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Show on ready, but never stay invisible: fall back after 4 s even if loading failed.
  win.once("ready-to-show", () => win?.show());
  setTimeout(() => win && !win.isDestroyed() && !win.isVisible() && win.show(), 4000);

  win.webContents.on("did-fail-load", (_e, code, desc, url) => {
    log("did-fail-load", code, desc, url);
    win?.show();
    dialog.showErrorBox("Clipdock couldn’t load its interface", `${desc} (${code})\n${url}`);
  });
  win.webContents.on("render-process-gone", (_e, d) => log("render-process-gone", d.reason));
  win.webContents.on("console-message", (_e, level, msg) => level >= 2 && log("renderer:", msg));
  win.webContents.on("preload-error", (_e, p, err) => log("preload-error", p, err.stack ?? err));
  // Ctrl+Shift+I opens DevTools in the installed app, handy for support.
  win.webContents.on("before-input-event", (_e, i) => {
    if (i.control && i.shift && i.key.toLowerCase() === "i") win?.webContents.toggleDevTools();
  });
  win.setMenuBarVisibility(false);

  // The renderer must never navigate away or spawn windows; external links go through the OS browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!DEV_URL || !url.startsWith(DEV_URL)) e.preventDefault();
  });

  if (DEV_URL) win.loadURL(DEV_URL);
  else {
    const index = path.join(__dirname, "../../dist/index.html");
    log("loading", index, "exists:", fs.existsSync(index));
    win.loadFile(index).catch((e) => log("loadFile rejected", e));
  }

  win.on("closed", () => (win = null));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show(); // also reveals a window that was never shown
      win.focus();
    }
  });
  app.whenReady().then(() => {
    app.setAppUserModelId("ir.seoirani.clipdock");
    registerIpc(() => win as BrowserWindow);
    createWindow();
    app.on("activate", () => BrowserWindow.getAllWindows().length === 0 && createWindow());
  });
  app.on("before-quit", () => { cancelAll(); cancelAllFiles(); });
  app.on("window-all-closed", () => process.platform !== "darwin" && app.quit());
}
