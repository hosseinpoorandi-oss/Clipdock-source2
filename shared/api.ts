import type {
  DownloadProgress, DownloadRequest, FileAddRequest, FileProbe, FileProgress, HistoryItem, Settings, StartResult, ToolStatus, VideoInfo,
} from "./types";

/** The API surface exposed to the renderer as `window.api` (see electron/preload.ts). */
export interface DesktopApi {
  info: { fetch(url: string): Promise<VideoInfo> };
  download: {
    start(req: DownloadRequest): Promise<StartResult>;
    cancel(id: string): Promise<void>;
    onProgress(cb: (p: DownloadProgress) => void): () => void;
  };
  files: {
    probe(url: string): Promise<FileProbe>;
    add(req: FileAddRequest): Promise<StartResult>;
    pause(id: string): Promise<void>;
    resume(id: string): Promise<void>;
    cancel(id: string): Promise<void>;
    onProgress(cb: (p: FileProgress) => void): () => void;
  };
  history: {
    list(): Promise<HistoryItem[]>;
    remove(id: string): Promise<HistoryItem[]>;
    clear(): Promise<void>;
  };
  settings: {
    get(): Promise<Settings>;
    set(patch: Partial<Settings>): Promise<Settings>;
    chooseFolder(): Promise<string | null>;
    chooseFile(title: string): Promise<string | null>;
  };
  tools: {
    check(): Promise<ToolStatus>;
    updateYtDlp(): Promise<ToolStatus>;
  };
  shell: {
    showInFolder(path: string): Promise<void>;
    openPath(path: string): Promise<void>;
    openExternal(url: string): Promise<void>;
  };
  app: { version(): Promise<string> };
}
