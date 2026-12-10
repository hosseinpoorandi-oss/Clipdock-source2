import { AlertTriangle, CheckCircle2, FolderOpen, Play, X } from "lucide-react";
import type { DownloadProgress } from "../../shared/types";
import { MODE_LABEL } from "../lib/quality";
import { formatBytes, formatEta, formatSpeed } from "../lib/format";
import ProgressBar from "./ProgressBar";

interface Props {
  job: DownloadProgress;
  onCancel: (id: string) => void;
  onDismiss: (id: string) => void;
}

const STATUS_TEXT: Record<DownloadProgress["status"], string> = {
  starting: "Starting…",
  downloading: "Downloading",
  processing: "Finishing up with FFmpeg…",
  completed: "Saved",
  error: "Failed",
  canceled: "Canceled",
};

export default function DownloadCard({ job, onCancel, onDismiss }: Props) {
  const active = job.status === "starting" || job.status === "downloading" || job.status === "processing";
  return (
    <div className="glass flex gap-4 p-4">
      {job.thumbnail ? (
        <img src={job.thumbnail} alt="" className="h-[72px] w-32 shrink-0 rounded-lg object-cover" />
      ) : (
        <div className="h-[72px] w-32 shrink-0 rounded-lg bg-white/5" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-white" title={job.title}>{job.title}</p>
            <p className="mt-0.5 text-xs text-slate-400">{MODE_LABEL[job.mode]}, {job.qualityLabel}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {active && <button className="btn-ghost !px-3 !py-1.5" onClick={() => onCancel(job.id)}><X size={14} /> Cancel</button>}
            {job.status === "completed" && job.filePath && (
              <>
                <button className="btn-ghost !px-3 !py-1.5" onClick={() => window.api.shell.openPath(job.filePath!).catch(() => {})}><Play size={14} /> Open</button>
                <button className="btn-primary !px-3 !py-1.5" onClick={() => window.api.shell.showInFolder(job.filePath!)}><FolderOpen size={14} /> Open folder</button>
              </>
            )}
            {!active && (
              <button aria-label="Dismiss" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" onClick={() => onDismiss(job.id)}><X size={16} /></button>
            )}
          </div>
        </div>

        <div className="mt-3"><ProgressBar percent={job.percent} status={job.status} /></div>

        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-400">
          {job.status === "completed" && <span className="flex items-center gap-1.5 font-semibold text-dusk-teal"><CheckCircle2 size={14} /> {STATUS_TEXT.completed}, {formatBytes(job.totalBytes)}</span>}
          {job.status === "error" && <span className="flex items-center gap-1.5 text-dusk-amber"><AlertTriangle size={14} /> {job.error}</span>}
          {job.status === "canceled" && <span>{STATUS_TEXT.canceled}</span>}
          {active && (
            <>
              <span className="font-semibold text-slate-200">{job.status === "downloading" ? `${job.percent.toFixed(1)}%` : STATUS_TEXT[job.status]}</span>
              {job.status === "downloading" && (
                <>
                  <span>{formatSpeed(job.speed)}</span>
                  <span>{formatBytes(job.downloadedBytes)} of {job.totalBytes ? formatBytes(job.totalBytes) : "unknown"}</span>
                  <span>ETA {formatEta(job.eta)}</span>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
