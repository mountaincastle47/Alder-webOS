import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const outDir = path.resolve(process.cwd(), "webos");
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter: None
    rgba.copy(raw, rowStart + 1, y * stride, y * stride + stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function drawAlderLogo(width, height, scale) {
  const buf = Buffer.alloc(width * height * 4);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const glowR = Math.min(width, height) * 0.55;

  // Stylized geometric "A" matching Alder obsidian branding
  const s = scale;
  const topX = cx;
  const topY = cy - 0.34 * s;
  const leftX = cx - 0.25 * s;
  const leftY = cy + 0.31 * s;
  const rightX = cx + 0.25 * s;
  const rightY = cy + 0.31 * s;
  const barY = cy + 0.09 * s;
  const barLeftX = cx - 0.14 * s;
  const barRightX = cx + 0.14 * s;
  const stroke = Math.max(1.8, 0.058 * s);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const distC = Math.hypot(x - cx, y - cy);
      const glow = Math.max(0, 1 - distC / glowR);
      const glowFactor = glow * glow;

      // Obsidian #0b0c0f base + subtle #6b8aff radial glow
      let r = 11 + glowFactor * 26;
      let g = 12 + glowFactor * 34;
      let b = 15 + glowFactor * 62;

      const d1 = distToSegment(x, y, topX, topY, leftX, leftY);
      const d2 = distToSegment(x, y, topX, topY, rightX, rightY);
      const d3 = distToSegment(x, y, barLeftX, barY, barRightX, barY);
      const d = Math.min(d1, d2, d3);

      const alpha = 1 - smoothstep(stroke * 0.72, stroke * 1.15, d);
      if (alpha > 0) {
        r = r * (1 - alpha) + 245 * alpha;
        g = g * (1 - alpha) + 247 * alpha;
        b = b * (1 - alpha) + 252 * alpha;
      }

      buf[idx] = Math.round(Math.max(0, Math.min(255, r)));
      buf[idx + 1] = Math.round(Math.max(0, Math.min(255, g)));
      buf[idx + 2] = Math.round(Math.max(0, Math.min(255, b)));
      buf[idx + 3] = 255;
    }
  }

  return encodePng(width, height, buf);
}

fs.writeFileSync(path.join(outDir, "icon.png"), drawAlderLogo(80, 80, 72));
fs.writeFileSync(path.join(outDir, "largeIcon.png"), drawAlderLogo(130, 130, 118));
fs.writeFileSync(path.join(outDir, "splashBackground.png"), drawAlderLogo(1920, 1080, 260));
console.log("Generated webos/icon.png (80x80), webos/largeIcon.png (130x130), webos/splashBackground.png (1920x1080)");
