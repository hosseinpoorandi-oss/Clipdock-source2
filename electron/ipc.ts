import { BrowserWindow, app, dialog, ipcMain, shell } from "electron";
import path from "path";
import type { DownloadRequest, FileAddRequest, Settings } from "../shared/types";
import { resolveTools, updateYtDlp } from "./binaries";
import { cancelDownload, startDownload } from "./downloads";
import { FileManager, sanitizeFileName, uniquePath } from "./filemanager";
import { addHistory, clearHistory, getHistory, getSettings, removeHistory, setSettings } from "./store";
import { fetchInfo } from "./ytdlp";

/** Every handler resolves to { ok, data } | { ok, error } so the renderer gets clean error messages. */
function handle<A extends unknown[], T>(channel: string, fn: (...args: A) => Promise<T> | T) {
  ipcMain.handle(channel, async (_e, ...args) => {
    try {
      return { ok: true, data: await fn(...(args as A)) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}

let files: FileManager | null = null;
export const cancelAllFiles = () => files?.cancelAll();

export function registerIpc(getWindow: () => BrowserWindow) {
  files = new FileManager(
    (p) => { const w = getWindow(); if (w && !w.isDestroyed()) w.webContents.send("file:progress", p); },
    addHistory,
    () => getSettings().maxConcurrent,
  );
  const fm = files;

  handle("info:fetch", (url: string) => fetchInfo(url, getSettings()));

  handle("download:start", (req: DownloadRequest) => startDownload(getWindow(), req));
  handle("download:cancel", (id: string) => cancelDownload(id));

  handle("file:probe", (url: string) => fm.probe(url));
  handle("file:add", async (req: FileAddRequest) => {
    const settings = getSettings();
    const name = sanitizeFileName(req.fileName);
    let filePath: string;
    if (req.ask) {
      const ext = path.extname(name).slice(1);
      const r = await dialog.showSaveDialog(getWindow(), {
        title: "Choose where to save",
        buttonLabel: "Download",
        defaultPath: path.join(settings.downloadDir, name),
        filters: [...(ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : []), { name: "All files", extensions: ["*"] }],
      });
      if (r.canceled || !r.filePath) return { canceled: true as const };
      filePath = r.filePath;
    } else {
      filePath = uniquePath(settings.downloadDir, name);
    }
    const id = fm.add({ url: req.url, fileName: name, filePath, sizeBytes: req.sizeBytes, resumable: req.resumable, connections: req.connections });
    return { canceled: false as const, id };
  });
  handle("file:pause", (id: string) => fm.pause(id));
  handle("file:resume", (id: string) => fm.resume(id));
  handle("file:cancel", (id: string) => fm.cancel(id));

  handle("history:list", () => getHistory());
  handle("history:remove", (id: string) => removeHistory(id));
  handle("history:clear", () => clearHistory());

  handle("settings:get", () => getSettings());
  handle("settings:set", (patch: Partial<Settings>) => setSettings(patch));
  handle("settings:chooseFolder", async () => {
    const r = await dialog.showOpenDialog(getWindow(), {
      title: "Choose the default download folder",
      defaultPath: getSettings().downloadDir,
      properties: ["openDirectory", "createDirectory"],
    });
    return r.canceled ? null : r.filePaths[0];
  });
  handle("settings:chooseFile", async (title: string) => {
    const r = await dialog.showOpenDialog(getWindow(), {
      title,
      properties: ["openFile"],
      filters: process.platform === "win32" ? [{ name: "Executable", extensions: ["exe"] }] : [],
    });
    return r.canceled ? null : r.filePaths[0];
  });

  handle("tools:check", () => resolveTools(getSettings()));
  handle("tools:updateYtDlp", async () => {
    await updateYtDlp();
    return resolveTools(getSettings());
  });

  handle("shell:showInFolder", (p: string) => shell.showItemInFolder(p));
  handle("shell:openPath", async (p: string) => {
    const err = await shell.openPath(p);
    if (err) throw new Error("That file couldn’t be opened. It may have been moved or deleted.");
  });
  handle("shell:openExternal", (url: string) => {
    if (!/^https:\/\//i.test(url)) throw new Error("Blocked a non-https link.");
    return shell.openExternal(url);
  });

  handle("app:version", () => app.getVersion());
}
