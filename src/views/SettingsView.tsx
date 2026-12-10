import { CheckCircle2, FolderOpen, Loader2, RefreshCw, XCircle } from "lucide-react";
import { useState } from "react";
import type { AudioFormat, DownloadMode, QualityPreference, Settings, ToolInfo, ToolStatus } from "../../shared/types";
import { MODE_LABEL } from "../lib/quality";

interface Props {
  settings: Settings;
  tools: ToolStatus | null;
  onChange: (patch: Partial<Settings>) => Promise<void>;
  onRecheck: () => Promise<void>;
  onToolsChanged: (t: ToolStatus) => void;
  notify: (text: string, kind?: "ok" | "error") => void;
}

const QUALITIES: { id: QualityPreference; label: string }[] = [
  { id: "best", label: "Best available" }, { id: "2160", label: "2160p (4K)" }, { id: "1440", label: "1440p" },
  { id: "1080", label: "1080p" }, { id: "720", label: "720p" }, { id: "480", label: "480p" }, { id: "360", label: "360p" },
];
const SOURCE: Record<NonNullable<ToolInfo["source"]>, string> = {
  custom: "Custom location", managed: "Updated copy", bundled: "Bundled with Clipdock", system: "Found on PATH",
};

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 py-4">
      <div className="min-w-0"><p className="font-semibold text-white">{title}</p>{hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}</div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function ToolCard(props: {
  name: string; info: ToolInfo | undefined; missingHelp: string;
  actions: React.ReactNode;
}) {
  const { name, info, missingHelp, actions } = props;
  return (
    <div className="rounded-xl border border-white/10 bg-ink-900/60 p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {!info ? <Loader2 size={20} className="animate-spin text-slate-400" /> : info.found ? <CheckCircle2 size={20} className="text-dusk-teal" /> : <XCircle size={20} className="text-rose-400" />}
          <div>
            <p className="font-bold text-white">{name}</p>
            <p className="text-xs text-slate-400">
              {!info ? "Checking…" : info.found ? `Version ${info.version}, ${info.source ? SOURCE[info.source] : ""}` : "Not found"}
            </p>
          </div>
        </div>
        <div className="flex gap-2">{actions}</div>
      </div>
      {info?.found && info.path && <p className="mt-2 truncate text-xs text-slate-500" title={info.path}>{info.path}</p>}
      {info && !info.found && <p className="mt-3 text-sm text-amber-200">{missingHelp}</p>}
    </div>
  );
}

export default function SettingsView({ settings, tools, onChange, onRecheck, onToolsChanged, notify }: Props) {
  const [busy, setBusy] = useState<"check" | "update" | null>(null);

  const pickFolder = async () => { const p = await window.api.settings.chooseFolder(); if (p) await onChange({ downloadDir: p }); };
  const pickTool = async (key: "ytdlpPath" | "ffmpegPath", title: string) => {
    const p = await window.api.settings.chooseFile(title);
    if (p) { await onChange({ [key]: p }); await onRecheck(); }
  };
  const recheck = async () => { setBusy("check"); await onRecheck(); setBusy(null); };
  const update = async () => {
    setBusy("update");
    try { onToolsChanged(await window.api.tools.updateYtDlp()); notify("yt-dlp is up to date"); }
    catch (e) { notify(e instanceof Error ? e.message : "The update failed.", "error"); }
    finally { setBusy(null); }
  };

  const select = "rounded-lg border border-white/10 bg-ink-900 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-dusk-violet/60";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight text-white">Settings</h1>
        <p className="mt-1.5 text-sm text-slate-400">Defaults apply each time you analyze a new link.</p>
      </header>

      <section className="glass divide-y divide-white/[0.07] px-5">
        <Row title="Default download folder" hint={settings.downloadDir}>
          <button className="btn-ghost" onClick={pickFolder}><FolderOpen size={16} /> Change folder</button>
        </Row>
        <Row title="Default download type">
          <select className={select} value={settings.defaultMode} onChange={(e) => onChange({ defaultMode: e.target.value as DownloadMode })}>
            {(Object.keys(MODE_LABEL) as DownloadMode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
          </select>
        </Row>
        <Row title="Preferred video quality" hint="Uses the closest option that doesn’t exceed it.">
          <select className={select} value={settings.defaultQuality} onChange={(e) => onChange({ defaultQuality: e.target.value as QualityPreference })}>
            {QUALITIES.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}
          </select>
        </Row>
        <Row title="Connections per file" hint="Download Manager splits a file into this many parallel parts for more speed.">
          <select className={select} value={settings.connections} onChange={(e) => onChange({ connections: Number(e.target.value) })}>
            {[1, 2, 4, 8, 16].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Row>
        <Row title="Simultaneous file downloads" hint="Extra files wait in the queue.">
          <select className={select} value={settings.maxConcurrent} onChange={(e) => onChange({ maxConcurrent: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Row>
        <Row title="Audio format">
          <select className={select} value={settings.audioFormat} onChange={(e) => onChange({ audioFormat: e.target.value as AudioFormat })}>
            <option value="mp3">MP3</option><option value="m4a">M4A</option><option value="opus">Opus</option>
          </select>
        </Row>
      </section>

      <section className="glass p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Tools</h2>
            <p className="text-xs text-slate-400">Clipdock needs yt-dlp to read links and FFmpeg to merge and convert.</p>
          </div>
          <button className="btn-ghost" onClick={recheck} disabled={busy !== null}>
            <RefreshCw size={16} className={busy === "check" ? "animate-spin" : ""} /> Check again
          </button>
        </div>
        <div className="flex flex-col gap-3">
          <ToolCard
            name="yt-dlp" info={tools?.ytdlp}
            missingHelp="Run “npm run fetch-binaries” before building, install it with “winget install yt-dlp.yt-dlp”, or point Clipdock to yt-dlp.exe."
            actions={<>
              <button className="btn-ghost !py-2" onClick={() => pickTool("ytdlpPath", "Locate yt-dlp")}>Locate…</button>
              <button className="btn-primary !py-2" onClick={update} disabled={busy !== null}>
                {busy === "update" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Update
              </button>
            </>}
          />
          <ToolCard
            name="FFmpeg" info={tools?.ffmpeg}
            missingHelp="Run “npm run fetch-binaries” before building, install it with “winget install Gyan.FFmpeg”, or point Clipdock to ffmpeg.exe."
            actions={<button className="btn-ghost !py-2" onClick={() => pickTool("ffmpegPath", "Locate ffmpeg")}>Locate…</button>}
          />
          {(settings.ytdlpPath || settings.ffmpegPath) && (
            <button className="self-start text-xs font-semibold text-slate-400 underline underline-offset-2 hover:text-white"
              onClick={async () => { await onChange({ ytdlpPath: "", ffmpegPath: "" }); await onRecheck(); }}>
              Reset custom locations
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
