import type { DownloadMode, QualityOption, QualityPreference } from "../../shared/types";

export const MODE_LABEL: Record<DownloadMode | "file", string> = {
  file: "File",
  "video-audio": "Video + audio",
  "video-only": "Video only",
  "audio-only": "Audio only",
};

/** Picks the option closest to (but not above) the preferred resolution; audio defaults to the best bitrate. */
export function pickDefault(options: QualityOption[], pref: QualityPreference): string {
  if (!options.length) return "";
  if (pref === "best" || options[0].height === undefined) return options[0].id;
  const target = Number(pref);
  return (options.find((o) => (o.height ?? 0) <= target) ?? options[options.length - 1]).id;
}
