import { AlertTriangle, CheckCircle2, File as FileIcon, FolderOpen, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { HistoryItem } from "../../shared/types";
import { formatBytes, formatDate } from "../lib/format";
import { MODE_LABEL } from "../lib/quality";

export default function HistoryView({ refreshKey }: { refreshKey: number }) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => { window.api.history.list().then(setItems).catch(() => setItems([])); }, [refreshKey]);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">History</h1>
          <p className="mt-1.5 text-sm text-slate-400">{items.length ? `${items.length} saved ${items.length === 1 ? "item" : "items"}` : "Finished downloads appear here."}</p>
        </div>
        {items.length > 0 && (
          confirm ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-300">Clear all history?</span>
              <button className="btn-danger !py-2" onClick={async () => { await window.api.history.clear(); setItems([]); setConfirm(false); }}>Clear history</button>
              <button className="btn-ghost !py-2" onClick={() => setConfirm(false)}>Keep it</button>
            </div>
          ) : (
            <button className="btn-ghost" onClick={() => setConfirm(true)}><Trash2 size={16} /> Clear history</button>
          )
        )}
      </header>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 px-6 py-16 text-center text-sm text-slate-500">No downloads yet.</div>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((h) => (
            <li key={h.id} className="glass flex items-center gap-4 p-3.5">
              {h.thumbnail ? <img src={h.thumbnail} alt="" className="h-14 w-24 shrink-0 rounded-lg object-cover" /> : <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-lg bg-white/5 text-slate-500"><FileIcon size={22} /></div>}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-white" title={h.title}>{h.title}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                  <span>{MODE_LABEL[h.mode]}</span>
                  <span>{h.quality}</span>
                  <span>{formatBytes(h.sizeBytes)}</span>
                  <span>{formatDate(h.date)}</span>
                </p>
                {h.status === "error" && h.error && <p className="mt-1 truncate text-xs text-dusk-amber" title={h.error}>{h.error}</p>}
              </div>
              <span className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${h.status === "completed" ? "bg-dusk-teal/15 text-dusk-teal" : "bg-dusk-amber/15 text-dusk-amber"}`}>
                {h.status === "completed" ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                {h.status === "completed" ? "Completed" : "Failed"}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                {h.filePath && h.status === "completed" && (
                  <button className="btn-ghost !px-3 !py-2" onClick={() => window.api.shell.showInFolder(h.filePath!)}><FolderOpen size={15} /> Show in folder</button>
                )}
                <button aria-label="Remove from history" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" onClick={async () => setItems(await window.api.history.remove(h.id))}><X size={16} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
