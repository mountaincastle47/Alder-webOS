import type { Profile, ProfileSettings } from "./types";

const STORAGE_KEY = "alder_profiles_v1";
const ACTIVE_KEY = "alder_active_profile_v1";
const RECENT_SEARCH_PREFIX = "alder_recent_search_";

export const MAX_PROFILES = 5;

export const UI_SCALE_OPTIONS = [75, 85, 100, 125, 150, 175, 200, 225] as const;

export function normalizeUiScale(value?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 100;
  return Math.min(225, Math.max(75, Math.round(value)));
}

export const PROFILE_COLORS = [
  "#6B8AFF",
  "#E879A0",
  "#4ADE80",
  "#FBBF24",
  "#A78BFA",
];

export function defaultSettings(): ProfileSettings {
  return {
    appLanguage:
      typeof navigator !== "undefined" && (navigator.language || "").toLowerCase().startsWith("ko")
        ? "ko"
        : "en",
    streamPreference: "best_picture",
    streamSortOrder: "quality_size",
    autoPlayBest: true,
    autoSwitchOnBuffer: true,
    ...(__NO_P2P__ ? {} : { disableP2P: true }),
    webosCodecSafe: true,
    autoSyncSubs: true,
    oledMode: false,
    uiScale: 100,
    autoHideNav: false,
    ratingsDisplay: "both",
    posterRatings: true,
    rpdbApiKey: "",
    tmdbApiKey: "",
    mdblistApiKey: "",
    metadataLanguage: "en-US",
    heroSource: "cinemeta",
    mdblistHeroUrl: "",
    audioLangs: "eng,en,jpn,ja,und",
    audioDubPreference: "original",
    subLangs: "eng,en",
    rejectSubWords: "signs,songs,forced",
    subPos: 90,
    subScale: 1.0,
    subColor: "#FFFFFF",
    autoSkipIntro: false,
    autoSkipBinge: true,
    autoSkipMode: "verified_only",
    autoSkipOutro: false,
    autoSkipOutroBinge: true,
    autoSkipOutroMode: "verified_only",
    showSkipNotifications: true,
    ...(__NO_P2P__ ? {} : { streamingServerUrl: "http://127.0.0.1:11470" }),
    firstRunDone: false,
  };
}

export function loadProfiles(): Profile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Profile[];
    return parsed.map((p) => ({
      ...p,
      settings: { ...defaultSettings(), ...(p.settings || {}) },
    }));
  } catch {
    return [];
  }
}

export function saveProfiles(profiles: Profile[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles.slice(0, MAX_PROFILES)));
}

export function getActiveProfileId(): string | null {
  return localStorage.getItem(ACTIVE_KEY);
}

export function setActiveProfileId(id: string | null): void {
  if (id) localStorage.setItem(ACTIVE_KEY, id);
  else localStorage.removeItem(ACTIVE_KEY);
}

/**
 * Pure-JS SHA-256 fallback for environments where `crypto.subtle` is unavailable
 * (e.g., `file://` origin in LG webOS 6.0 / Chromium 79).
 */
export function sha256HexFallback(ascii: string): string {
  function rightRotate(value: number, amount: number): number {
    return (value >>> amount) | (value << (32 - amount));
  }

  // Encode UTF-8 string into bytes
  const bytes: number[] = [];
  for (let i = 0; i < ascii.length; i++) {
    let code = ascii.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }

  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
  bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

  const hash = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  const w = new Array<number>(64);
  for (let i = 0; i < bytes.length; i += 64) {
    for (let t = 0; t < 16; t++) {
      w[t] =
        (bytes[i + t * 4] << 24) |
        (bytes[i + t * 4 + 1] << 16) |
        (bytes[i + t * 4 + 2] << 8) |
        bytes[i + t * 4 + 3];
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rightRotate(w[t - 15], 7) ^ rightRotate(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rightRotate(w[t - 2], 17) ^ rightRotate(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }

    let [a, b, c, d, e, f, g, h] = hash;
    for (let t = 0; t < 64; t++) {
      const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + k[t] + w[t]) | 0;
      const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    hash[0] = (hash[0] + a) | 0;
    hash[1] = (hash[1] + b) | 0;
    hash[2] = (hash[2] + c) | 0;
    hash[3] = (hash[3] + d) | 0;
    hash[4] = (hash[4] + e) | 0;
    hash[5] = (hash[5] + f) | 0;
    hash[6] = (hash[6] + g) | 0;
    hash[7] = (hash[7] + h) | 0;
  }

  return hash.map((n) => (n >>> 0).toString(16).padStart(8, "0")).join("");
}

export async function hashPin(pin: string): Promise<string> {
  const input = `alder:${pin}`;
  if (typeof crypto !== "undefined" && crypto.subtle && typeof crypto.subtle.digest === "function") {
    try {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      // Fall through to pure-JS implementation
    }
  }
  return sha256HexFallback(input);
}

export async function verifyPin(pin: string, expectedHash?: string): Promise<boolean> {
  if (!expectedHash) return true;
  const h = await hashPin(pin);
  return h === expectedHash;
}

export function createProfile(input: {
  name: string;
  authKey: string;
  email?: string;
  color?: string;
  pinHash?: string;
  shareStreams?: boolean;
}): Profile {
  const existing = loadProfiles();
  if (existing.length >= MAX_PROFILES) {
    throw new Error(`Maximum of ${MAX_PROFILES} profiles reached`);
  }
  const usedIds = new Set(existing.map((p) => p.id));
  let nextNum = 1;
  while (usedIds.has(String(nextNum))) nextNum++;

  const profile: Profile = {
    id: String(nextNum),
    name: input.name.trim() || `Profile ${nextNum}`,
    color: input.color || PROFILE_COLORS[(nextNum - 1) % PROFILE_COLORS.length],
    authKey: input.authKey,
    email: input.email,
    pinHash: input.pinHash,
    shareStreams: input.shareStreams ?? false,
    settings: defaultSettings(),
  };

  saveProfiles([...existing, profile]);
  setActiveProfileId(profile.id);
  return profile;
}

export function updateProfile(updated: Profile): void {
  const list = loadProfiles().map((p) => (p.id === updated.id ? updated : p));
  saveProfiles(list);
}

export function deleteProfile(id: string): void {
  const list = loadProfiles().filter((p) => p.id !== id);
  saveProfiles(list);
  localStorage.removeItem(`${RECENT_SEARCH_PREFIX}${id}`);
  if (getActiveProfileId() === id) {
    setActiveProfileId(list[0]?.id ?? null);
  }
}

const TITLE_SUB_LANG_PREFIX = "alder_title_sub_lang_";
const TITLE_AUDIO_LANG_PREFIX = "alder_title_audio_lang_";
const TITLE_SPEED_PREFIX = "alder_title_speed_";
const WATCHED_PREFIX = "alder_watched_";

export function canonicalTitleKey(metaId?: string | null, videoId?: string | null): string {
  const raw = (metaId || videoId || "").trim();
  if (!raw) return "";
  if (/^tt\d+/i.test(raw)) return raw.split(":")[0].toLowerCase();
  if (videoId && /^tt\d+/i.test(videoId.trim())) return videoId.trim().split(":")[0].toLowerCase();
  const parts = raw.split(":");
  if (parts.length >= 3 && /^\d+$/.test(parts[parts.length - 1]) && /^\d+$/.test(parts[parts.length - 2])) {
    return parts.slice(0, -2).join(":");
  }
  return raw;
}

export function getTitleAudioLang(profileId: string, metaId: string): string | null {
  try {
    const canon = canonicalTitleKey(metaId);
    return (
      localStorage.getItem(`${TITLE_AUDIO_LANG_PREFIX}${profileId}_${canon}`) ??
      (canon !== metaId ? localStorage.getItem(`${TITLE_AUDIO_LANG_PREFIX}${profileId}_${metaId}`) : null)
    );
  } catch {
    return null;
  }
}

export function setTitleAudioLang(profileId: string, metaId: string, langCode: string | null): void {
  try {
    const canon = canonicalTitleKey(metaId);
    const key = `${TITLE_AUDIO_LANG_PREFIX}${profileId}_${canon}`;
    if (langCode) localStorage.setItem(key, langCode);
    else localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function getTitleSubLang(profileId: string, metaId: string): string | null {
  try {
    const canon = canonicalTitleKey(metaId);
    return (
      localStorage.getItem(`${TITLE_SUB_LANG_PREFIX}${profileId}_${canon}`) ??
      (canon !== metaId ? localStorage.getItem(`${TITLE_SUB_LANG_PREFIX}${profileId}_${metaId}`) : null)
    );
  } catch {
    return null;
  }
}

export function setTitleSubLang(profileId: string, metaId: string, langCode: string | null): void {
  try {
    const canon = canonicalTitleKey(metaId);
    const key = `${TITLE_SUB_LANG_PREFIX}${profileId}_${canon}`;
    if (langCode) localStorage.setItem(key, langCode);
    else localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function getTitleSpeed(profileId: string, metaId: string): number {
  try {
    const canon = canonicalTitleKey(metaId);
    const raw = localStorage.getItem(`${TITLE_SPEED_PREFIX}${profileId}_${canon}`);
    if (!raw) return 1.0;
    const val = parseFloat(raw);
    return Number.isFinite(val) ? Math.min(2.0, Math.max(0.25, val)) : 1.0;
  } catch {
    return 1.0;
  }
}

export function setTitleSpeed(profileId: string, metaId: string, speed: number): void {
  try {
    const canon = canonicalTitleKey(metaId);
    const key = `${TITLE_SPEED_PREFIX}${profileId}_${canon}`;
    const clamped = Number.isFinite(speed) ? Math.min(2.0, Math.max(0.25, Math.round(speed * 20) / 20)) : 1.0;
    if (Math.abs(clamped - 1.0) < 0.01) localStorage.removeItem(key);
    else localStorage.setItem(key, String(clamped));
  } catch {
    // ignore
  }
}

export function getWatchedVideoIds(profileId: string, metaId: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${WATCHED_PREFIX}${profileId}_${metaId}`);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

export function setWatchedVideoIds(profileId: string, metaId: string, ids: string[], watched: boolean): Set<string> {
  const cur = getWatchedVideoIds(profileId, metaId);
  for (const id of ids) {
    if (watched) cur.add(id);
    else cur.delete(id);
  }
  try {
    localStorage.setItem(`${WATCHED_PREFIX}${profileId}_${metaId}`, JSON.stringify(Array.from(cur)));
  } catch {
    // ignore
  }
  return cur;
}

export function getRecentSearches(profileId: string): string[] {
  try {
    const raw = localStorage.getItem(`${RECENT_SEARCH_PREFIX}${profileId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(profileId: string, query: string): string[] {
  const q = query.trim();
  if (!q) return getRecentSearches(profileId);
  const next = [q, ...getRecentSearches(profileId).filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 10);
  localStorage.setItem(`${RECENT_SEARCH_PREFIX}${profileId}`, JSON.stringify(next));
  return next;
}
