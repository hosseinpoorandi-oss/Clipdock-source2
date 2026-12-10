import { AlertTriangle, Download, File as FileIcon, Globe, Loader2, Search, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import type { FileProbe, FileProgress, Settings } from "../../shared/types";
import FileCard from "../components/FileCard";
import { formatBytes } from "../lib/format";

interface Props {
  settings: Settings;
  jobs: FileProgress[];
  seed: { url: string; n: number } | null;
  onDismiss: (id: string) => void;
  onOpenDownloader: (url: string) => void;
  notify: (text: string, kind?: "ok" | "error") => void;
}

const normalize = (l: string) => (/^https?:\/\//i.test(l) ? l : `https://${l}`);

export default function FilesView({ settings, jobs, seed, onDismiss, onOpenDownloader, notify }: Props) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [probe, setProbe] = useState<FileProbe | null>(null);
  const [name, setName] = useState("");
  const [connections, setConnections] = useState(settings.connections);
  const [starting, setStarting] = useState(false);

  async function analyze(raw = text) {
    const links = raw.split(/\s+/).filter(Boolean).map(normalize);
    if (!links.length) return setError("Paste a file link first.");
    setLoading(true); setError(null); setProbe(null);
    try {
      if (links.length === 1) {
        const p = await window.api.files.probe(links[0]);
        setProbe(p); setName(p.fileName); setConnections(settings.connections);
      } else {
        // Batch: queue every link straight into the default folder.
        let ok = 0, failed = 0;
        for (const l of links) {
          try {
            const p = await window.api.files.probe(l);
            await window.api.files.add({ url: p.url, fileName: p.fileName, sizeBytes: p.sizeBytes, resumable: p.resumable, connections: settings.connections, ask: false });
            ok++;
          } catch { failed++; }
        }
        if (ok) { notify(`Queued ${ok} ${ok === 1 ? "file" : "files"} in ${settings.downloadDir}`); setText(""); }
        if (failed) setError(`${failed} ${failed === 1 ? "link" : "links"} couldn’t be reached and ${failed === 1 ? "was" : "were"} skipped.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong while reading that link.");
    } finally { setLoading(false); }
  }

  // A link sent over from the video tab
  useEffect(() => {
    if (seed) { setText(seed.url); analyze(seed.url); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed?.n]);

  async function start() {
    if (!probe) return;
    setStarting(true);
    try {
      const res = await window.api.files.add({
        url: probe.url, fileName: name.trim() || probe.fileName, sizeBytes: probe.sizeBytes,
        resumable: probe.resumable, connections, ask: true,
      });
      if (!res.canceled) { notify("Download started"); setProbe(null); setText(""); }
    } catch (e) {
      notify(e instanceof Error ? e.message : "The download couldn’t start.", "error");
    } finally { setStarting(false); }
  }

  const act = (fn: (id: string) => Promise<void>) => (id: string) => fn(id).catch(() => {});
  const dismiss = (id: string) => {
    const j = jobs.find((x) => x.id === id);
    if (j && (j.status === "error" || j.status === "paused")) window.api.files.cancel(id).catch(() => {}); // removes the partial file
    onDismiss(id);
  };
  const multi = text.trim().split(/\s+/).filter(Boolean).length > 1;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight text-white">Download Manager</h1>
        <p className="mt-1.5 text-sm text-slate-400">Grab any file from a direct link: programs, archives, documents, disk images and more.</p>
      </header>

      <div className="glass p-4">
        <form className="flex gap-3" onSubmit={(e) => { e.preventDefault(); analyze(); }}>
          <textarea
            className="input min-h-[48px] flex-1 resize-none" rows={multi ? 4 : 1} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !multi) { e.preventDefault(); analyze(); } }}
            placeholder="https://example.com/file.zip   (paste several links, one per line, to queue them all)"
            spellCheck={false} aria-label="File link"
          />
          <button className="btn-primary h-12 min-w-[150px] self-start" disabled={loading}>
            {loading ? <Loader2 size={18} className="animate-spin" /> : multi ? <Download size={18} /> : <Search size={18} />}
            {loading ? "Checking…" : multi ? "Queue all links" : "Check link"}
          </button>
        </form>
        {error && <p className="mt-3 flex items-start gap-2 text-sm text-rose-300"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{error}</p>}
      </div>

      {probe && !loading && (
        <div className="glass flex animate-rise flex-col gap-4 p-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-slate-300"><FileIcon size={26} /></div>
            <div className="min-w-0 flex-1">
              <label className="text-xs font-semibold text-slate-400" htmlFor="fname">File name</label>
              <input id="fname" className="input mt-1 !py-2" value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} />
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xl font-extrabold text-dusk-teal">{formatBytes(probe.sizeBytes)}</p>
              <p className="text-xs text-slate-400">{probe.contentType ?? "Unknown type"}</p>
            </div>
          </div>

          {probe.isWebPage && (
            <div className="flex items-start gap-3 rounded-xl border border-dusk-amber/30 bg-dusk-amber/10 px-4 py-3 text-sm text-amber-100">
              <Globe size={18} className="mt-0.5 shrink-0 text-dusk-amber" />
              <p className="flex-1">This link opens a web page, not a file. If it’s a video page, use the video downloader instead.</p>
              <button className="btn-ghost !py-1.5" onClick={() => onOpenDownloader(probe.url)}>Open in Downloader</button>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-ink-900/60 px-4 py-3">
            {probe.resumable ? (
              <p className="flex items-center gap-2 text-sm text-slate-200"><Zap size={16} className="text-dusk-amber" /> Fast mode available: pause, resume and split into parts.</p>
            ) : (
              <p className="text-sm text-slate-300">This server doesn’t allow resuming, so the file downloads in a single connection.</p>
            )}
            {probe.resumable && (
              <label className="flex shrink-0 items-center gap-2 text-sm text-slate-300">
                Connections
                <select className="rounded-lg border border-white/10 bg-ink-900 px-2 py-1.5 text-sm text-white" value={connections} onChange={(e) => setConnections(Number(e.target.value))}>
                  {[1, 2, 4, 8, 16].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            )}
          </div>

          <button className="btn-primary !py-3.5 text-base" disabled={starting || !name.trim()} onClick={start}>
            {starting ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
            Download{probe.sizeBytes ? `, ${formatBytes(probe.sizeBytes)}` : ""}
          </button>
          <p className="text-center text-xs text-slate-500">You’ll choose the save location next.</p>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-white">Files</h2>
        {jobs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 px-6 py-8 text-center text-sm text-slate-500">
            No file downloads yet. Paste a direct link above.
          </div>
        ) : (
          jobs.map((j) => (
            <FileCard key={j.id} job={j} onPause={act(window.api.files.pause)} onResume={act(window.api.files.resume)} onCancel={act(window.api.files.cancel)} onDismiss={dismiss} />
          ))
        )}
      </section>
    </div>
  );
}
