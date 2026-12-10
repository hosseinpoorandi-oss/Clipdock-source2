import { AlertTriangle, AudioLines, Clapperboard, ClipboardPaste, Download, Link2, Loader2, MonitorPlay, Search } from "lucide-react";
import { useEffect, useState } from "react";
import type { AudioFormat, DownloadMode, DownloadProgress, QualityOption, Settings, ToolStatus, VideoInfo } from "../../shared/types";
import DownloadCard from "../components/DownloadCard";
import QualityDropdown from "../components/QualityDropdown";
import { formatBytes, formatDuration } from "../lib/format";
import { pickDefault } from "../lib/quality";

interface Props {
  settings: Settings;
  tools: ToolStatus | null;
  jobs: DownloadProgress[];
  onDismiss: (id: string) => void;
  onOpenSettings: () => void;
  notify: (text: string, kind?: "ok" | "error") => void;
  seed: { url: string; n: number } | null;
  onTryAsFile: (url: string) => void;
}

const MODES: { id: DownloadMode; title: string; hint: string; icon: typeof Clapperboard }[] = [
  { id: "video-audio", title: "Video with audio", hint: "One ready-to-play file", icon: Clapperboard },
  { id: "video-only", title: "Video only", hint: "Picture without sound", icon: MonitorPlay },
  { id: "audio-only", title: "Audio only", hint: "Music, podcasts, talks", icon: AudioLines },
];
const AUDIO_FORMATS: { id: AudioFormat; label: string }[] = [
  { id: "mp3", label: "MP3" }, { id: "m4a", label: "M4A" }, { id: "opus", label: "Opus" },
];

export default function DownloaderView({ settings, tools, jobs, onDismiss, onOpenSettings, notify, seed, onTryAsFile }: Props) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [mode, setMode] = useState<DownloadMode>("video-audio");
  const [picked, setPicked] = useState<Record<DownloadMode, string>>({ "video-audio": "", "video-only": "", "audio-only": "" });
  const [audioFormat, setAudioFormat] = useState<AudioFormat>(settings.audioFormat);
  const [starting, setStarting] = useState(false);

  async function analyze(override?: string) {
    let link = (override ?? url).trim();
    if (!link) return setError("Paste a video link first.");
    if (!/^https?:\/\//i.test(link)) link = `https://${link}`;
    setLoading(true); setError(null); setInfo(null);
    try {
      const data = await window.api.info.fetch(link);
      setInfo(data);
      const preferred = data.options[settings.defaultMode].length ? settings.defaultMode
        : (MODES.find((m) => data.options[m.id].length)?.id ?? "video-audio");
      setMode(preferred);
      setAudioFormat(settings.audioFormat);
      setPicked({
        "video-audio": pickDefault(data.options["video-audio"], settings.defaultQuality),
        "video-only": pickDefault(data.options["video-only"], settings.defaultQuality),
        "audio-only": pickDefault(data.options["audio-only"], settings.defaultQuality),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong while reading that link.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (seed) { setUrl(seed.url); analyze(seed.url); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed?.n]);

  async function paste() {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setUrl(t.trim());
    } catch { notify("Couldn’t read the clipboard. Press Ctrl+V in the box instead.", "error"); }
  }

  const options: QualityOption[] = info?.options[mode] ?? [];
  const selected = options.find((o) => o.id === picked[mode]) ?? options[0];
  const needsFfmpeg = !!selected && (mode === "audio-only" || selected.formatSelector.includes("+") || !!selected.stripAudio);
  const ytMissing = tools !== null && !tools.ytdlp.found;
  const ffMissing = tools !== null && !tools.ffmpeg.found;
  const blocked = ytMissing || (needsFfmpeg && ffMissing);

  async function download() {
    if (!info || !selected) return;
    setStarting(true);
    try {
      const res = await window.api.download.start({
        url: info.url, title: info.title, thumbnail: info.thumbnail, channel: info.channel, mode, option: selected, audioFormat,
      });
      if (!res.canceled) notify("Download started");
    } catch (e) {
      notify(e instanceof Error ? e.message : "The download couldn’t start.", "error");
    } finally { setStarting(false); }
  }

  const cancel = (id: string) => window.api.download.cancel(id).catch(() => {});

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight text-white">Download anything you can watch</h1>
        <p className="mt-1.5 text-sm text-slate-400">Paste a link from YouTube or any site yt-dlp supports, then choose what to keep.</p>
      </header>

      {(ytMissing || ffMissing) && (
        <div className="flex items-start gap-3 rounded-xl border border-dusk-amber/30 bg-dusk-amber/10 px-4 py-3 text-sm text-amber-100">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-dusk-amber" />
          <p className="flex-1">
            {ytMissing && ffMissing ? "yt-dlp and FFmpeg weren’t found." : ytMissing ? "yt-dlp wasn’t found." : "FFmpeg wasn’t found, so merging and audio conversion are unavailable."}{" "}
            Open Settings to locate or install {ytMissing && ffMissing ? "them" : "it"}.
          </p>
          <button className="btn-ghost !py-1.5" onClick={onOpenSettings}>Open Settings</button>
        </div>
      )}

      {/* URL input */}
      <div className="glass p-4">
        <form className="flex gap-3" onSubmit={(e) => { e.preventDefault(); analyze(); }}>
          <div className="relative flex-1">
            <Link2 size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              className="input !pl-11 !pr-24" value={url} onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=…" spellCheck={false} autoFocus aria-label="Video link"
            />
            <button type="button" onClick={paste} className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10">
              <ClipboardPaste size={14} /> Paste
            </button>
          </div>
          <button className="btn-primary min-w-[140px]" disabled={loading || ytMissing}>
            {loading ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
            {loading ? "Analyzing…" : "Analyze link"}
          </button>
        </form>
        {error && (
          <div className="mt-3 flex items-start gap-2 text-sm text-rose-300">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <p className="flex-1">{error}</p>
            {/isn’t supported/.test(error) && (
              <button type="button" className="btn-ghost !py-1.5" onClick={() => onTryAsFile(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`)}>Download as a file</button>
            )}
          </div>
        )}
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="glass flex animate-pulse gap-5 p-5">
          <div className="h-[126px] w-56 rounded-xl bg-white/10" />
          <div className="flex-1 space-y-3 pt-2"><div className="h-5 w-3/4 rounded bg-white/10" /><div className="h-4 w-1/3 rounded bg-white/10" /><div className="h-4 w-1/4 rounded bg-white/10" /></div>
        </div>
      )}

      {info && !loading && (
        <div className="flex animate-rise flex-col gap-6">
          {/* Video card */}
          <div className="glass flex gap-5 p-5">
            <div className="relative h-[126px] w-56 shrink-0 overflow-hidden rounded-xl bg-white/5">
              {info.thumbnail && <img src={info.thumbnail} alt="" className="h-full w-full object-cover" />}
              {info.duration !== null && (
                <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-xs font-bold tabular-nums">{formatDuration(info.duration)}</span>
              )}
            </div>
            <div className="min-w-0">
              <h2 className="line-clamp-2 text-xl font-bold leading-snug text-white">{info.title}</h2>
              <p className="mt-2 text-sm text-slate-300">{info.channel ?? "Unknown channel"}</p>
              <span className="mt-3 inline-block rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-semibold text-slate-300">{info.source}</span>
            </div>
          </div>

          {/* Mode */}
          <div className="grid grid-cols-3 gap-4" role="radiogroup" aria-label="Download type">
            {MODES.map(({ id, title, hint, icon: Icon }) => {
              const count = info.options[id].length;
              const on = mode === id;
              return (
                <button
                  key={id} role="radio" aria-checked={on} disabled={!count} onClick={() => setMode(id)}
                  className={`group rounded-2xl p-[1.5px] text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dusk-violet/70 disabled:cursor-not-allowed disabled:opacity-40 ${on ? "bg-gradient-to-br from-dusk-violet to-dusk-rose" : "bg-white/10 hover:bg-white/20"}`}
                >
                  <div className={`flex h-full flex-col gap-3 rounded-[14px] p-4 ${on ? "bg-ink-800" : "bg-ink-900"}`}>
                    <Icon size={26} className={on ? "text-dusk-rose" : "text-slate-400 group-hover:text-slate-200"} />
                    <div>
                      <p className="font-bold text-white">{title}</p>
                      <p className="text-xs text-slate-400">{count ? hint : "Not offered by this site"}</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quality + action */}
          {selected && (
            <div className="glass flex flex-col gap-4 p-5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-slate-200">{mode === "audio-only" ? "Audio quality and size" : "Resolution and size"}</label>
                {mode === "audio-only" && (
                  <div className="flex rounded-lg bg-ink-900/80 p-1" role="radiogroup" aria-label="Audio format">
                    {AUDIO_FORMATS.map((f) => (
                      <button key={f.id} role="radio" aria-checked={audioFormat === f.id} onClick={() => setAudioFormat(f.id)}
                        className={`rounded-md px-3 py-1 text-xs font-bold transition ${audioFormat === f.id ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"}`}>
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <QualityDropdown options={options} value={selected.id} onChange={(id) => setPicked((p) => ({ ...p, [mode]: id }))} />
              {blocked && (
                <p className="text-sm text-amber-200">
                  {ytMissing ? "yt-dlp is missing." : "This choice needs FFmpeg, which is missing."}{" "}
                  <button className="font-semibold underline underline-offset-2" onClick={onOpenSettings}>Fix it in Settings</button>
                </p>
              )}
              <button className="btn-primary !py-3.5 text-base" disabled={blocked || starting} onClick={download}>
                {starting ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
                Download{selected.sizeBytes !== null ? `, ${selected.approximate ? "≈ " : ""}${formatBytes(selected.sizeBytes)}` : ""}
              </button>
              <p className="text-center text-xs text-slate-500">You’ll choose the save location next.</p>
            </div>
          )}
        </div>
      )}

      {/* Active downloads */}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-white">Downloads</h2>
        {jobs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 px-6 py-8 text-center text-sm text-slate-500">
            Nothing downloading. Analyze a link above to get started.
          </div>
        ) : (
          jobs.map((j) => <DownloadCard key={j.id} job={j} onCancel={cancel} onDismiss={onDismiss} />)
        )}
      </section>
    </div>
  );
}
