import { app } from "electron";
import fs from "fs";
import path from "path";
import type { HistoryItem, Settings } from "../shared/types";

const defaults = (): Settings => ({
  downloadDir: app.getPath("downloads"),
  defaultMode: "video-audio",
  defaultQuality: "best",
  audioFormat: "mp3",
  ytdlpPath: "",
  ffmpegPath: "",
  connections: 8,
  maxConcurrent: 3,
});

const file = (name: string) => path.join(app.getPath("userData"), name);

function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file(name), "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJson(name: string, data: unknown) {
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  const tmp = file(name) + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file(name));
}

export const getSettings = (): Settings => ({ ...defaults(), ...readJson<Partial<Settings>>("settings.json", {}) });

export function setSettings(patch: Partial<Settings>): Settings {
  const next = { ...getSettings(), ...patch };
  writeJson("settings.json", next);
  return next;
}

export const getHistory = (): HistoryItem[] => readJson<HistoryItem[]>("history.json", []);

export function addHistory(item: HistoryItem) {
  writeJson("history.json", [item, ...getHistory()].slice(0, 500));
}

export function removeHistory(id: string): HistoryItem[] {
  const next = getHistory().filter((h) => h.id !== id);
  writeJson("history.json", next);
  return next;
}

export const clearHistory = () => writeJson("history.json", []);
