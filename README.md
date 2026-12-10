# Clipdock

A fast, modern Windows desktop app for downloading video and audio from YouTube and every other site
[yt-dlp](https://github.com/yt-dlp/yt-dlp) supports, and a full **Download Manager** for any file with a direct link. Built with Electron, React, TypeScript and Tailwind CSS.
Merging and audio conversion are handled by [FFmpeg](https://ffmpeg.org).

Developer: **Hossein Poorandi** · Team: **Iran SEO Team** · Website: <https://seoirani.ir>

## Architecture

```
clipdock/
├─ electron/                 Main process (Node, CommonJS)
│  ├─ main.ts                Window, security settings, single-instance lock
│  ├─ preload.ts             contextBridge → window.api (the only door between UI and Node)
│  ├─ ipc.ts                 IPC handlers; every reply is {ok,data}|{ok,error}
│  ├─ binaries.ts            Finds yt-dlp/FFmpeg (custom → updated copy → bundled → PATH), in-app yt-dlp updater
│  ├─ formats.ts             Turns yt-dlp formats into per-mode quality options with file sizes
│  ├─ ytdlp.ts               Metadata fetch (-J), URL validation, friendly error messages
│  ├─ downloads.ts           Save dialog, yt-dlp spawn, live progress parsing, cancel + cleanup
│  ├─ filemanager.ts         Download Manager engine: probing, multi-connection (Range) downloads, pause/resume, queue
│  └─ store.ts               settings.json and history.json in %APPDATA%/Clipdock
├─ shared/                   Types shared by both processes (types.ts, api.ts)
├─ src/                      Renderer (React + Tailwind)
│  ├─ App.tsx                Shell: sidebar tabs, tool status, toasts, job state
│  ├─ views/                 DownloaderView · FilesView · HistoryView · SettingsView · AboutView
│  ├─ components/            QualityDropdown · DownloadCard · FileCard · ProgressBar · Toast
│  └─ lib/                   Formatting and default-quality helpers
├─ scripts/fetch-binaries.mjs  Downloads yt-dlp.exe, ffmpeg.exe, ffprobe.exe into resources/bin
├─ resources/bin/            Binaries bundled into the installer (git-ignored)
└─ build/icon.png            App and installer icon
```

**How a download works:** the UI calls `window.api.info.fetch(url)` → main runs `yt-dlp -J` → `formats.ts` builds
three option lists (video + audio, video only, audio only) with exact or estimated sizes. Clicking **Download**
opens the native Save dialog, then main spawns yt-dlp with a custom `--progress-template`, parses it into
percent / speed / bytes / ETA, and streams `download:progress` events to the UI. FFmpeg merges or converts
after the streams finish. The finished file is recorded in History.

## Download Manager (any file, not just video)

The **Download Manager** tab downloads anything reachable by a direct link: installers, archives, PDFs, disk images…

- **Multi-connection acceleration:** when the server supports HTTP Range requests, the file is split into up to 16 parts
  downloaded in parallel and written into one pre-allocated file.
- **Pause / resume / retry** for resumable servers; automatic retry with back-off if a connection drops.
- **Queue:** paste many links (one per line) to queue them all into the default folder; only N download at once
  (Settings → Simultaneous file downloads).
- **Smart naming:** the file name comes from `Content-Disposition`, the final URL after redirects, or the content type, and is editable.
- **Cross-links:** a link yt-dlp can't read offers *Download as a file*; a web page pasted into the Download Manager offers *Open in Downloader*.
- Servers without Range support still work, with a single connection and no pause.

Known limits: downloads in progress stop (and partial files are removed) when the app is closed; resuming after a restart isn't supported yet.
Only http/https links are accepted; sites that need a login or cookies aren't supported.

## Run locally

Requirements: Windows 10/11, [Node.js 20+](https://nodejs.org).

```bash
npm install
npm run fetch-binaries   # one-time: downloads yt-dlp.exe + ffmpeg.exe + ffprobe.exe into resources/bin
npm run dev              # Vite + TypeScript watch + Electron with hot reload
```

No `fetch-binaries`? Install them system-wide instead and Clipdock will find them on PATH:
`winget install yt-dlp.yt-dlp` and `winget install Gyan.FFmpeg`. You can also pick custom locations in **Settings**.

Other scripts: `npm run typecheck`, `npm run build`, `npm start` (production build, no installer).

## Build the Windows installer

```bash
npm install
npm run dist
```

This fetches the binaries, builds the UI and main process, and runs electron-builder (NSIS).
The installer is written to `release/Clipdock-Setup-1.1.0.exe`. It lets the user choose the install folder and
creates Desktop and Start Menu shortcuts. Build on Windows for best results (cross-building from macOS/Linux needs Wine).

## Notes

- **Updating yt-dlp:** sites change often. *Settings → Update* downloads the newest yt-dlp into `%APPDATA%/Clipdock/bin`
  (the install folder is read-only for normal users) and takes priority over the bundled copy.
- **Code signing:** unsigned installers trigger Windows SmartScreen. To sign, add `win.certificateFile` / `certificatePassword`
  (or Azure Trusted Signing) to the `build` block in `package.json`.
- **Licensing:** FFmpeg (GPL/LGPL builds) and yt-dlp (Unlicense) have their own licenses; review them before distributing.
- Download only content you own or have permission to save.
