// Types shared by the Electron main process and the React renderer (type-only: erased at build time).

export type DownloadMode = "video-audio" | "video-only" | "audio-only";
export type AudioFormat = "mp3" | "m4a" | "opus";
export type QualityPreference = "best" | "2160" | "1440" | "1080" | "720" | "480" | "360";

export interface QualityOption {
  id: string;
  /** "1080p60", "128 kbps" */
  label: string;
  /** "MP4, H.264" */
  detail: string;
  sizeBytes: number | null;
  /** true when the size is an estimate rather than an exact value reported by the site */
  approximate: boolean;
  /** yt-dlp -f expression, e.g. "137+140" */
  formatSelector: string;
  /** container of the finished file (video modes) */
  ext: string;
  height?: number;
  abr?: number;
  /** progressive-only sites: remux without the audio track */
  stripAudio?: boolean;
}

export interface VideoInfo {
  url: string;
  title: string;
  thumbnail: string | null;
  duration: number | null;
  channel: string | null;
  source: string;
  options: Record<DownloadMode, QualityOption[]>;
}

export interface DownloadRequest {
  url: string;
  title: string;
  thumbnail: string | null;
  channel: string | null;
  mode: DownloadMode;
  option: QualityOption;
  audioFormat: AudioFormat;
}

export type DownloadStatus = "starting" | "downloading" | "processing" | "completed" | "error" | "canceled";

export interface DownloadProgress {
  id: string;
  title: string;
  thumbnail: string | null;
  mode: DownloadMode;
  qualityLabel: string;
  status: DownloadStatus;
  percent: number;
  downloadedBytes: number;
  totalBytes: number | null;
  speed: number | null;
  eta: number | null;
  filePath?: string;
  error?: string;
}

export interface HistoryItem {
  id: string;
  title: string;
  thumbnail: string | null;
  url: string;
  mode: DownloadMode | "file";
  quality: string;
  sizeBytes: number | null;
  date: string;
  status: "completed" | "error";
  filePath?: string;
  error?: string;
}

export interface Settings {
  downloadDir: string;
  defaultMode: DownloadMode;
  defaultQuality: QualityPreference;
  audioFormat: AudioFormat;
  /** optional custom location of the yt-dlp executable */
  ytdlpPath: string;
  /** optional custom location of ffmpeg (file or folder) */
  ffmpegPath: string;
  /** Download Manager: parallel connections per file */
  connections: number;
  /** Download Manager: files downloading at the same time */
  maxConcurrent: number;
}

export interface ToolInfo {
  found: boolean;
  path?: string;
  version?: string;
  source?: "custom" | "managed" | "bundled" | "system";
}

export interface ToolStatus {
  ytdlp: ToolInfo;
  ffmpeg: ToolInfo;
}

export type StartResult = { canceled: true } | { canceled: false; id: string };

// ---------- Download Manager (direct file downloads) ----------

export interface FileProbe {
  url: string;
  fileName: string;
  sizeBytes: number | null;
  /** server honours Range requests, so multi-connection and pause/resume work */
  resumable: boolean;
  contentType: string | null;
  /** the link returned an HTML page rather than a file */
  isWebPage: boolean;
}

export type FileStatus = "queued" | "connecting" | "downloading" | "paused" | "completed" | "error" | "canceled";

export interface FileProgress {
  id: string;
  url: string;
  fileName: string;
  status: FileStatus;
  percent: number;
  downloadedBytes: number;
  totalBytes: number | null;
  speed: number | null;
  eta: number | null;
  connections: number;
  resumable: boolean;
  filePath: string;
  error?: string;
}

export interface FileAddRequest {
  url: string;
  fileName: string;
  sizeBytes: number | null;
  resumable: boolean;
  connections: number;
  /** true: show the native Save dialog; false: save straight into the default folder */
  ask: boolean;
}
