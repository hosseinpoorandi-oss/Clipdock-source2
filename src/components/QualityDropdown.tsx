import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { QualityOption } from "../../shared/types";
import { formatBytes } from "../lib/format";

interface Props {
  options: QualityOption[];
  value: string;
  onChange: (id: string) => void;
}

const sizeText = (o: QualityOption) => (o.sizeBytes === null ? "Size unknown" : `${o.approximate ? "≈ " : ""}${formatBytes(o.sizeBytes)}`);

export default function QualityDropdown({ options, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.id === value) ?? options[0];

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => {
    if (open) setActive(Math.max(0, options.findIndex((o) => o.id === value)));
  }, [open, options, value]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    }
    if ((e.key === "Enter" || e.key === " ") && open) {
      e.preventDefault();
      onChange(options[active].id);
      setOpen(false);
    }
  };

  return (
    <div ref={root} className="relative" onKeyDown={onKey}>
      <button
        type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="group flex w-full items-center justify-between gap-4 rounded-xl border border-white/10 bg-ink-900/70 px-4 py-3 text-left transition hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dusk-violet/70"
      >
        <span className="flex items-baseline gap-3">
          <span className="text-base font-bold text-white">{selected.label}</span>
          <span className="text-xs text-slate-400">{selected.detail}</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="text-sm font-semibold text-dusk-teal">{sizeText(selected)}</span>
          <ChevronDown size={18} className={`text-slate-400 transition ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute z-30 mt-2 max-h-72 w-full animate-rise overflow-auto rounded-xl border border-white/10 bg-ink-800/95 p-1.5 shadow-2xl backdrop-blur-xl"
        >
          {options.map((o, i) => (
            <li
              key={o.id} role="option" aria-selected={o.id === value}
              onMouseEnter={() => setActive(i)}
              onClick={() => { onChange(o.id); setOpen(false); }}
              className={`flex cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2.5 ${i === active ? "bg-white/[0.08]" : ""}`}
            >
              <span className="flex items-center gap-3">
                <span className="flex h-4 w-4 items-center justify-center text-dusk-violet">{o.id === value && <Check size={16} />}</span>
                <span className="font-bold text-white">{o.label}</span>
                <span className="text-xs text-slate-400">{o.detail}</span>
              </span>
              <span className="text-sm font-medium text-slate-300">{sizeText(o)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
