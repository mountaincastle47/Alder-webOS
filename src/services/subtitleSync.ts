import { CP949_TABLE } from "./cp949Table";

const SYNC_CACHE_PREFIX = "alder_sub_sync_v3_";

export interface CachedSyncEntry {
  offsetSec: number;
  scale: number;
}

export function getCachedSyncEntry(key: string): CachedSyncEntry | null {
  try {
    const raw = localStorage.getItem(`${SYNC_CACHE_PREFIX}${key}`);
    if (raw === null) return null;
    if (raw.startsWith("{")) {
      const obj = JSON.parse(raw) as { d?: number; s?: number };
      if (typeof obj.d === "number" && Number.isFinite(obj.d)) {
        const sc = typeof obj.s === "number" && Number.isFinite(obj.s) ? obj.s : 1.0;
        return { offsetSec: obj.d, scale: sc };
      }
      return null;
    }
    const val = parseFloat(raw);
    return Number.isFinite(val) ? { offsetSec: val, scale: 1.0 } : null;
  } catch {
    return null;
  }
}

export function setCachedSyncEntry(key: string, offsetSec: number, scale = 1.0): void {
  try {
    if (!Number.isFinite(offsetSec)) return;
    const d = Math.round(offsetSec * 1000) / 1000;
    const s = Number.isFinite(scale) ? Math.round(scale * 100000) / 100000 : 1.0;
    localStorage.setItem(`${SYNC_CACHE_PREFIX}${key}`, JSON.stringify({ d, s }));
  } catch {
    // ignore quota errors
  }
}

export function getCachedSyncOffset(key: string): number | null {
  const entry = getCachedSyncEntry(key);
  return entry ? entry.offsetSec : null;
}

export function setCachedSyncOffset(key: string, offsetSec: number): void {
  setCachedSyncEntry(key, offsetSec, 1.0);
}

export function clearCachedSyncOffset(key: string): void {
  try {
    localStorage.removeItem(`${SYNC_CACHE_PREFIX}${key}`);
  } catch {
    // ignore
  }
}

export interface SubtitleCue {
  start: number; // seconds
  end: number; // seconds
  text: string;
}

export interface SyncResult {
  offsetSec: number;
  scale: number;
  confidence: number;
  applied: boolean;
  elapsedMs: number;
}

/**
 * Extracts an optional `?senc=<hint>` query param and strips Stremio's `/subencoding-[^/]+/`
 * server-side transcoder segment (which corrupts legacy CP949/EUC-KR and other non-UTF-8 files
 * into U+FFFD) so we download untouched original bytes.
 */
export function rawSubtitleUrl(url: string): { url: string; sencHint?: string } {
  let sencHint: string | undefined;
  const qIdx = url.indexOf("?");
  if (qIdx !== -1) {
    const hashIdx = url.indexOf("#", qIdx + 1);
    const query = url.slice(qIdx + 1, hashIdx !== -1 ? hashIdx : url.length);
    const parts = query.split("&");
    for (let i = 0; i < parts.length; i++) {
      const eq = parts[i].indexOf("=");
      if (eq > 0 && parts[i].slice(0, eq).toLowerCase() === "senc") {
        const val = parts[i].slice(eq + 1).trim().toLowerCase();
        if (val) {
          sencHint = val;
          break;
        }
      }
    }
  }
  const stripped = url.replace(/\/subencoding-[^/]+\//, "/");
  return { url: stripped, sencHint };
}

function decodeCp949Table(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];
    if (b < 0x80) {
      out += String.fromCharCode(b);
      i++;
    } else if (b >= 0x81 && b <= 0xfe && i + 1 < bytes.length) {
      const trail = bytes[i + 1];
      if (trail >= 0x41 && trail <= 0xfe) {
        const idx = (b - 0x81) * 190 + (trail - 0x41);
        out += CP949_TABLE.charAt(idx) || "\uFFFD";
        i += 2;
      } else {
        out += "\uFFFD";
        i++;
      }
    } else {
      out += "\uFFFD";
      i++;
    }
  }
  return out;
}

function mapCharsetLabel(label: string): string {
  const l = label.trim().toLowerCase();
  if (l === "cp949" || l === "ms949" || l === "windows-949" || l === "x-windows-949" || l === "euc-kr") return "euc-kr";
  if (l === "cp1250") return "windows-1250";
  if (l === "cp1251") return "windows-1251";
  if (l === "cp1252") return "windows-1252";
  if (l === "cp1253") return "windows-1253";
  if (l === "cp1254") return "windows-1254";
  if (l === "cp1255") return "windows-1255";
  if (l === "cp1256") return "windows-1256";
  if (l === "cp1257") return "windows-1257";
  if (l === "cp1258") return "windows-1258";
  if (l === "cp932" || l === "ms932" || l === "sjis" || l === "shift_jis" || l === "shift-jis") return "shift_jis";
  if (l === "cp936" || l === "ms936" || l === "gb2312" || l === "gbk") return "gb18030";
  if (l === "cp950" || l === "ms950") return "big5";
  if (l === "cp874" || l === "tis-620") return "windows-874";
  return l;
}

function baseLangCode(lang?: string): string {
  if (!lang) return "";
  const raw = lang.trim().toLowerCase().split(/[-_]/)[0];
  if (raw === "kor" || raw === "korean") return "ko";
  if (raw === "jpn" || raw === "japanese") return "ja";
  if (raw === "zho" || raw === "chi" || raw === "chs" || raw === "cht" || raw === "zht" || raw === "zhe" || raw === "zhc") return "zh";
  if (raw === "rus" || raw === "russian") return "ru";
  if (raw === "ukr" || raw === "ukrainian") return "uk";
  if (raw === "bul" || raw === "srp" || raw === "mkd" || raw === "bel") return raw;
  if (raw === "ara" || raw === "fas" || raw === "per" || raw === "urd") return "ar";
  if (raw === "heb" || raw === "yid") return "he";
  if (raw === "ell" || raw === "gre") return "el";
  if (raw === "tur" || raw === "aze") return "tr";
  if (raw === "pol" || raw === "ces" || raw === "cze" || raw === "slk" || raw === "slo" || raw === "hun" || raw === "ron" || raw === "rum" || raw === "hrv" || raw === "slv" || raw === "bos" || raw === "sqi" || raw === "alb") return "pl";
  if (raw === "tha") return "th";
  if (raw === "vie") return "vi";
  if (raw === "lit" || raw === "lav" || raw === "est") return "lt";
  return raw;
}

function charsetsForLang(lang?: string): string[] {
  const b = baseLangCode(lang);
  const raw = (lang || "").toLowerCase();
  if (b === "ko") return ["euc-kr"];
  if (b === "ja") return ["shift_jis", "euc-jp"];
  if (b === "zh") {
    return /tw|hk|hant|zht|cht|big5/.test(raw) ? ["big5", "gb18030"] : ["gb18030", "big5"];
  }
  if (b === "uk") return ["windows-1251", "koi8-u", "koi8-r", "iso-8859-5"];
  if (b === "ru" || b === "bul" || b === "srp" || b === "mkd" || b === "bel") return ["windows-1251", "koi8-r", "iso-8859-5"];
  if (b === "ar") return ["windows-1256", "iso-8859-6"];
  if (b === "he") return ["windows-1255", "iso-8859-8"];
  if (b === "el") return ["windows-1253", "iso-8859-7"];
  if (b === "tr") return ["windows-1254", "iso-8859-9"];
  if (b === "pl") return ["windows-1250", "iso-8859-2"];
  if (b === "th") return ["windows-874"];
  if (b === "vi") return ["windows-1258"];
  if (b === "lt") return ["windows-1257", "iso-8859-13"];
  return ["windows-1252", "iso-8859-15"];
}

function tryDecode(bytes: Uint8Array, encoding: string): string | null {
  if (encoding === "euc-kr") {
    try {
      const s = new TextDecoder("euc-kr").decode(bytes);
      if (s.indexOf("\uFFFD") === -1) return s;
    } catch {
      // fall back to pure-JS CP949 table
    }
    return decodeCp949Table(bytes);
  }
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return null;
  }
}

function countReplacementChars(s: string): number {
  let c = 0;
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) === 0xfffd) c++;
  }
  return c;
}

function cp1252CharToByte(cp: number): number {
  if (cp <= 0xff) return cp;
  if (cp === 0x20ac) return 0x80;
  if (cp === 0x201a) return 0x82;
  if (cp === 0x0192) return 0x83;
  if (cp === 0x201e) return 0x84;
  if (cp === 0x2026) return 0x85;
  if (cp === 0x2020) return 0x86;
  if (cp === 0x2021) return 0x87;
  if (cp === 0x02c6) return 0x88;
  if (cp === 0x2030) return 0x89;
  if (cp === 0x0160) return 0x8a;
  if (cp === 0x2039) return 0x8b;
  if (cp === 0x0152) return 0x8c;
  if (cp === 0x017d) return 0x8e;
  if (cp === 0x2018) return 0x91;
  if (cp === 0x2019) return 0x92;
  if (cp === 0x201c) return 0x93;
  if (cp === 0x201d) return 0x94;
  if (cp === 0x2022) return 0x95;
  if (cp === 0x2013) return 0x96;
  if (cp === 0x2014) return 0x97;
  if (cp === 0x02dc) return 0x98;
  if (cp === 0x2122) return 0x99;
  if (cp === 0x0161) return 0x9a;
  if (cp === 0x203a) return 0x9b;
  if (cp === 0x0153) return 0x9c;
  if (cp === 0x017e) return 0x9e;
  if (cp === 0x0178) return 0x9f;
  return -1;
}

function maybeRepairMojibake(text: string, lang?: string): string {
  let hasHigh = false;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) >= 0x80) {
      hasHigh = true;
      break;
    }
  }
  if (!hasHigh) return text;
  const raw = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const b = cp1252CharToByte(text.charCodeAt(i));
    if (b === -1) return text;
    raw[i] = b;
  }
  try {
    const reUtf8 = new TextDecoder("utf-8", { fatal: true }).decode(raw);
    if (reUtf8.length < text.length) return reUtf8;
  } catch {
    // not double-encoded UTF-8
  }
  const b = baseLangCode(lang);
  if (b === "ko" || b === "ja" || b === "zh" || b === "ru" || b === "ar" || b === "he" || b === "el" || b === "th") {
    const cs = charsetsForLang(lang)[0];
    const reLeg = tryDecode(raw, cs);
    if (reLeg && countReplacementChars(reLeg) === 0 && reLeg.length <= text.length) {
      return reLeg;
    }
  }
  return text;
}

function detectBomlessUtf16(bytes: Uint8Array): string | null {
  const n = Math.min(bytes.length, 400) & ~1;
  if (n < 8) return null;
  let even = 0;
  let odd = 0;
  for (let i = 0; i < n; i++) {
    if (bytes[i] === 0) {
      if (i % 2 === 0) even++;
      else odd++;
    }
  }
  const half = n / 2;
  if (odd >= half * 0.3 && even === 0) return new TextDecoder("utf-16le").decode(bytes);
  if (even >= half * 0.3 && odd === 0) return new TextDecoder("utf-16be").decode(bytes);
  return null;
}

/**
 * Decodes subtitle bytes cleanly across all world languages:
 * UTF-16 BOM, BOM-less UTF-16, strict UTF-8 (with BOM stripped) + mojibake repair,
 * optional `?senc=` hint, language-profiled legacy encodings, and pure-JS CP949 table fallback.
 */
export function decodeSubtitleBytes(bytes: Uint8Array, lang?: string, sencHint?: string): string {
  if (bytes.length === 0) return "";
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2)).replace(/^\uFEFF/, "");
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2)).replace(/^\uFEFF/, "");
  }
  const body =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
      ? bytes.subarray(3)
      : bytes;

  const u16 = detectBomlessUtf16(body);
  if (u16 !== null) return u16.replace(/^\uFEFF/, "");

  try {
    const utf8 = new TextDecoder("utf-8", { fatal: true }).decode(body);
    return maybeRepairMojibake(utf8, lang).replace(/^\uFEFF/, "");
  } catch {
    // Legacy non-UTF-8 subtitle
  }

  const candidates: string[] = [];
  if (sencHint) {
    const mapped = mapCharsetLabel(sencHint);
    if (mapped !== "utf-8") candidates.push(mapped);
  }
  const langCs = charsetsForLang(lang);
  for (let i = 0; i < langCs.length; i++) {
    if (candidates.indexOf(langCs[i]) === -1) candidates.push(langCs[i]);
  }
  const fallbacks = [
    "euc-kr", "windows-1252", "shift_jis", "gb18030", "big5",
    "windows-1251", "windows-1256", "windows-1255", "windows-1253",
    "windows-1254", "windows-1250", "windows-874", "windows-1258", "windows-1257",
  ];
  for (let i = 0; i < fallbacks.length; i++) {
    if (candidates.indexOf(fallbacks[i]) === -1) candidates.push(fallbacks[i]);
  }

  let bestText = "";
  let bestBad = Number.POSITIVE_INFINITY;
  for (let i = 0; i < candidates.length; i++) {
    const dec = tryDecode(body, candidates[i]);
    if (dec === null) continue;
    const bad = countReplacementChars(dec);
    if (bad === 0) return dec.replace(/^\uFEFF/, "");
    if (bad < bestBad) {
      bestBad = bad;
      bestText = dec;
    }
  }
  if (bestText) return bestText.replace(/^\uFEFF/, "");
  return new TextDecoder("latin1").decode(body).replace(/^\uFEFF/, "");
}

function parseTimestamp(raw: string): number {
  const clean = raw.trim().replace(",", ".");
  const parts = clean.split(":");
  if (parts.length === 3) {
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    const s = parseFloat(parts[2]) || 0;
    return h * 3600 + m * 60 + s;
  }
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10) || 0;
    const s = parseFloat(parts[1]) || 0;
    return m * 60 + s;
  }
  return parseFloat(clean) || 0;
}

function formatSrtTs(sec: number): string {
  const safe = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(safe / 3_600_000);
  const m = Math.floor((safe % 3_600_000) / 60_000);
  const s = Math.floor((safe % 60_000) / 1_000);
  const ms = safe % 1_000;
  return (
    String(h).padStart(2, "0") +
    ":" +
    String(m).padStart(2, "0") +
    ":" +
    String(s).padStart(2, "0") +
    "," +
    String(ms).padStart(3, "0")
  );
}

const INLINE_TIMING_RE = /((?:\d{1,2}:)?\d{1,2}:\d{2}[,.]\d{1,3})\s*(?:--->|-->|>>>|->|=>)\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[,.]\d{1,3})/g;

export function sanitizeSrtOrVtt(input: string): string {
  const normalized = input.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const out: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    INLINE_TIMING_RE.lastIndex = 0;
    let m = INLINE_TIMING_RE.exec(rawLine);
    if (!m) {
      out.push(rawLine);
      continue;
    }

    let cursor = 0;
    let firstPrefix = "";
    let lastTimingIdx = -1;
    let matchCount = 0;
    while (m) {
      const prefix = rawLine.slice(cursor, m.index).trim();
      if (matchCount === 0) firstPrefix = prefix;
      matchCount++;
      const s = parseTimestamp(m[1]);
      const e = Math.max(s, parseTimestamp(m[2]));
      const timingLine = `${formatSrtTs(s)} --> ${formatSrtTs(e)}`;
      if (prefix) {
        out.push(prefix);
        out.push("");
      } else if (out.length > 0) {
        const prev = out[out.length - 1].trim();
        if (prev && !/^\d+$/.test(prev)) {
          out.push("");
        }
      }
      lastTimingIdx = out.length;
      out.push(timingLine);
      cursor = m.index + m[0].length;
      m = INLINE_TIMING_RE.exec(rawLine);
    }
    const tail = rawLine.slice(cursor).trim();
    if (tail) {
      if (
        matchCount === 1 &&
        !firstPrefix &&
        lastTimingIdx !== -1 &&
        /^(?:(?:align|position|line|size|vertical|region):\S+\s*)+$/i.test(tail)
      ) {
        out[lastTimingIdx] = `${out[lastTimingIdx]} ${tail}`;
      } else {
        out.push(tail);
      }
    }
  }

  return out.join("\n");
}

function cleanCueText(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\{\\[^}]+\}/g, "")
    .replace(INLINE_TIMING_RE, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r/g, "")
    .trim();
}

export function parseSrtOrVtt(input: string): SubtitleCue[] {
  const text = sanitizeSrtOrVtt(input);
  const blocks = text.split(/\n\s*\n/);
  const cues: SubtitleCue[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split("\n").map((l) => l.trim());
    if (lines.length === 0) continue;
    if (lines[0].toUpperCase().startsWith("WEBVTT") || lines[0].toUpperCase().startsWith("NOTE")) {
      continue;
    }

    let tsIdx = -1;
    for (let j = 0; j < Math.min(3, lines.length); j++) {
      if (lines[j].indexOf("-->") !== -1) {
        tsIdx = j;
        break;
      }
    }
    if (tsIdx === -1) continue;

    const arrowParts = lines[tsIdx].split("-->");
    if (arrowParts.length < 2) continue;

    const start = parseTimestamp(arrowParts[0]);
    const endRaw = arrowParts[1].trim().split(/\s+/)[0];
    const end = parseTimestamp(endRaw);
    const body = cleanCueText(lines.slice(tsIdx + 1).join("\n"));

    if (body && end > start && Number.isFinite(start) && Number.isFinite(end)) {
      cues.push({ start, end, text: body });
    }
  }

  cues.sort((a, b) => a.start - b.start);
  return cues;
}

export function parseSmi(input: string): SubtitleCue[] {
  const text = input.replace(/^\uFEFF/, "");
  const syncRegex = /<sync\s+start\s*=\s*["']?(-?\d+)["']?[^>]*>([\s\S]*?)(?=<sync\s+start\s*=|<\/body>|$)/gi;
  const rawEvents: Array<{ start: number; text: string }> = [];
  let m: RegExpExecArray | null;

  while ((m = syncRegex.exec(text)) !== null) {
    const startMs = parseInt(m[1], 10);
    if (!Number.isFinite(startMs) || startMs < 0) continue;
    const body = cleanCueText(m[2]);
    rawEvents.push({ start: startMs / 1000, text: body });
  }

  const cues: SubtitleCue[] = [];
  for (let i = 0; i < rawEvents.length; i++) {
    const ev = rawEvents[i];
    if (!ev.text) continue;
    const nextStart = i + 1 < rawEvents.length ? rawEvents[i + 1].start : ev.start + 4.0;
    const end = Math.max(ev.start + 0.5, Math.min(nextStart, ev.start + 8.0));
    cues.push({ start: ev.start, end, text: ev.text });
  }

  cues.sort((a, b) => a.start - b.start);
  return cues;
}

export function parseSubtitleText(input: string): SubtitleCue[] {
  const trimmed = input.trim().slice(0, 1200).toLowerCase();
  if (trimmed.indexOf("<sami") !== -1 || trimmed.indexOf("<sync start=") !== -1) {
    const smi = parseSmi(input);
    if (smi.length > 0) return smi;
  }
  return parseSrtOrVtt(input);
}

export function applyScaleToCues(cues: SubtitleCue[], scale: number): SubtitleCue[] {
  if (!Number.isFinite(scale) || Math.abs(scale - 1.0) <= 0.005) return cues;
  return cues.map((c) => {
    const ns = Math.max(0, c.start * scale);
    const ne = Math.max(ns + 0.15, c.end * scale);
    return { start: ns, end: ne, text: c.text };
  });
}

export function extractEmbeddedTrackCues(track: TextTrack | null | undefined): SubtitleCue[] {
  if (!track || !track.cues || track.cues.length === 0) return [];
  const out: SubtitleCue[] = [];
  for (let i = 0; i < track.cues.length; i++) {
    const c = track.cues[i] as any;
    const start = Number(c.startTime);
    const end = Number(c.endTime);
    if (Number.isFinite(start) && Number.isFinite(end) && end > start + 0.08 && end - start <= 25) {
      out.push({ start, end, text: String(c.text || "") });
    }
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

export function findActiveCues(cues: SubtitleCue[], timeSec: number): string[] {
  if (cues.length === 0) return [];
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= timeSec) lo = mid + 1;
    else hi = mid - 1;
  }
  const active: string[] = [];
  const startIdx = Math.max(0, hi - 5);
  for (let i = startIdx; i <= Math.min(cues.length - 1, hi + 1); i++) {
    const c = cues[i];
    if (timeSec >= c.start && timeSec <= c.end) {
      active.push(c.text);
    }
  }
  return active;
}

function subsampleCuesSec<T>(cues: T[], maxCues: number): T[] {
  if (cues.length <= maxCues) return cues;
  const step = cues.length / maxCues;
  const out: T[] = new Array(maxCues);
  for (let i = 0; i < maxCues; i++) out[i] = cues[Math.floor(i * step)];
  return out;
}

function mergeSortedIntervalsSec(
  intervals: Array<{ s: number; e: number }>,
  offsetSec = 0
): { list: Array<{ s: number; e: number }>; total: number } {
  if (intervals.length === 0) return { list: [], total: 0 };
  const out: Array<{ s: number; e: number }> = [
    { s: intervals[0].s + offsetSec, e: intervals[0].e + offsetSec },
  ];
  for (let i = 1; i < intervals.length; i++) {
    const cs = intervals[i].s + offsetSec;
    const ce = intervals[i].e + offsetSec;
    const last = out[out.length - 1];
    if (cs <= last.e + 0.02) {
      if (ce > last.e) last.e = ce;
    } else {
      out.push({ s: cs, e: ce });
    }
  }
  let total = 0;
  for (let i = 0; i < out.length; i++) total += out[i].e - out[i].s;
  return { list: out, total };
}

function mergeIntervalsSec(intervals: Array<{ s: number; e: number }>): { list: Array<{ s: number; e: number }>; total: number } {
  if (intervals.length === 0) return { list: [], total: 0 };
  intervals.sort((a, b) => a.s - b.s);
  return mergeSortedIntervalsSec(intervals, 0);
}

function speechF1ScoreSec(
  refMerged: Array<{ s: number; e: number }>,
  refTotal: number,
  refStarts: number[],
  tgtScaled: Array<{ s: number; e: number }>,
  offsetSec: number
): { score: number; f1: number } {
  if (refMerged.length === 0 || tgtScaled.length === 0) return { score: 0, f1: 0 };
  const { list: tMerged, total: tTotal } = mergeSortedIntervalsSec(tgtScaled, offsetSec);

  let overlap = 0;
  let i = 0;
  let j = 0;
  while (i < refMerged.length && j < tMerged.length) {
    const a = refMerged[i];
    const b = tMerged[j];
    const s = a.s > b.s ? a.s : b.s;
    const e = a.e < b.e ? a.e : b.e;
    if (e > s) overlap += e - s;
    if (a.e < b.e) i++;
    else j++;
  }
  const f1 = (2 * overlap) / (refTotal + tTotal + 1e-6);

  let startSum = 0;
  let startW = 0;
  let endSum = 0;
  let rIdx = 0;
  for (let k = 0; k < tgtScaled.length; k++) {
    const ts = tgtScaled[k].s;
    const isTurn = k === 0 || ts - tgtScaled[k - 1].e >= 0.4;
    const w = isTurn ? 2.0 : 1.0;
    const s = ts + offsetSec;
    while (rIdx + 1 < refStarts.length && refStarts[rIdx + 1] < s) rIdx++;
    let bestErr = Math.abs(s - refStarts[rIdx]);
    if (rIdx + 1 < refStarts.length) {
      const nextErr = Math.abs(s - refStarts[rIdx + 1]);
      if (nextErr < bestErr) bestErr = nextErr;
    }
    if (bestErr < 0.45) startSum += w * (1 - bestErr / 0.45);
    startW += w;
    if (bestErr < 0.48) endSum += 1 - bestErr / 0.48;
  }
  const startMatch = startW > 0 ? startSum / startW : 0;
  const endMatch = endSum / tgtScaled.length;
  const onsetMatch = 0.82 * startMatch + 0.18 * endMatch;
  return { score: 0.50 * f1 + 0.50 * onsetMatch, f1 };
}

function refineOffsetWeightedMedianSec(
  refStarts: number[],
  tgtScaled: Array<{ s: number; e: number }>,
  baseOffsetSec: number
): number {
  if (refStarts.length === 0 || tgtScaled.length < 4) return baseOffsetSec;
  const residuals: Array<{ r: number; w: number }> = [];
  let rIdx = 0;
  for (let k = 0; k < tgtScaled.length; k++) {
    const ts = tgtScaled[k].s;
    const isTurn = k === 0 || ts - tgtScaled[k - 1].e >= 0.4;
    const w = isTurn ? 2.0 : 1.0;
    const s = ts + baseOffsetSec;
    while (rIdx + 1 < refStarts.length && refStarts[rIdx + 1] < s) rIdx++;
    let bestR = refStarts[rIdx] - s;
    if (rIdx + 1 < refStarts.length) {
      const r2 = refStarts[rIdx + 1] - s;
      if (Math.abs(r2) < Math.abs(bestR)) bestR = r2;
    }
    if (Math.abs(bestR) <= 0.45) residuals.push({ r: bestR, w });
  }
  if (residuals.length < 3) return baseOffsetSec;
  residuals.sort((a, b) => a.r - b.r);
  const med = residuals[Math.floor(residuals.length / 2)].r;
  const devs = residuals.map((x) => Math.abs(x.r - med)).sort((a, b) => a - b);
  const mad = devs[Math.floor(devs.length / 2)];
  const thresh = Math.max(0.08, 2.5 * mad);
  const filtered = residuals.filter((x) => Math.abs(x.r - med) <= thresh);
  let totalW = 0;
  for (let i = 0; i < filtered.length; i++) totalW += filtered[i].w;
  if (filtered.length === 0 || totalW <= 0) return baseOffsetSec;
  let acc = 0;
  for (let i = 0; i < filtered.length; i++) {
    acc += filtered[i].w;
    if (acc >= totalW * 0.5) return baseOffsetSec + filtered[i].r;
  }
  return baseOffsetSec + filtered[filtered.length - 1].r;
}

/**
 * 3-stage Multi-Anchor (start/mid/end) Vote Histogram + Speech-Onset-Weighted F1
 * + Weighted-Median Onset Residual Polish + PAL<->NTSC framerate detection (ALL cues, +-360s).
 * alignedTargetTime = targetTime * scale + offsetSec
 */
export function computeSubtitleOffset(
  targetCues: SubtitleCue[],
  refCues: SubtitleCue[],
  maxShiftSec = 360
): SyncResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (targetCues.length < 8 || refCues.length < 8) {
    return { offsetSec: 0, scale: 1, confidence: 0, applied: false, elapsedMs: 0 };
  }

  const rList = refCues.map((c) => ({ s: c.start, e: c.end })).sort((a, b) => a.s - b.s);
  const tList = targetCues.map((c) => ({ s: c.start, e: c.end })).sort((a, b) => a.s - b.s);
  const { list: rMerged, total: rTotal } = mergeIntervalsSec(rList.slice());
  if (rTotal < 4) {
    return { offsetSec: 0, scale: 1, confidence: 0, applied: false, elapsedMs: 0 };
  }
  const rStarts = rList.map((c) => c.s);

  const scales = [1.0, 25.0 / 23.976, 23.976 / 25.0, 25.0 / 24.0, 24.0 / 25.0];
  const binSec = 0.1;
  const numBins = Math.floor((maxShiftSec * 2) / binSec) + 1;
  const bins = new Float64Array(numBins);
  const smooth = new Float64Array(numBins);

  let bestScore = 0;
  let bestF1 = 0;
  let bestScale = 1.0;
  let bestOffset = 0;
  let bestSecond = 0;

  for (let si = 0; si < scales.length; si++) {
    const scale = scales[si];
    const tScaled = tList.map((c) => {
      const ns = c.s * scale;
      const ne = Math.max(ns + 0.1, c.e * scale);
      return { s: ns, e: ne };
    });

    bins.fill(0);
    let rLo = 0;
    for (let i = 0; i < tScaled.length; i++) {
      const ts = tScaled[i].s;
      const te = tScaled[i].e;
      const tm = (ts + te) * 0.5;
      while (rLo < rList.length && rList[rLo].s < ts - maxShiftSec - 5) rLo++;
      for (let j = rLo; j < rList.length && rList[j].s <= ts + maxShiftSec + 5; j++) {
        const rs = rList[j].s;
        const re = rList[j].e;
        const rm = (rs + re) * 0.5;
        const d1 = rs - ts;
        if (Math.abs(d1) <= maxShiftSec) {
          const idx = Math.floor((d1 + maxShiftSec + binSec * 0.5) / binSec);
          if (idx >= 0 && idx < numBins) bins[idx] += 2.0;
        }
        const d2 = rm - tm;
        if (Math.abs(d2) <= maxShiftSec) {
          const idx = Math.floor((d2 + maxShiftSec + binSec * 0.5) / binSec);
          if (idx >= 0 && idx < numBins) bins[idx] += 1.5;
        }
        const d3 = re - te;
        if (Math.abs(d3) <= maxShiftSec) {
          const idx = Math.floor((d3 + maxShiftSec + binSec * 0.5) / binSec);
          if (idx >= 0 && idx < numBins) bins[idx] += 1.0;
        }
      }
    }

    for (let i = 0; i < numBins; i++) {
      let v = bins[i];
      if (i >= 1) v += 0.75 * bins[i - 1];
      if (i + 1 < numBins) v += 0.75 * bins[i + 1];
      if (i >= 2) v += 0.25 * bins[i - 2];
      if (i + 2 < numBins) v += 0.25 * bins[i + 2];
      smooth[i] = v;
    }

    const peaks: Array<{ d: number; v: number }> = [];
    for (let i = 1; i < numBins - 1; i++) {
      if (smooth[i] > 2.0 && smooth[i] >= smooth[i - 1] && smooth[i] >= smooth[i + 1]) {
        peaks.push({ d: i * binSec - maxShiftSec, v: smooth[i] });
      }
    }
    peaks.sort((a, b) => b.v - a.v);

    const candidates: number[] = [];
    for (let i = 0; i < peaks.length; i++) {
      const d = peaks[i].d;
      if (!candidates.some((c) => Math.abs(c - d) < 1.2)) {
        candidates.push(d);
        if (candidates.length >= 6) break;
      }
    }
    if (si === 0 && !candidates.some((c) => Math.abs(c) < 1.2)) candidates.push(0);

    // Coarse-to-fine: 100ms sweep -> top 2 at 25ms -> winner at 10ms
    const coarseEvals: Array<{ d: number; sc: number; f1: number }> = [];
    for (let ci = 0; ci < candidates.length; ci++) {
      const cand = candidates[ci];
      let locSc = -1;
      let locF1 = 0;
      let locD = cand;
      for (let step = -3; step <= 3; step++) {
        const d = cand + step * 0.1;
        const r = speechF1ScoreSec(rMerged, rTotal, rStarts, tScaled, d);
        if (r.score > locSc) {
          locSc = r.score;
          locF1 = r.f1;
          locD = d;
        }
      }
      coarseEvals.push({ d: locD, sc: locSc, f1: locF1 });
    }

    coarseEvals.sort((a, b) => b.sc - a.sc);
    const evals: Array<{ d: number; sc: number; f1: number }> = [];
    for (let ci = 0; ci < coarseEvals.length; ci++) {
      const ce = coarseEvals[ci];
      if (ci < 2) {
        let locSc = ce.sc;
        let locF1 = ce.f1;
        let locD = ce.d;
        for (let step = -3; step <= 3; step++) {
          const d = ce.d + step * 0.025;
          const r = speechF1ScoreSec(rMerged, rTotal, rStarts, tScaled, d);
          if (r.score > locSc) {
            locSc = r.score;
            locF1 = r.f1;
            locD = d;
          }
        }
        evals.push({ d: locD, sc: locSc, f1: locF1 });
      } else {
        evals.push(ce);
      }
    }

    evals.sort((a, b) => b.sc - a.sc);
    if (evals.length > 0) {
      const top = evals[0];
      const medD = refineOffsetWeightedMedianSec(rStarts, tScaled, top.d);
      const medR = speechF1ScoreSec(rMerged, rTotal, rStarts, tScaled, medD);
      if (medR.score >= top.sc - 0.015) {
        top.d = medD;
        top.sc = Math.max(top.sc, medR.score);
        top.f1 = medR.f1;
      }
      const polishBase = top.d;
      for (let step = -2; step <= 2; step++) {
        const d = polishBase + step * 0.01;
        const r = speechF1ScoreSec(rMerged, rTotal, rStarts, tScaled, d);
        if (r.score > top.sc) {
          top.sc = r.score;
          top.f1 = r.f1;
          top.d = d;
        }
      }
      const runner = evals.slice(1).find((e) => Math.abs(e.d - top.d) >= 1.5);
      const second = runner ? runner.sc : 0;
      if (top.sc > bestScore) {
        bestScore = top.sc;
        bestF1 = top.f1;
        bestScale = scale;
        bestOffset = top.d;
        bestSecond = second;
      }
    }

    // Early-exit when native 1.0x scale already yields a strong unambiguous lock (5x faster)
    if (si === 0 && bestF1 >= 0.78 && bestScore >= 0.80) {
      const r1 = bestScore / Math.max(bestSecond, 0.05);
      if (r1 >= 1.15) break;
    }
  }

  const ratio = bestScore / Math.max(bestSecond, 0.05);
  const strongMatch = bestF1 >= 0.70 && bestScore >= 0.72 && ratio >= 1.03;
  const normalMatch = bestF1 >= 0.38 && bestScore >= 0.42 && ratio >= 1.15;
  const scaleChanged = Math.abs(bestScale - 1.0) > 0.005;
  const offsetChanged = Math.abs(bestOffset) >= 0.08;
  const roundedOffset = Math.round(bestOffset * 100) / 100;
  const elapsedMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0);

  return {
    offsetSec: roundedOffset,
    scale: bestScale,
    confidence: Number(Math.max(0, Math.min(1, bestScore)).toFixed(2)),
    applied: (strongMatch || normalMatch) && (scaleChanged || offsetChanged),
    elapsedMs,
  };
}

/**
 * Lightweight progressive 2-3 cue sequence fingerprinter for HTML5 `<video>.textTracks`
 * on LG webOS when no hash-matched reference addon subtitle is available.
 */
export class LiveWebOsCueSyncer {
  private extCues: SubtitleCue[] = [];
  private obs: Array<{ s: number; e: number }> = [];
  private prevTop: { d: number; n: number } | null = null;
  public locked = false;
  public offsetSec = 0;

  loadExternal(cues: SubtitleCue[]) {
    this.extCues = cues.slice().sort((a, b) => a.start - b.start);
    this.reset();
  }

  reset() {
    this.obs = [];
    this.prevTop = null;
    this.locked = false;
    this.offsetSec = 0;
  }

  onEmbeddedCue(startSec: number, endSec: number): { offsetSec: number; score: number; cues: number } | null {
    if (this.locked || this.extCues.length < 5) return null;
    if (!Number.isFinite(startSec) || startSec < 0) return null;
    const end = Number.isFinite(endSec) && endSec > startSec + 0.08 ? endSec : startSec + 1.8;
    if (end - startSec > 25) return null;

    if (this.obs.some((c) => Math.abs(c.s - startSec) < 0.08)) return null;
    if (this.obs.length > 0) {
      const last = this.obs[this.obs.length - 1].s;
      if (startSec < last - 2 || startSec > last + 45) {
        this.obs = [];
        this.prevTop = null;
      }
    }
    this.obs.push({ s: startSec, e: end });
    if (this.obs.length > 16) this.obs.shift();

    const n = this.obs.length;
    if (n < 2) return null;
    const span = this.obs[n - 1].e - this.obs[0].s;
    if ((n === 2 && span < 2.2) || (n === 3 && span < 3.5) || (n >= 4 && span < 4.8)) return null;

    const maxShift = 180;
    const binSec = 0.1;
    const numBins = Math.floor((maxShift * 2) / binSec) + 1;
    const bins = new Float64Array(numBins);
    const smooth = new Float64Array(numBins);

    for (let i = 0; i < n; i++) {
      const e = this.obs[i];
      const em = (e.s + e.e) * 0.5;
      for (let j = 0; j < this.extCues.length; j++) {
        const k = this.extCues[j];
        if (k.start < e.s - maxShift - 5) continue;
        if (k.start > e.s + maxShift + 5) break;
        const km = (k.start + k.end) * 0.5;
        const pairs = [
          [e.s - k.start, 2.0],
          [em - km, 1.5],
          [e.e - k.end, 1.0],
        ];
        for (let p = 0; p < pairs.length; p++) {
          const d = pairs[p][0];
          if (Math.abs(d) <= maxShift) {
            const idx = Math.floor((d + maxShift + binSec * 0.5) / binSec);
            if (idx >= 0 && idx < numBins) bins[idx] += pairs[p][1];
          }
        }
      }
    }

    for (let b = 0; b < numBins; b++) {
      let v = bins[b];
      if (b >= 1) v += 0.75 * bins[b - 1];
      if (b + 1 < numBins) v += 0.75 * bins[b + 1];
      if (b >= 2) v += 0.25 * bins[b - 2];
      if (b + 2 < numBins) v += 0.25 * bins[b + 2];
      smooth[b] = v;
    }

    const peaks: Array<{ d: number; v: number }> = [];
    const minPeak = n === 2 ? 4.0 : 2.0;
    for (let b = 1; b < numBins - 1; b++) {
      if (smooth[b] >= minPeak && smooth[b] >= smooth[b - 1] && smooth[b] >= smooth[b + 1]) {
        peaks.push({ d: b * binSec - maxShift, v: smooth[b] });
      }
    }
    peaks.sort((a, b) => b.v - a.v);

    const cands: number[] = [];
    for (const p of peaks) {
      if (!cands.some((c) => Math.abs(c - p.d) < 1.2)) {
        cands.push(p.d);
        if (cands.length >= 6) break;
      }
    }
    if (!cands.some((c) => Math.abs(c) < 1.2)) cands.push(0);

    const obsMerged = mergeIntervalsSec(this.obs.map((c) => ({ s: c.s, e: c.e })));
    const obsStarts = this.obs.map((c) => c.s);
    const winLo = this.obs[0].s - 1.8;
    const winHi = this.obs[n - 1].e + 1.8;

    const evalCand = (d: number) => {
      const shifted: Array<{ s: number; e: number }> = [];
      for (let j = 0; j < this.extCues.length; j++) {
        const ks = this.extCues[j].start + d;
        if (ks > winHi) break;
        const ke = this.extCues[j].end + d;
        if (ke >= winLo) {
          const cs = Math.max(ks, winLo);
          const ce = Math.min(ke, winHi);
          if (ce > cs) shifted.push({ s: cs, e: ce });
        }
      }
      if (shifted.length === 0) return { sc: 0, f1: 0 };
      const km = mergeSortedIntervalsSec(shifted, 0);
      let overlap = 0;
      let i = 0;
      let j = 0;
      while (i < obsMerged.list.length && j < km.list.length) {
        const a = obsMerged.list[i];
        const b = km.list[j];
        const s = a.s > b.s ? a.s : b.s;
        const e = a.e < b.e ? a.e : b.e;
        if (e > s) overlap += e - s;
        if (a.e < b.e) i++;
        else j++;
      }
      const f1 = (2 * overlap) / (obsMerged.total + km.total + 1e-6);
      let startSum = 0;
      for (let oi = 0; oi < obsStarts.length; oi++) {
        const es = obsStarts[oi];
        let best = 999;
        for (let si = 0; si < shifted.length; si++) {
          const err = Math.abs(es - shifted[si].s);
          if (err < best) best = err;
        }
        if (best < 0.42) startSum += 1 - best / 0.42;
      }
      const edge = startSum / obsStarts.length;
      return { sc: 0.65 * f1 + 0.35 * edge, f1 };
    };

    const evals = cands.map((cd) => {
      let bestD = cd;
      let bestSc = -1;
      let bestF1 = 0;
      for (let step = -3; step <= 3; step++) {
        const d = cd + step * 0.1;
        const r = evalCand(d);
        if (r.sc > bestSc) {
          bestSc = r.sc;
          bestF1 = r.f1;
          bestD = d;
        }
      }
      return { d: bestD, sc: bestSc, f1: bestF1 };
    });
    evals.sort((a, b) => b.sc - a.sc);
    const top = evals[0];
    if (!top) return null;
    const medD = refineOffsetWeightedMedianSec(
      this.extCues.map((c) => c.start),
      this.obs.map((c) => ({ s: c.s, e: c.e })),
      top.d
    );
    const medR = evalCand(medD);
    if (medR.sc >= top.sc - 0.015) {
      top.d = medD;
      top.sc = Math.max(top.sc, medR.sc);
      top.f1 = medR.f1;
    }
    const polishBase = top.d;
    for (let step = -2; step <= 2; step++) {
      const d = polishBase + step * 0.01;
      const r = evalCand(d);
      if (r.sc > top.sc) {
        top.sc = r.sc;
        top.f1 = r.f1;
        top.d = d;
      }
    }

    const runner = evals.slice(1).find((e) => Math.abs(e.d - top.d) >= 2.2);
    const second = runner ? runner.sc : 0;
    const ratio = top.sc / Math.max(second, 0.05);
    const margin = top.sc - second;
    const agreesPrev = this.prevTop !== null && this.prevTop.n === n - 1 && Math.abs(top.d - this.prevTop.d) <= 0.3;
    this.prevTop = { d: top.d, n };

    const ok =
      (n === 2 && top.f1 >= 0.74 && top.sc >= 0.76 && ratio >= 1.48 && margin >= 0.2) ||
      (n === 3 && ((agreesPrev && top.f1 >= 0.56 && top.sc >= 0.58 && ratio >= 1.15 && margin >= 0.08) || (top.f1 >= 0.62 && top.sc >= 0.64 && ratio >= 1.32 && margin >= 0.14))) ||
      (n >= 4 && ((agreesPrev && top.f1 >= 0.48 && top.sc >= 0.5 && ratio >= 1.12 && margin >= 0.07) || (top.f1 >= 0.46 && top.sc >= 0.5 && ratio >= 1.24 && margin >= 0.09) || (n >= 7 && top.f1 >= 0.4 && top.sc >= 0.44 && ratio >= 1.15 && margin >= 0.06)));
    if (!ok) return null;

    const nextOff = Math.abs(top.d) >= 0.08 ? Math.round(top.d * 100) / 100 : 0;
    if (n >= 6) this.locked = true;
    if (this.prevTop && Math.abs(nextOff - this.offsetSec) < 0.06 && n > 2 && this.offsetSec !== 0) {
      return null;
    }
    this.offsetSec = nextOff;
    return { offsetSec: this.offsetSec, score: top.sc, cues: n };
  }
}
