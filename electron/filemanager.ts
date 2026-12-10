import { net } from "electron";
import crypto from "crypto";
import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import type { FileProbe, FileProgress, FileStatus, HistoryItem } from "../shared/types";
import { assertHttpUrl } from "./ytdlp";

const MIN_SEGMENT = 1024 * 1024; // never split into pieces smaller than 1 MB
const MAX_RETRIES = 5;

interface Segment { start: number; end: number; pos: number } // end is inclusive; Infinity = unknown length

interface Job {
  id: string;
  url: string;
  fileName: string;
  filePath: string;
  status: FileStatus;
  total: number | null;
  resumable: boolean;
  connections: number;
  segments: Segment[];
  downloaded: number;
  handle: fsp.FileHandle | null;
  aborts: Set<AbortController>;
  stop: "pause" | "cancel" | null;
  run: Promise<void> | null;
  samples: { t: number; b: number }[];
  error?: string;
  lastEmit: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isActive = (s: FileStatus) => s === "connecting" || s === "downloading";

const TYPE_EXT: Record<string, string> = {
  "application/zip": ".zip", "application/pdf": ".pdf", "video/mp4": ".mp4", "audio/mpeg": ".mp3",
  "image/jpeg": ".jpg", "image/png": ".png", "application/x-7z-compressed": ".7z", "application/gzip": ".gz",
};

export function sanitizeFileName(name: string): string {
  const clean = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 200);
  return /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(clean) ? `_${clean}` : clean || "download";
}

/** Returns a path that doesn't exist yet: file.zip → file (1).zip → file (2).zip */
export function uniquePath(dir: string, name: string): string {
  const { name: stem, ext } = path.parse(name);
  let candidate = path.join(dir, name);
  for (let i = 1; fs.existsSync(candidate); i++) candidate = path.join(dir, `${stem} (${i})${ext}`);
  return candidate;
}

interface Head { status: number; headers: Record<string, string>; finalUrl: string }

/**
 * Reads only the response headers (never the body) and reports the URL we ended up at.
 * net.fetch hides the final URL after redirects, so the probe uses net.request instead.
 */
function head(url: string, range: boolean, timeoutMs = 20_000): Promise<Head> {
  return new Promise((resolve, reject) => {
    const req = net.request({ url, method: "GET", redirect: "manual" });
    if (range) req.setHeader("Range", "bytes=0-0");
    let finalUrl = url;
    let hops = 0;
    const fail = (e: Error) => { clearTimeout(timer); try { req.abort(); } catch { /* already done */ } reject(e); };
    const timer = setTimeout(() => fail(new Error("timeout")), timeoutMs);
    req.on("redirect", (_status, _method, redirectUrl) => {
      if (++hops > 10) return fail(new Error("Too many redirects"));
      if (!/^https?:\/\//i.test(redirectUrl)) return fail(new Error("Blocked a redirect to a non-web address"));
      finalUrl = redirectUrl;
      req.followRedirect();
    });
    req.on("response", (res) => {
      clearTimeout(timer);
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.headers)) headers[k.toLowerCase()] = Array.isArray(v) ? v[0] : String(v);
      resolve({ status: res.statusCode, headers, finalUrl });
      try { req.abort(); } catch { /* ignore */ }
    });
    req.on("error", (e) => { clearTimeout(timer); reject(e); });
    req.end();
  });
}

function fileNameFrom(h: Head): string {
  const finalUrl = h.finalUrl;
  const cd = h.headers["content-disposition"] ?? null;
  if (cd) {
    const star = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(cd);
    if (star) { try { return decodeURIComponent(star[2].trim().replace(/^"|"$/g, "")); } catch { /* fall through */ } }
    const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(cd);
    if (plain) return plain[1].trim();
  }
  let base = "";
  try { base = decodeURIComponent(path.posix.basename(new URL(finalUrl).pathname)); } catch { /* ignore */ }
  base = base || "download";
  if (!path.extname(base)) {
    const type = (h.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    base += TYPE_EXT[type] ?? "";
  }
  return base;
}

export class FileManager {
  private jobs = new Map<string, Job>();

  constructor(
    private send: (p: FileProgress) => void,
    private onDone: (item: HistoryItem) => void,
    private maxConcurrent: () => number,
  ) {}

  // ---------- probing ----------
  async probe(rawUrl: string): Promise<FileProbe> {
    const url = assertHttpUrl(rawUrl);
    let h: Head;
    try {
      h = await head(url, true);
      if (h.status >= 400) h = await head(url, false); // some servers reject Range or odd methods
    } catch {
      throw new Error("Couldn’t reach that address. Check the link and your internet connection.");
    }
    if (h.status >= 400) throw new Error(`The server answered with HTTP ${h.status}. The link may have expired or need a sign-in.`);

    let sizeBytes: number | null = null;
    let resumable = false;
    if (h.status === 206) {
      const total = Number(/\/(\d+)\s*$/.exec(h.headers["content-range"] ?? "")?.[1]);
      if (Number.isFinite(total) && total > 0) { sizeBytes = total; resumable = true; }
    } else {
      const len = Number(h.headers["content-length"]);
      sizeBytes = Number.isFinite(len) && len > 0 ? len : null;
    }
    const contentType = h.headers["content-type"]?.split(";")[0].trim().toLowerCase() ?? null;
    return {
      url, fileName: sanitizeFileName(fileNameFrom(h)), sizeBytes, resumable, contentType,
      isWebPage: contentType === "text/html",
    };
  }

  // ---------- public controls ----------
  add(o: { url: string; fileName: string; filePath: string; sizeBytes: number | null; resumable: boolean; connections: number }): string {
    const job: Job = {
      id: crypto.randomUUID(), url: assertHttpUrl(o.url), fileName: path.basename(o.filePath), filePath: o.filePath,
      status: "queued", total: o.sizeBytes, resumable: o.resumable && !!o.sizeBytes,
      connections: Math.max(1, Math.min(16, o.connections)), segments: [], downloaded: 0, handle: null,
      aborts: new Set(), stop: null, run: null, samples: [], lastEmit: 0,
    };
    this.jobs.set(job.id, job);
    this.emit(job, true);
    this.pump();
    return job.id;
  }

  pause(id: string) {
    const job = this.jobs.get(id);
    if (!job || !job.resumable) return;
    if (isActive(job.status)) { job.stop = "pause"; job.aborts.forEach((a) => a.abort()); }
    if (isActive(job.status) || job.status === "queued") { job.status = "paused"; job.samples = []; this.emit(job, true); this.pump(); }
  }

  async resume(id: string) {
    const job = this.jobs.get(id);
    if (!job || !(job.status === "paused" || job.status === "error")) return;
    await job.run?.catch(() => {}); // let the previous run finish unwinding
    if (!job.resumable) { job.segments = []; job.downloaded = 0; } // can't continue mid-file: start over
    job.error = undefined; job.status = "queued"; job.stop = null;
    this.emit(job, true);
    this.pump();
  }

  cancel(id: string) {
    const job = this.jobs.get(id);
    if (!job || job.status === "completed" || job.status === "canceled") return;
    const wasActive = isActive(job.status);
    job.stop = "cancel"; job.status = "canceled";
    job.aborts.forEach((a) => a.abort());
    this.emit(job, true);
    if (!wasActive) void fsp.rm(job.filePath, { force: true }).catch(() => {});
    this.pump();
  }

  /** Stops everything and removes partial files (used when the app quits). */
  cancelAll() {
    for (const job of this.jobs.values()) {
      if (job.status === "completed" || job.status === "canceled") continue;
      job.stop = "cancel"; job.status = "canceled";
      job.aborts.forEach((a) => a.abort());
      try { fs.rmSync(job.filePath, { force: true }); } catch { /* best effort */ }
    }
  }

  // ---------- scheduling ----------
  private pump() {
    const running = [...this.jobs.values()].filter((j) => isActive(j.status)).length;
    let free = Math.max(1, this.maxConcurrent()) - running;
    for (const job of this.jobs.values()) {
      if (free <= 0) break;
      if (job.status === "queued") { free--; job.run = this.execute(job); }
    }
  }

  private plan(job: Job): Segment[] {
    const total = job.total;
    if (job.resumable && total && job.connections > 1 && total >= 2 * MIN_SEGMENT) {
      const n = Math.min(job.connections, Math.floor(total / MIN_SEGMENT));
      const size = Math.ceil(total / n);
      return Array.from({ length: n }, (_, i) => {
        const start = i * size;
        return { start, end: Math.min(total - 1, start + size - 1), pos: start };
      });
    }
    return [{ start: 0, end: total ? total - 1 : Infinity, pos: 0 }];
  }

  // ---------- the download itself ----------
  private async execute(job: Job): Promise<void> {
    job.status = "connecting"; job.stop = null; job.samples = [];
    this.emit(job, true);
    let failure: Error | null = null;
    try {
      await fsp.mkdir(path.dirname(job.filePath), { recursive: true });
      const resuming = job.segments.length > 0 && fs.existsSync(job.filePath);
      if (!resuming) { job.segments = this.plan(job); job.downloaded = 0; }
      job.handle = await fsp.open(job.filePath, resuming ? "r+" : "w+");
      if (!resuming && job.total) await job.handle.truncate(job.total);

      job.status = "downloading";
      this.emit(job, true);
      const results = await Promise.allSettled(
        job.segments.filter((s) => s.pos <= s.end).map(async (seg) => {
          try { await this.runSegment(job, seg); }
          catch (e) { if (!job.stop) { job.stop = "pause"; job.aborts.forEach((a) => a.abort()); } throw e; }
        }),
      );
      const rejected = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (rejected) failure = rejected.reason instanceof Error ? rejected.reason : new Error(String(rejected.reason));
    } catch (e) {
      failure = e instanceof Error ? e : new Error(String(e));
    }

    await job.handle?.close().catch(() => {});
    job.handle = null;

    // pause()/cancel() may have changed the status while we were awaiting, so read it fresh.
    const now = (): FileStatus => job.status;
    if (now() === "canceled") { await fsp.rm(job.filePath, { force: true }).catch(() => {}); }
    else if (now() === "paused") { /* state already set by pause() */ }
    else if (failure) {
      job.status = "error";
      job.error = /ENOSPC/.test(failure.message) ? "The disk is full." : failure.message;
      this.emit(job, true);
    } else {
      if (!job.total) job.total = job.downloaded;
      job.status = "completed";
      this.emit(job, true);
      this.onDone({
        id: job.id, title: job.fileName, thumbnail: null, url: job.url, mode: "file",
        quality: (path.extname(job.fileName).slice(1) || "file").toUpperCase(),
        sizeBytes: job.downloaded, date: new Date().toISOString(), status: "completed", filePath: job.filePath,
      });
    }
    this.pump();
  }

  private async runSegment(job: Job, seg: Segment) {
    for (let attempt = 0; ; attempt++) {
      try { return await this.streamSegment(job, seg); }
      catch (e) {
        if (job.stop) return;
        if (!job.resumable || attempt >= MAX_RETRIES) throw e;
        await sleep(Math.min(8000, 500 * 2 ** attempt)); // back off, then continue from seg.pos
        if (job.stop) return;
      }
    }
  }

  private async streamSegment(job: Job, seg: Segment) {
    const ac = new AbortController();
    job.aborts.add(ac);
    try {
      const headers: Record<string, string> = {};
      if (job.resumable) headers.Range = `bytes=${seg.pos}-${Number.isFinite(seg.end) ? seg.end : ""}`;
      const res = await net.fetch(job.url, { headers, signal: ac.signal });
      if (job.resumable ? res.status !== 206 : !res.ok) throw new Error(`The server answered with HTTP ${res.status}.`);
      if (!res.body) throw new Error("The server sent an empty response.");

      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const room = seg.end - seg.pos + 1;
        const chunk = value.length > room ? value.subarray(0, room) : value;
        await job.handle!.write(chunk, 0, chunk.length, seg.pos);
        seg.pos += chunk.length;
        job.downloaded += chunk.length;
        this.sample(job);
        this.emit(job);
        if (seg.pos > seg.end) { await reader.cancel().catch(() => {}); break; }
      }
      if (Number.isFinite(seg.end) && seg.pos <= seg.end) throw new Error("The connection closed before the file finished.");
    } finally {
      job.aborts.delete(ac);
    }
  }

  // ---------- progress ----------
  private sample(job: Job) {
    const now = Date.now();
    job.samples.push({ t: now, b: job.downloaded });
    while (job.samples.length > 1 && now - job.samples[0].t > 3000) job.samples.shift();
  }

  private emit(job: Job, force = false) {
    const now = Date.now();
    if (!force && now - job.lastEmit < 150) return;
    job.lastEmit = now;
    const first = job.samples[0], last = job.samples[job.samples.length - 1];
    const speed = job.status === "downloading" && first && last && last.t > first.t ? ((last.b - first.b) / (last.t - first.t)) * 1000 : null;
    const total = job.total;
    this.send({
      id: job.id, url: job.url, fileName: job.fileName, status: job.status,
      percent: job.status === "completed" ? 100 : total ? Math.min(99.9, (job.downloaded / total) * 100) : 0,
      downloadedBytes: job.downloaded, totalBytes: total, speed,
      eta: total && speed ? Math.max(0, (total - job.downloaded) / speed) : null,
      connections: job.segments.length || job.connections, resumable: job.resumable,
      filePath: job.filePath, error: job.error,
    });
  }
}

