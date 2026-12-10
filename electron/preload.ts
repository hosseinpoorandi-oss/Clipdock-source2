import { contextBridge, ipcRenderer } from "electron";
import type { DesktopApi } from "../shared/api";
import type { DownloadProgress, FileProgress } from "../shared/types";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const r = (await ipcRenderer.invoke(channel, ...args)) as Result<T>;
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

const api: DesktopApi = {
  info: { fetch: (url) => call("info:fetch", url) },
  download: {
    start: (req) => call("download:start", req),
    cancel: (id) => call("download:cancel", id),
    onProgress: (cb) => {
      const listener = (_e: unknown, p: DownloadProgress) => cb(p);
      ipcRenderer.on("download:progress", listener);
      return () => ipcRenderer.removeListener("download:progress", listener);
    },
  },
  files: {
    probe: (url) => call("file:probe", url),
    add: (req) => call("file:add", req),
    pause: (id) => call("file:pause", id),
    resume: (id) => call("file:resume", id),
    cancel: (id) => call("file:cancel", id),
    onProgress: (cb) => {
      const listener = (_e: unknown, p: FileProgress) => cb(p);
      ipcRenderer.on("file:progress", listener);
      return () => ipcRenderer.removeListener("file:progress", listener);
    },
  },
  history: {
    list: () => call("history:list"),
    remove: (id) => call("history:remove", id),
    clear: () => call("history:clear"),
  },
  settings: {
    get: () => call("settings:get"),
    set: (patch) => call("settings:set", patch),
    chooseFolder: () => call("settings:chooseFolder"),
    chooseFile: (title) => call("settings:chooseFile", title),
  },
  tools: {
    check: () => call("tools:check"),
    updateYtDlp: () => call("tools:updateYtDlp"),
  },
  shell: {
    showInFolder: (p) => call("shell:showInFolder", p),
    openPath: (p) => call("shell:openPath", p),
    openExternal: (url) => call("shell:openExternal", url),
  },
  app: { version: () => call("app:version") },
};

contextBridge.exposeInMainWorld("api", api);
