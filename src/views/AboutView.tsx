import { Code2, ExternalLink, Globe, Users } from "lucide-react";
import { useEffect, useState } from "react";

const SITE = "https://seoirani.ir";

export default function AboutView() {
  const [version, setVersion] = useState("");
  useEffect(() => { window.api.app.version().then(setVersion).catch(() => {}); }, []);
  const open = (e: React.MouseEvent) => { e.preventDefault(); window.api.shell.openExternal(SITE).catch(() => {}); };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight text-white">About Us</h1>
        <p className="mt-1.5 text-sm text-slate-400">The people behind Clipdock{version && `, version ${version}`}.</p>
      </header>

      <section className="glass relative overflow-hidden p-7">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gradient-to-br from-dusk-violet/40 to-dusk-rose/30 blur-3xl" />
        <div className="relative flex gap-6">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br from-dusk-violet to-dusk-rose text-3xl font-extrabold text-white shadow-[0_12px_32px_-10px_rgba(255,95,162,.7)]">HP</div>
          <div>
            <h2 className="text-2xl font-extrabold text-white">Hossein Poorandi</h2>
            <p className="mt-0.5 text-sm font-semibold text-dusk-rose">Developer</p>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-slate-300">
              Computer Science and Information Technology undergraduate student, web and plugin developer, and software builder
              focused on clean UX, practical desktop utilities, and modern engineering.
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-4">
        <section className="glass p-5">
          <Users size={22} className="text-dusk-violet" />
          <h3 className="mt-3 font-bold text-white">Development team</h3>
          <p className="mt-1 text-lg font-extrabold text-white">Iran SEO Team</p>
          <p className="mt-1 text-sm text-slate-400">Building focused tools for the web and the desktop.</p>
        </section>
        <section className="glass flex flex-col p-5">
          <Globe size={22} className="text-dusk-teal" />
          <h3 className="mt-3 font-bold text-white">Website</h3>
          <a href={SITE} onClick={open} className="mt-1 text-lg font-extrabold text-white underline decoration-dusk-teal/60 underline-offset-4 hover:decoration-dusk-teal">seoirani.ir</a>
          <button className="btn-primary mt-auto self-start !py-2" onClick={open}><ExternalLink size={15} /> Visit website</button>
        </section>
      </div>

      <p className="flex items-center gap-2 text-xs text-slate-500">
        <Code2 size={14} /> Powered by yt-dlp and FFmpeg. Download only content you have the right to save.
      </p>
    </div>
  );
}
