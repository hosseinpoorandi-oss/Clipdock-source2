import { app, net } from "electron";
import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import type { Settings, ToolInfo, ToolStatus } from "../shared/types";

const EXE = process.platform === "win32" ? ".exe" : "";
const bundledDir = () =>
  app.isPackaged ? path.join(process.resourcesPath, "bin") : path.join(app.getAppPath(), "resources", "bin");
const managedDir = () => path.join(app.getPath("userData"), "bin");

type Name = "yt-dlp" | "ffmpeg";

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) =>
    execFile(cmd, args, { timeout: 10_000, windowsHide: true }, (err, stdout) =>
      err ? reject(err) : resolve(String(stdout).trim()),
    ),
  );
}

/**
 * Resolution order:
 *  1. a path the user picked in Settings
 *  2. yt-dlp only: the copy downloaded by the in-app updater (%APPDATA%/Clipdock/bin)
 *  3. the copy shipped inside the installer (resources/bin)
 *  4. whatever is on the system PATH
 */
async function probe(name: Name, custom: string): Promise<ToolInfo> {
  const candidates: { p: string; source: NonNullable<ToolInfo["source"]> }[] = [];
  if (custom) {
    const isDir = fs.existsSync(custom) && fs.statSync(custom).isDirectory();
    candidates.push({ p: isDir ? path.join(custom, name + EXE) : custom, source: "custom" });
  }
  if (name === "yt-dlp") candidates.push({ p: path.join(managedDir(), "yt-dlp" + EXE), source: "managed" });
  candidates.push({ p: path.join(bundledDir(), name + EXE), source: "bundled" });
  candidates.push({ p: name, source: "system" });

  for (const c of candidates) {
    if (c.source !== "system" && !fs.existsSync(c.p)) continue;
    try {
      const out = await run(c.p, name === "ffmpeg" ? ["-version"] : ["--version"]);
      const first = out.split(/\r?\n/)[0] ?? "";
      const version = name === "ffmpeg" ? (first.match(/version\s+(\S+)/)?.[1] ?? first) : first;
      return { found: true, path: c.p, version, source: c.source };
    } catch {
      /* try next candidate */
    }
  }
  return { found: false };
}

export async function resolveTools(settings: Settings): Promise<ToolStatus> {
  const [ytdlp, ffmpeg] = await Promise.all([probe("yt-dlp", settings.ytdlpPath), probe("ffmpeg", settings.ffmpegPath)]);
  return { ytdlp, ffmpeg };
}

/** Downloads the latest yt-dlp release into the user-writable folder (the install dir may be read-only). */
export async function updateYtDlp(): Promise<void> {
  const asset = process.platform === "win32" ? "yt-dlp.exe" : process.platform === "darwin" ? "yt-dlp_macos" : "yt-dlp";
  const res = await net.fetch(`https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`);
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status}). Check your internet connection.`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(managedDir(), { recursive: true });
  const target = path.join(managedDir(), "yt-dlp" + EXE);
  const tmp = target + ".download";
  fs.writeFileSync(tmp, buf, { mode: 0o755 });
  fs.renameSync(tmp, target);
}
