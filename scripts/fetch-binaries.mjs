// Downloads the Windows builds of yt-dlp and FFmpeg into resources/bin so the installer can ship them.
// Usage: node scripts/fetch-binaries.mjs [--force]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AdmZip from "adm-zip";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = path.join(root, "resources", "bin");
const force = process.argv.includes("--force");
fs.mkdirSync(bin, { recursive: true });

async function download(url, label) {
  console.log(`↓ ${label}\n  ${url}`);
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function getYtDlp() {
  const out = path.join(bin, "yt-dlp.exe");
  if (fs.existsSync(out) && !force) return console.log("✓ yt-dlp.exe already present");
  fs.writeFileSync(out, await download("https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe", "yt-dlp.exe"));
  console.log("✓ yt-dlp.exe");
}

async function getFfmpeg() {
  const need = ["ffmpeg.exe", "ffprobe.exe"];
  if (need.every((f) => fs.existsSync(path.join(bin, f))) && !force) return console.log("✓ ffmpeg.exe and ffprobe.exe already present");
  const sources = [
    "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip",
    "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip",
  ];
  let zipBuf;
  for (const url of sources) {
    try { zipBuf = await download(url, "FFmpeg (zip)"); break; } catch (e) { console.warn(`  ${e.message}, trying next source…`); }
  }
  if (!zipBuf) throw new Error("Could not download FFmpeg. Place ffmpeg.exe and ffprobe.exe into resources/bin manually.");
  const zip = new AdmZip(zipBuf);
  for (const name of need) {
    const entry = zip.getEntries().find((e) => !e.isDirectory && /(^|\/)bin\/$/.test(path.posix.dirname(e.entryName) + "/") && path.posix.basename(e.entryName) === name);
    if (!entry) throw new Error(`${name} not found inside the FFmpeg archive`);
    fs.writeFileSync(path.join(bin, name), entry.getData());
    console.log(`✓ ${name}`);
  }
}

try {
  await getYtDlp();
  await getFfmpeg();
  console.log("\nAll binaries are ready in resources/bin");
} catch (e) {
  console.error(`\n✗ ${e.message}`);
  process.exit(1);
}
