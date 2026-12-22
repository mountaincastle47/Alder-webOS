/**
 * Zero-cost deterministic ambient glow palette lookup for LG webOS / CineBeam Q.
 * Avoids downloading artwork into `<canvas>` (eliminates main-thread pixel loops
 * and external CORS console errors on Chromium 79 TV SoCs).
 */
const GLOW_PALETTE = [
  "rgba(107, 138, 255, 0.24)",
  "rgba(148, 107, 255, 0.22)",
  "rgba(64, 169, 255, 0.22)",
  "rgba(232, 121, 160, 0.2)",
  "rgba(74, 222, 128, 0.18)",
  "rgba(251, 191, 36, 0.18)",
];

const glowCache = new Map<string, string>();

export async function extractFilmGlow(imageUrl?: string): Promise<string> {
  if (!imageUrl) return GLOW_PALETTE[0];
  const cached = glowCache.get(imageUrl);
  if (cached) return cached;

  let hash = 0;
  for (let i = 0; i < imageUrl.length; i++) {
    hash = ((hash << 5) - hash + imageUrl.charCodeAt(i)) | 0;
  }
  const color = GLOW_PALETTE[Math.abs(hash) % GLOW_PALETTE.length];
  glowCache.set(imageUrl, color);
  return color;
}
