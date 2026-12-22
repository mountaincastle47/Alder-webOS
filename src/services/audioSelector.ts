import { findWorldLang, parseLangPrefs } from "./languages";

export interface AudioTrackCandidate {
  id: number;
  lang: string;
  label?: string;
}

/**
 * Picks the best embedded audio track index using per-title memory, dub preference
 * (original language vs dubbed language vs file default), and preferred audio languages.
 */
export function pickBestAudioTrackIndex(
  tracks: AudioTrackCandidate[],
  opts: {
    audioLangs?: string;
    dubPreference?: "original" | "dub" | "none";
    originalLang?: string | null;
    rememberedAudioLang?: string | null;
  }
): number | null {
  if (!tracks || tracks.length <= 1) return null;

  const norm = (raw: string): string => {
    const clean = (raw || "").trim().toLowerCase();
    if (!clean) return "und";
    const found = findWorldLang(clean);
    return found ? found.code : clean;
  };

  // 1. Per-title remembered audio language always wins
  if (opts.rememberedAudioLang) {
    const rem = norm(opts.rememberedAudioLang);
    if (rem && rem !== "und") {
      const idx = tracks.findIndex((t) => norm(t.lang) === rem);
      if (idx >= 0) return tracks[idx].id;
    }
  }

  const dubPref = opts.dubPreference ?? "original";
  if (dubPref === "none") return null;

  // 2. Original language first when requested
  if (dubPref === "original" && opts.originalLang) {
    const orig = norm(opts.originalLang);
    if (orig && orig !== "und") {
      const idx = tracks.findIndex((t) => norm(t.lang) === orig);
      if (idx >= 0) return tracks[idx].id;
    }
  }

  // 3. Preferred languages in priority order
  const prefs = parseLangPrefs(opts.audioLangs || "eng,en");
  for (let p = 0; p < prefs.length; p++) {
    const code = prefs[p];
    if (!code || code === "und") continue;
    const idx = tracks.findIndex((t) => norm(t.lang) === code);
    if (idx >= 0) return tracks[idx].id;
  }

  // 4. Fallback to original language if dub wasn't available
  if (dubPref === "dub" && opts.originalLang) {
    const orig = norm(opts.originalLang);
    if (orig && orig !== "und") {
      const idx = tracks.findIndex((t) => norm(t.lang) === orig);
      if (idx >= 0) return tracks[idx].id;
    }
  }

  return null;
}
