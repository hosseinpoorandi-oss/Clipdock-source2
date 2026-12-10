import { AlertTriangle, CheckCircle2 } from "lucide-react";

export interface ToastMsg { id: number; text: string; kind: "ok" | "error" }

export default function Toasts({ items }: { items: ToastMsg[] }) {
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex flex-col gap-2">
      {items.map((t) => (
        <div key={t.id} className="glass pointer-events-auto flex max-w-sm animate-rise items-start gap-3 px-4 py-3 text-sm" role="status">
          {t.kind === "ok" ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-dusk-teal" /> : <AlertTriangle size={18} className="mt-0.5 shrink-0 text-dusk-amber" />}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
