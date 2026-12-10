export default function ProgressBar({ percent, status }: { percent: number; status: string }) {
  const done = status === "completed";
  const failed = status === "error" || status === "canceled";
  return (
    <div
      className="relative h-2.5 overflow-hidden rounded-full bg-white/10"
      role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}
    >
      {status === "processing" || status === "starting" || status === "connecting" ? (
        <div className="absolute inset-y-0 w-1/3 animate-indeterminate rounded-full bg-gradient-to-r from-dusk-violet to-dusk-rose" />
      ) : (
        <div
          className={`h-full rounded-full transition-[width] duration-200 ease-out ${
            done ? "bg-dusk-teal" : status === "paused" ? "bg-dusk-amber" : failed ? "bg-slate-500" : "bg-gradient-to-r from-dusk-violet to-dusk-rose"
          }`}
          style={{ width: `${percent}%` }}
        >
          {status === "downloading" && percent < 100 && (
            <div className="h-full w-full animate-sheen bg-[linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent)] bg-[length:200%_100%]" />
          )}
        </div>
      )}
    </div>
  );
}
