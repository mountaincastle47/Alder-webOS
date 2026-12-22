const SYNC_CACHE_PREFIX = "alder_sub_sync_v1_";

export function getCachedSyncOffset(key: string): number | null {
  try {
    const raw = localStorage.getItem(`${SYNC_CACHE_PREFIX}${key}`);
    if (raw === null) return null;
    const val = parseFloat(raw);
    return Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

export function setCachedSyncOffset(key: string, offsetSec: number): void {
  try {
    if (!Number.isFinite(offsetSec)) return;
    localStorage.setItem(`${SYNC_CACHE_PREFIX}${key}`, String(Math.round(offsetSec * 20) / 20));
  } catch {
    // ignore quota errors
  }
}

export interface SubtitleCue {
  start: number; // seconds
  end: number; // seconds
  text: string;
}

export interface SyncResult {
  offsetSec: number;
  confidence: number;
  applied: boolean;
  elapsedMs: number;
}

/**
 * Decodes subtitle bytes preferring UTF-8 (with BOM handling) and falling back
 * to Korean EUC-KR / Windows-949 when invalid UTF-8 sequences are detected.
 */
export function decodeSubtitleBytes(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  // UTF-8 BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  // UTF-16 LE / BE BOM
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  }

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder("euc-kr").decode(bytes);
    } catch {
      return new TextDecoder("latin1").decode(bytes);
    }
  }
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

function cleanCueText(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\{\\[^}]+\}/g, "")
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
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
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

/**
 * Finds the active subtitle cue text at a given playback timestamp (binary search).
 */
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

/**
 * Fast pure-JS subtitle-to-subtitle cross-correlation.
 * Matches cue onset times between target and reference subtitles in <50ms.
 * Shift returned is the delay to ADD to target cue timestamps so target aligns with ref:
 *   alignedTargetTime = targetTime + offsetSec
 */
export function computeSubtitleOffset(
  targetCues: SubtitleCue[],
  refCues: SubtitleCue[],
  maxShiftSec = 180
): SyncResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (targetCues.length < 8 || refCues.length < 8) {
    return { offsetSec: 0, confidence: 0, applied: false, elapsedMs: 0 };
  }

  // Coarse search: 0.25s bins over [-maxShiftSec, +maxShiftSec]
  const coarseBin = 0.25;
  const maxCoarseLag = Math.round(maxShiftSec / coarseBin);

  const refMaxT = refCues[refCues.length - 1].start;
  const tgtMaxT = targetCues[targetCues.length - 1].start;
  const spanSec = Math.min(Math.max(refMaxT, tgtMaxT), 4800);
  const numBins = Math.ceil(spanSec / coarseBin) + 4;

  const refVec = new Float32Array(numBins);
  const tgtVec = new Float32Array(numBins);

  for (let i = 0; i < refCues.length; i++) {
    const idx = Math.floor(refCues[i].start / coarseBin);
    if (idx >= 0 && idx < numBins) {
      refVec[idx] += 1.0;
      if (idx + 1 < numBins) refVec[idx + 1] += 0.45;
      if (idx - 1 >= 0) refVec[idx - 1] += 0.45;
    }
  }
  const refIdxList: number[] = [];
  const tgtIdxList: number[] = [];
  for (let i = 0; i < targetCues.length; i++) {
    const idx = Math.floor(targetCues[i].start / coarseBin);
    if (idx >= 0 && idx < numBins) {
      tgtVec[idx] += 1.0;
      tgtIdxList.push(idx);
    }
  }
  for (let i = 0; i < numBins; i++) {
    if (refVec[i] > 0) refIdxList.push(i);
  }

  // Sparse onset cross-correlation: score(lag) = sum_k refVec[tgtIdx[k] + lag]
  let bestLag = 0;
  let bestScore = -1;
  let secondScore = -1;
  const sampleStep = tgtIdxList.length > 250 ? Math.ceil(tgtIdxList.length / 250) : 1;
  let sampledCount = 0;
  for (let k = 0; k < tgtIdxList.length; k += sampleStep) sampledCount++;

  for (let lag = -maxCoarseLag; lag <= maxCoarseLag; lag++) {
    let score = 0;
    for (let k = 0; k < tgtIdxList.length; k += sampleStep) {
      const r = tgtIdxList[k] + lag;
      if (r >= 0 && r < numBins) score += refVec[r];
    }
    if (score > bestScore) {
      secondScore = bestScore;
      bestScore = score;
      bestLag = lag;
    } else if (score > secondScore && Math.abs(lag - bestLag) > 8) {
      secondScore = score;
    }
  }

  const coarseOffset = bestLag * coarseBin;

  // Fine refinement: 0.05s steps in [coarseOffset - 0.6s, coarseOffset + 0.6s]
  const refTimes = refCues.map((c) => c.start);
  const tgtTimes = targetCues.slice(0, 400).map((c) => c.start);
  let fineBestOffset = coarseOffset;
  let fineBestScore = -1;

  for (let off = coarseOffset - 0.6; off <= coarseOffset + 0.601; off += 0.05) {
    let hits = 0;
    let rPtr = 0;
    for (let i = 0; i < tgtTimes.length; i++) {
      const t = tgtTimes[i] + off;
      while (rPtr < refTimes.length && refTimes[rPtr] < t - 0.25) rPtr++;
      if (rPtr < refTimes.length) {
        const diff = Math.abs(refTimes[rPtr] - t);
        if (diff <= 0.25) {
          hits += 1 - diff / 0.35;
        }
      }
    }
    if (hits > fineBestScore) {
      fineBestScore = hits;
      fineBestOffset = off;
    }
  }

  const normRatio = sampledCount > 0 ? bestScore / sampledCount : 0;
  const peakContrast = secondScore > 0 ? bestScore / secondScore : bestScore > 0 ? 2.5 : 0;
  const confidence = Math.max(0, Math.min(1, normRatio * 0.6 + Math.min(1, (peakContrast - 1) * 0.8) * 0.4));
  const roundedOffset = Math.round(fineBestOffset * 20) / 20;
  const elapsedMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0);

  return {
    offsetSec: roundedOffset,
    confidence: Number(confidence.toFixed(2)),
    applied: confidence >= 0.35 && Math.abs(roundedOffset) <= maxShiftSec,
    elapsedMs,
  };
}
