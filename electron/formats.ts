import type { DownloadMode, QualityOption } from "../shared/types";

export interface RawFormat {
  format_id: string;
  ext: string;
  vcodec?: string;
  acodec?: string;
  width?: number;
  height?: number;
  fps?: number;
  tbr?: number;
  abr?: number;
  vbr?: number;
  filesize?: number;
  filesize_approx?: number;
  protocol?: string;
  dynamic_range?: string;
  language_preference?: number;
}

const hasVideo = (f: RawFormat) => !!f.vcodec && f.vcodec !== "none";
const hasAudio = (f: RawFormat) => !!f.acodec && f.acodec !== "none";
const usable = (f: RawFormat) => f.protocol !== "mhtml" && f.ext !== "mhtml" && !f.format_id.startsWith("sb");

function sizeOf(f: RawFormat, duration: number | null): { bytes: number | null; approx: boolean } {
  if (f.filesize) return { bytes: f.filesize, approx: false };
  if (f.filesize_approx) return { bytes: f.filesize_approx, approx: true };
  const rate = f.tbr ?? (f.vbr ?? 0) + (f.abr ?? 0);
  if (rate && duration) return { bytes: Math.round(((rate * 1000) / 8) * duration), approx: true };
  return { bytes: null, approx: true };
}

const codecName = (c?: string) => {
  if (!c) return "";
  if (c.startsWith("avc")) return "H.264";
  if (c.startsWith("vp9") || c.startsWith("vp09")) return "VP9";
  if (c.startsWith("av01")) return "AV1";
  if (c.startsWith("hev") || c.startsWith("hvc")) return "HEVC";
  if (c.startsWith("mp4a")) return "AAC";
  if (c.startsWith("opus")) return "Opus";
  return c.split(".")[0];
};

/** "quality" of a video stream: short side for portrait clips, height otherwise. */
const qualityOf = (f: RawFormat) => (f.width && f.height && f.height > f.width ? f.width : f.height ?? 0);

const byVideoPreference = (a: RawFormat, b: RawFormat) =>
  Number(b.ext === "mp4") - Number(a.ext === "mp4") || (b.tbr ?? 0) - (a.tbr ?? 0) || (b.fps ?? 0) - (a.fps ?? 0);

const byAudioPreference = (a: RawFormat, b: RawFormat) =>
  (b.language_preference ?? 0) - (a.language_preference ?? 0) || (b.abr ?? b.tbr ?? 0) - (a.abr ?? a.tbr ?? 0);

function videoLabel(f: RawFormat) {
  const fps = f.fps && f.fps > 30 ? String(Math.round(f.fps)) : "";
  const hdr = f.dynamic_range && f.dynamic_range !== "SDR" ? " HDR" : "";
  return `${qualityOf(f)}p${fps}${hdr}`;
}

const videoDetail = (f: RawFormat) => [f.ext.toUpperCase(), codecName(f.vcodec)].filter(Boolean).join(", ");

export function buildOptions(formats: RawFormat[], duration: number | null): Record<DownloadMode, QualityOption[]> {
  const all = formats.filter(usable);
  const audioOnly = all.filter((f) => hasAudio(f) && !hasVideo(f)).sort(byAudioPreference);
  const m4a = audioOnly.find((f) => f.ext === "m4a");
  const bestAudio = audioOnly[0];

  // Group every video-bearing format by quality (height).
  const groups = new Map<number, RawFormat[]>();
  for (const f of all.filter(hasVideo)) {
    const q = qualityOf(f);
    if (!q) continue;
    groups.set(q, [...(groups.get(q) ?? []), f]);
  }
  const heights = [...groups.keys()].sort((a, b) => b - a);

  const videoAudio: QualityOption[] = [];
  const videoOnly: QualityOption[] = [];

  for (const h of heights) {
    const list = groups.get(h)!;
    const separate = list.filter((f) => !hasAudio(f)).sort(byVideoPreference);
    const progressive = list.filter(hasAudio).sort(byVideoPreference);

    // --- Video + audio
    if (separate.length) {
      const v = separate[0];
      const a = v.ext === "mp4" && m4a ? m4a : bestAudio;
      const vs = sizeOf(v, duration);
      const as = a ? sizeOf(a, duration) : { bytes: 0, approx: false };
      const known = vs.bytes !== null && as.bytes !== null;
      videoAudio.push({
        id: `va-${h}-${v.format_id}`,
        label: videoLabel(v),
        detail: videoDetail(v),
        sizeBytes: known ? (vs.bytes as number) + (as.bytes as number) : null,
        approximate: vs.approx || as.approx,
        formatSelector: a ? `${v.format_id}+${a.format_id}` : v.format_id,
        ext: a ? (v.ext === "mp4" && a.ext === "m4a" ? "mp4" : "mkv") : v.ext,
        height: h,
      });
    } else if (progressive.length) {
      const p = progressive[0];
      const s = sizeOf(p, duration);
      videoAudio.push({
        id: `va-${h}-${p.format_id}`, label: videoLabel(p), detail: videoDetail(p),
        sizeBytes: s.bytes, approximate: s.approx, formatSelector: p.format_id, ext: p.ext, height: h,
      });
    }

    // --- Video only
    if (separate.length) {
      const v = separate[0];
      const s = sizeOf(v, duration);
      videoOnly.push({
        id: `vo-${h}-${v.format_id}`, label: videoLabel(v), detail: videoDetail(v),
        sizeBytes: s.bytes, approximate: s.approx, formatSelector: v.format_id, ext: v.ext, height: h,
      });
    } else if (progressive.length) {
      // Site only offers combined streams: download one and strip the audio track with FFmpeg.
      const p = progressive[0];
      const s = sizeOf(p, duration);
      videoOnly.push({
        id: `vo-${h}-${p.format_id}`, label: videoLabel(p), detail: `${videoDetail(p)}, audio removed`,
        sizeBytes: s.bytes, approximate: true, formatSelector: p.format_id, ext: "mkv", height: h, stripAudio: true,
      });
    }
  }

  // --- Audio only: one entry per distinct bitrate (top 5)
  const audio: QualityOption[] = [];
  const seen = new Set<number>();
  for (const f of audioOnly) {
    const rate = Math.round(f.abr ?? f.tbr ?? 0);
    if (!rate || seen.has(rate)) continue;
    seen.add(rate);
    const s = sizeOf(f, duration);
    audio.push({
      id: `a-${rate}-${f.format_id}`, label: `${rate} kbps`,
      detail: [f.ext.toUpperCase(), codecName(f.acodec)].filter(Boolean).join(", "),
      sizeBytes: s.bytes, approximate: s.approx, formatSelector: f.format_id, ext: "audio", abr: rate,
    });
    if (audio.length === 5) break;
  }
  if (!audio.length && all.some(hasAudio)) {
    audio.push({
      id: "a-best", label: "Best available", detail: "Extracted from the video stream",
      sizeBytes: null, approximate: true, formatSelector: "bestaudio/best", ext: "audio",
    });
  }

  return { "video-audio": videoAudio, "video-only": videoOnly, "audio-only": audio };
}
