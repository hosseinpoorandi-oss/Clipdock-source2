import { AlertTriangle, CheckCircle2, File as FileIcon, FolderOpen, Pause, Play, RotateCw, X } from "lucide-react";
import type { FileProgress } from "../../shared/types";
import { formatBytes, formatEta, formatSpeed } from "../lib/format";
import ProgressBar from "./ProgressBar";

interface Props {
  job: FileProgress;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onDismiss: (id: string) => void;
}

const host = (url: string) => { try { return new URL(url).hostname; } catch { return ""; } };
const ext = (name: string) => (name.includes(".") ? name.split(".").pop()!.slice(0, 5).toUpperCase() : "FILE");

export default function FileCard({ job, onPause, onResume, onCancel, onDismiss }: Props) {
  const running = job.status === "connecting" || job.status === "downloading";
  const live = running || job.status === "queued";
  return (
    <div className="glass flex gap-4 p-4">
      <div className="flex h-[60px] w-[60px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-white/[0.06] text-slate-300">
        <FileIcon size={20} />
        <span className="text-[10px] font-bold">{ext(job.fileName)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-white" title={job.fileName}>{job.fileName}</p>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {host(job.url)}
              {job.status === "downloading" && job.connections > 1 && `, ${job.connections} connections`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {running && job.resumable && <button className="btn-ghost !px-3 !py-1.5" onClick={() => onPause(job.id)}><Pause size={14} /> Pause</button>}
            {job.status === "paused" && <button className="btn-primary !px-3 !py-1.5" onClick={() => onResume(job.id)}><Play size={14} /> Resume</button>}
            {job.status === "error" && <button className="btn-primary !px-3 !py-1.5" onClick={() => onResume(job.id)}><RotateCw size={14} /> Retry</button>}
            {(live || job.status === "paused") && <button className="btn-ghost !px-3 !py-1.5" onClick={() => onCancel(job.id)}><X size={14} /> Cancel</button>}
            {job.status === "completed" && (
              <>
                <button className="btn-ghost !px-3 !py-1.5" onClick={() => window.api.shell.openPath(job.filePath).catch(() => {})}><Play size={14} /> Open</button>
                <button className="btn-primary !px-3 !py-1.5" onClick={() => window.api.shell.showInFolder(job.filePath)}><FolderOpen size={14} /> Open folder</button>
              </>
            )}
            {!live && job.status !== "paused" && (
              <button aria-label="Dismiss" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" onClick={() => onDismiss(job.id)}><X size={16} /></button>
            )}
          </div>
        </div>

        <div className="mt-3"><ProgressBar percent={job.percent} status={job.status} /></div>

        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-400">
          {job.status === "queued" && <span>Waiting in the queue</span>}
          {job.status === "connecting" && <span>Connecting…</span>}
          {job.status === "paused" && <span className="font-semibold text-dusk-amber">Paused at {job.percent.toFixed(1)}%, {formatBytes(job.downloadedBytes)}</span>}
          {job.status === "canceled" && <span>Canceled</span>}
          {job.status === "completed" && <span className="flex items-center gap-1.5 font-semibold text-dusk-teal"><CheckCircle2 size={14} /> Saved, {formatBytes(job.totalBytes)}</span>}
          {job.status === "error" && <span className="flex items-center gap-1.5 text-dusk-amber"><AlertTriangle size={14} /> {job.error}</span>}
          {job.status === "downloading" && (
            <>
              <span className="font-semibold text-slate-200">{job.totalBytes ? `${job.percent.toFixed(1)}%` : "Downloading"}</span>
              <span>{formatSpeed(job.speed)}</span>
              <span>{formatBytes(job.downloadedBytes)} of {job.totalBytes ? formatBytes(job.totalBytes) : "unknown"}</span>
              {job.totalBytes && <span>ETA {formatEta(job.eta)}</span>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
