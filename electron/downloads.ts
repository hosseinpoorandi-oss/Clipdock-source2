import { BrowserWindow, dialog } from "electron";
import { ChildProcess, spawn } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { DownloadProgress, DownloadRequest, StartResult } from "../shared/types";
import { resolveTools } from "./binaries";
import { addHistory, getSettings } from "./store";
import { assertHttpUrl, friendlyError } from "./ytdlp";

const running = new Map<string, { proc: ChildProcess; canceled: boolean }>();

const PROGRESS_TEMPLATE =
  "download:PROG|%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|" +
  "%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|%(info.format_id)s";

const safeName = (s: string) =>
  s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 120) || "video";

const num = (v: string | undefined) => {
  const n = Number(v);
  return v && v !== "NA" && Number.isFinite(n) ? n : null;
};

function killTree(proc: ChildProcess) {
  if (!proc.pid) return;
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { windowsHide: true });
  else proc.kill("SIGTERM");
}

/** Removes partial files (.part, .ytdl, unmerged .fNNN streams) left behind by a canceled job. */
function cleanup(base: string) {
  const dir = path.dirname(base);
  const stem = path.basename(base);
  try {
    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith(stem) && /(\.part|\.ytdl|\.temp\.\w+)$|\.f[\w-]+\.\w+(\.part)?$/.test(f)) {
        fs.rmSync(path.join(dir, f), { force: true });
      }
    }
  } catch { /* ignore */ }
}

export async function startDownload(win: BrowserWindow, req: DownloadRequest): Promise<StartResult> {
  const settings = getSettings();
  const url = assertHttpUrl(req.url);
  const tools = await resolveTools(settings);
  if (!tools.ytdlp.found || !tools.ytdlp.path) throw new Error("yt-dlp wasn’t found. Open Settings to locate or install it.");
  const { option } = req;
  const needsFfmpeg = req.mode === "audio-only" || option.formatSelector.includes("+") || !!option.stripAudio;
  if (needsFfmpeg && !tools.ffmpeg.found) {
    throw new Error("FFmpeg is required for this download but wasn’t found. Open Settings to locate or install it.");
  }

  // 1. Native "Save as" dialog
  const ext = req.mode === "audio-only" ? req.audioFormat : option.ext;
  const suggested = `${safeName(req.title)} (${option.label.replace(/\s+/g, "")}).${ext}`;
  const picked = await dialog.showSaveDialog(win, {
    title: "Choose where to save",
    buttonLabel: "Download",
    defaultPath: path.join(settings.downloadDir, suggested),
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  });
  if (picked.canceled || !picked.filePath) return { canceled: true };
  const target = picked.filePath;
  const base = target.toLowerCase().endsWith(`.${ext}`) ? target.slice(0, -(ext.length + 1)) : target;

  // 2. Build yt-dlp arguments
  const args = [
    "--no-playlist", "--newline", "--no-colors", "--no-warnings", "--no-mtime", "--progress",
    "--encoding", "utf-8", "--concurrent-fragments", "4", "--retries", "10",
    "--force-overwrites", "--embed-metadata",
    "-f", option.formatSelector,
    "-o", `${base.replace(/%/g, "%%")}.%(ext)s`,
    "--progress-template", PROGRESS_TEMPLATE,
    "--print", "after_move:FILE|%(filepath)s", "--no-simulate",
  ];
  if (tools.ffmpeg.found && tools.ffmpeg.source !== "system" && tools.ffmpeg.path) args.push("--ffmpeg-location", tools.ffmpeg.path);
  if (req.mode === "audio-only") {
    args.push("-x", "--audio-format", req.audioFormat);
    if (req.audioFormat === "mp3" && option.abr) args.push("--audio-quality", `${Math.min(320, Math.max(64, option.abr))}K`);
  } else if (option.formatSelector.includes("+")) {
    args.push("--merge-output-format", option.ext);
  }
  if (option.stripAudio) args.push("--remux-video", option.ext, "--postprocessor-args", "VideoRemuxer:-an");
  args.push("--", url);

  // 3. Run + parse progress
  const id = crypto.randomUUID();
  const state: DownloadProgress = {
    id, title: req.title, thumbnail: req.thumbnail, mode: req.mode, qualityLabel: option.label,
    status: "starting", percent: 0, downloadedBytes: 0, totalBytes: option.sizeBytes, speed: null, eta: null,
  };
  let lastSent = 0;
  const push = (patch: Partial<DownloadProgress>, force = false) => {
    Object.assign(state, patch);
    const now = Date.now();
    if (!force && now - lastSent < 100) return;
    lastSent = now;
    if (!win.isDestroyed()) win.webContents.send("download:progress", { ...state });
  };

  const proc = spawn(tools.ytdlp.path, args, { windowsHide: true });
  running.set(id, { proc, canceled: false });
  push({}, true);

  const streams = new Map<string, { dl: number; total: number }>();
  const finished = new Set<string>();
  const expected = option.formatSelector.split("+").length;
  let finalPath: string | undefined;
  let errTail = "";

  const onLine = (line: string) => {
    if (line.startsWith("PROG|")) {
      const [, status, dl, tb, te, sp, eta, fid] = line.split("|");
      const key = fid && fid !== "NA" ? fid : "main";
      const s = streams.get(key) ?? { dl: 0, total: 0 };
      s.dl = num(dl) ?? s.dl;
      s.total = num(tb) ?? num(te) ?? s.total;
      streams.set(key, s);
      if (status === "finished") finished.add(key);

      let downloaded = 0, known = 0;
      streams.forEach((v) => { downloaded += v.dl; known += v.total; });
      const total = streams.size >= expected && known ? known : Math.max(option.sizeBytes ?? 0, known) || null;
      const speed = num(sp);
      const remaining = total && speed ? Math.max(0, (total - downloaded) / speed) : num(eta);

      if (finished.size >= expected) {
        push({ status: "processing", percent: 100, downloadedBytes: downloaded, totalBytes: total ?? downloaded, speed: null, eta: null }, true);
      } else {
        push({
          status: "downloading", downloadedBytes: downloaded, totalBytes: total, speed, eta: remaining,
          percent: total ? Math.min(99.5, (downloaded / total) * 100) : 0,
        });
      }
    } else if (line.startsWith("FILE|")) {
      finalPath = line.slice(5).trim();
    }
  };

  const reader = (chunk: Buffer, keep: { buf: string }, isErr: boolean) => {
    keep.buf += chunk.toString("utf8");
    const lines = keep.buf.split(/\r?\n/);
    keep.buf = lines.pop() ?? "";
    for (const l of lines) {
      if (isErr) errTail = (errTail + "\n" + l).slice(-4000);
      onLine(l);
    }
  };
  const outBuf = { buf: "" }, errBuf = { buf: "" };
  proc.stdout?.on("data", (c: Buffer) => reader(c, outBuf, false));
  proc.stderr?.on("data", (c: Buffer) => reader(c, errBuf, true));

  proc.on("error", (e) => {
    running.delete(id);
    push({ status: "error", error: `Couldn’t start yt-dlp: ${e.message}` }, true);
  });

  proc.on("close", (code) => {
    const entry = running.get(id);
    running.delete(id);
    if (entry?.canceled) {
      cleanup(base);
      return push({ status: "canceled", speed: null, eta: null }, true);
    }
    if (code === 0) {
      const guess = `${base}.${ext}`;
      const filePath = finalPath && fs.existsSync(finalPath) ? finalPath : fs.existsSync(guess) ? guess : finalPath ?? guess;
      let size: number | null = null;
      try { size = fs.statSync(filePath).size; } catch { /* keep null */ }
      push({ status: "completed", percent: 100, filePath, downloadedBytes: size ?? state.downloadedBytes, totalBytes: size ?? state.totalBytes, speed: null, eta: 0 }, true);
      addHistory({
        id, title: req.title, thumbnail: req.thumbnail, url, mode: req.mode, quality: option.label,
        sizeBytes: size, date: new Date().toISOString(), status: "completed", filePath,
      });
    } else {
      cleanup(base);
      const message = friendlyError(errTail);
      push({ status: "error", error: message, speed: null, eta: null }, true);
      addHistory({
        id, title: req.title, thumbnail: req.thumbnail, url, mode: req.mode, quality: option.label,
        sizeBytes: null, date: new Date().toISOString(), status: "error", error: message,
      });
    }
  });

  return { canceled: false, id };
}

export function cancelDownload(id: string) {
  const job = running.get(id);
  if (!job) return;
  job.canceled = true;
  killTree(job.proc);
}

export function cancelAll() {
  for (const id of [...running.keys()]) cancelDownload(id);
}
