import { Download, HardDriveDownload, History, Info, Settings as SettingsIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DownloadProgress, FileProgress, Settings, ToolStatus } from "../shared/types";
import Toasts, { type ToastMsg } from "./components/Toast";
import AboutView from "./views/AboutView";
import DownloaderView from "./views/DownloaderView";
import FilesView from "./views/FilesView";
import HistoryView from "./views/HistoryView";
import SettingsView from "./views/SettingsView";

type Tab = "downloader" | "files" | "history" | "settings" | "about";

const NAV: { id: Tab; label: string; icon: typeof Download }[] = [
  { id: "downloader", label: "Downloader", icon: Download },
  { id: "files", label: "Download Manager", icon: HardDriveDownload },
  { id: "history", label: "History", icon: History },
  { id: "settings", label: "Settings", icon: SettingsIcon },
  { id: "about", label: "About Us", icon: Info },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("downloader");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [tools, setTools] = useState<ToolStatus | null>(null);
  const [jobs, setJobs] = useState<DownloadProgress[]>([]);
  const [fileJobs, setFileJobs] = useState<FileProgress[]>([]);
  const [fileSeed, setFileSeed] = useState<{ url: string; n: number } | null>(null);
  const [videoSeed, setVideoSeed] = useState<{ url: string; n: number } | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const toastId = useRef(0);

  const notify = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 6000 : 3000);
  }, []);

  const recheck = useCallback(async () => setTools(await window.api.tools.check()), []);

  useEffect(() => {
    window.api.settings.get().then(setSettings);
    recheck();
    const offFiles = window.api.files.onProgress((p) => {
      setFileJobs((prev) => {
        if (p.status === "canceled") return prev.filter((j) => j.id !== p.id);
        const i = prev.findIndex((j) => j.id === p.id);
        if (i === -1) return [p, ...prev];
        const next = [...prev];
        next[i] = p;
        return next;
      });
      if (p.status === "completed") setHistoryKey((k) => k + 1);
    });
    const offVideo = window.api.download.onProgress((p) => {
      setJobs((prev) => {
        const i = prev.findIndex((j) => j.id === p.id);
        if (i === -1) return [p, ...prev];
        const next = [...prev];
        next[i] = p;
        return next;
      });
      if (p.status === "completed" || p.status === "error") setHistoryKey((k) => k + 1);
    });
    return () => { offFiles(); offVideo(); };
  }, [recheck]);

  const updateSettings = async (patch: Partial<Settings>) => setSettings(await window.api.settings.set(patch));

  if (!settings) return <div className="backdrop h-full" />;

  const activeCount = jobs.filter((j) => ["starting", "downloading", "processing"].includes(j.status)).length;
  const fileActive = fileJobs.filter((j) => ["queued", "connecting", "downloading"].includes(j.status)).length;
  const badge = (id: Tab) => (id === "downloader" ? activeCount : id === "files" ? fileActive : 0);
  const toolsOk = (t?: { found: boolean }) => (t ? (t.found ? "bg-dusk-teal" : "bg-rose-400") : "bg-slate-600");

  return (
    <div className="backdrop relative flex h-full text-slate-100">
      <div className="drag absolute inset-x-0 top-0 z-10 h-10" />

      <aside className="relative z-20 flex w-[256px] shrink-0 flex-col border-r border-white/[0.06] bg-ink-950/40 px-4 pb-4 pt-12 backdrop-blur-xl">
        <div className="mb-8 flex items-center gap-3 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-dusk-violet to-dusk-rose shadow-[0_8px_20px_-6px_rgba(255,95,162,.7)]">
            <Download size={18} className="text-white" strokeWidth={2.6} />
          </div>
          <span className="text-lg font-extrabold tracking-tight text-white">Clipdock</span>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map(({ id, label, icon: Icon }) => {
            const on = tab === id;
            return (
              <button
                key={id} onClick={() => setTab(id)} aria-current={on ? "page" : undefined}
                className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dusk-violet/70 ${on ? "bg-white/[0.08] text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"}`}
              >
                {on && <span className="absolute -left-4 top-2 h-[calc(100%-16px)] w-1 rounded-r-full bg-gradient-to-b from-dusk-violet to-dusk-rose" />}
                <Icon size={18} className="shrink-0" />
                <span className="whitespace-nowrap">{label}</span>
                {badge(id) > 0 && (
                  <span className="ml-auto rounded-full bg-dusk-rose px-2 py-0.5 text-[11px] font-bold text-white">{badge(id)}</span>
                )}
              </button>
            );
          })}
        </nav>

        <button onClick={() => setTab("settings")} className="mt-auto flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3 text-left text-xs text-slate-400 transition hover:bg-white/[0.06]">
          <span className="flex items-center gap-2"><i className={`h-2 w-2 rounded-full ${toolsOk(tools?.ytdlp)}`} /> yt-dlp {tools?.ytdlp.found ? tools.ytdlp.version : tools ? "missing" : ""}</span>
          <span className="flex items-center gap-2"><i className={`h-2 w-2 rounded-full ${toolsOk(tools?.ffmpeg)}`} /> FFmpeg {tools?.ffmpeg.found ? tools.ffmpeg.version?.slice(0, 14) : tools ? "missing" : ""}</span>
        </button>
      </aside>

      <main className="relative z-0 flex-1 overflow-y-auto px-10 pb-10 pt-14">
        {tab === "downloader" && (
          <DownloaderView
            settings={settings} tools={tools} jobs={jobs} notify={notify}
            onOpenSettings={() => setTab("settings")}
            onDismiss={(id) => setJobs((j) => j.filter((x) => x.id !== id))}
            seed={videoSeed}
            onTryAsFile={(url) => { setFileSeed({ url, n: Date.now() }); setTab("files"); }}
          />
        )}
        {tab === "files" && (
          <FilesView
            settings={settings} jobs={fileJobs} notify={notify} seed={fileSeed}
            onDismiss={(id) => setFileJobs((j) => j.filter((x) => x.id !== id))}
            onOpenDownloader={(url) => { setVideoSeed({ url, n: Date.now() }); setTab("downloader"); }}
          />
        )}
        {tab === "history" && <HistoryView refreshKey={historyKey} />}
        {tab === "settings" && (
          <SettingsView settings={settings} tools={tools} onChange={updateSettings} onRecheck={recheck} onToolsChanged={setTools} notify={notify} />
        )}
        {tab === "about" && <AboutView />}
      </main>

      <Toasts items={toasts} />
    </div>
  );
}
