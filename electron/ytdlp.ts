import { spawn } from "child_process";
import type { Settings, VideoInfo } from "../shared/types";
import { resolveTools } from "./binaries";
import { buildOptions, type RawFormat } from "./formats";

export function assertHttpUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new Error("That doesn’t look like a valid link. Paste the full address, starting with https://");
  }
  if (!/^https?:$/.test(u.protocol)) throw new Error("Only http and https links are supported.");
  return u.toString();
}

/** Turns yt-dlp's raw stderr into a message a person can act on. */
export function friendlyError(stderr: string): string {
  const s = stderr.trim();
  if (/Unsupported URL/i.test(s)) return "This link isn’t supported. Open the page of a single video and copy its address.";
  if (/Private video|Sign in to confirm|login required|members-only|Join this channel/i.test(s))
    return "This video needs a signed-in account, so it can’t be downloaded.";
  if (/not available in your country|geo.?restrict/i.test(s)) return "This video isn’t available in your country.";
  if (/HTTP Error 429|Too Many Requests/i.test(s)) return "The site is limiting requests. Wait a few minutes and try again.";
  if (/getaddrinfo|ENOTFOUND|Unable to download webpage|timed out|Connection (reset|refused)/i.test(s))
    return "Couldn’t reach the site. Check your internet connection and try again.";
  if (/Video unavailable|has been removed|does not exist/i.test(s)) return "This video is unavailable or has been removed.";
  const last = s.split(/\r?\n/).reverse().find((l) => l.startsWith("ERROR:")) ?? s.split(/\r?\n/).pop() ?? "";
  return (last.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?/, "") || "yt-dlp failed.") + " If this keeps happening, update yt-dlp in Settings.";
}

export async function fetchInfo(rawUrl: string, settings: Settings): Promise<VideoInfo> {
  const url = assertHttpUrl(rawUrl);
  const { ytdlp } = await resolveTools(settings);
  if (!ytdlp.found || !ytdlp.path) throw new Error("yt-dlp wasn’t found. Open Settings to locate or install it.");

  const stdout = await new Promise<string>((resolve, reject) => {
    const p = spawn(
      ytdlp.path!,
      ["-J", "--no-playlist", "--no-warnings", "--encoding", "utf-8", "--socket-timeout", "20", "--", url],
      { windowsHide: true },
    );
    const chunks: Buffer[] = [];
    let err = "";
    const timer = setTimeout(() => p.kill(), 90_000);
    p.stdout.on("data", (d: Buffer) => chunks.push(d));
    p.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
    p.on("error", (e) => { clearTimeout(timer); reject(new Error(`Couldn’t start yt-dlp: ${e.message}`)); });
    p.on("close", (code) => {
      clearTimeout(timer);
      code === 0 ? resolve(Buffer.concat(chunks).toString("utf8")) : reject(new Error(friendlyError(err || "Timed out")));
    });
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw: any = JSON.parse(stdout);
  if (raw._type === "playlist") throw new Error("This link points to a playlist. Open a single video and copy that link instead.");
  if (raw.is_live) throw new Error("Live streams can’t be downloaded until they finish.");

  const duration: number | null = typeof raw.duration === "number" ? raw.duration : null;
  return {
    url: raw.webpage_url ?? url,
    title: raw.title ?? "Untitled",
    thumbnail: raw.thumbnail ?? raw.thumbnails?.at(-1)?.url ?? null,
    duration,
    channel: raw.channel ?? raw.uploader ?? null,
    source: raw.extractor_key ?? raw.extractor ?? new URL(url).hostname,
    options: buildOptions((raw.formats ?? []) as RawFormat[], duration),
  };
}
