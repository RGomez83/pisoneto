import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve('.');
const EXT_SRC = path.join(ROOT, 'extension', 'src');
const EXT_DIST = path.join(ROOT, 'extension', 'dist');
const EXT_STORE = path.join(ROOT, 'extension', 'store');
const EXT_ZIP = path.join(ROOT, 'extension', 'pisoneto-extension.zip');

/* ---------------- IEEE 802.3 CRC32 ---------------- */
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/* ---------------- Pure-Node RGBA PNG Encoder ---------------- */
function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgb24(width, height, rgbaBuf) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 2; // RGB (24-bit, no alpha)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const s = (y * width + x) * 4;
      const d = y * (stride + 1) + 1 + x * 3;
      raw[d] = rgbaBuf[s];
      raw[d + 1] = rgbaBuf[s + 1];
      raw[d + 2] = rgbaBuf[s + 2];
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodePngRgba(width, height, rgbaBuf) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgbaBuf.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------------- Vector Drawing Helpers ---------------- */
function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function sdRoundedRect(px, py, cx, cy, hx, hy, r) {
  const qx = Math.abs(px - cx) - (hx - r);
  const qy = Math.abs(py - cy) - (hy - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function blendPixel(buf, width, height, x, y, r, g, b, alpha) {
  if (x < 0 || y < 0 || x >= width || y >= height || alpha <= 0) return;
  const idx = (y * width + x) * 4;
  const srcA = clamp(alpha, 0, 1);
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

/**
 * Render PisoNeto brand icon (Navy rounded square + emerald roofline + crisp white house).
 * 2x2 supersampled anti-aliased RGBA PNG.
 */
function renderIconPng(size, paddingPx = 0) {
  const buf = Buffer.alloc(size * size * 4);
  const innerSize = Math.max(8, size - paddingPx * 2);
  const scale = innerSize / 32;
  const samples = [0.25, 0.75];

  const roofSegs = [
    [6.0, 16.8, 16.0, 8.2],
    [16.0, 8.2, 26.0, 16.8],
  ];
  const wallSegs = [
    [10.0, 15.2, 10.0, 24.2],
    [10.0, 24.2, 22.0, 24.2],
    [22.0, 24.2, 22.0, 15.2],
    [13.8, 24.2, 13.8, 18.6],
    [13.8, 18.6, 18.2, 18.6],
    [18.2, 18.6, 18.2, 24.2],
  ];

  const roofRadius = innerSize <= 16 ? 1.7 : 1.3;
  const wallRadius = innerSize <= 16 ? 1.3 : 0.95;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;

      for (const sy of samples) {
        for (const sx of samples) {
          const vx = (x + sx - paddingPx) / scale;
          const vy = (y + sy - paddingPx) / scale;

          const bgDist = sdRoundedRect(vx, vy, 16, 16, 15.2, 15.2, 6.2);
          const bgAlpha = clamp(0.5 - bgDist * scale, 0, 1);
          if (bgAlpha <= 0) continue;

          // Deep Slate Navy gradient (#1E3A8A -> #172554)
          const t = clamp((vx + vy) / 64, 0, 1);
          let r = 30 * (1 - t) + 23 * t;
          let g = 58 * (1 - t) + 37 * t;
          let b = 138 * (1 - t) + 84 * t;

          // White house walls & door
          let minWall = Infinity;
          for (const [x1, y1, x2, y2] of wallSegs) {
            const d = distToSegment(vx, vy, x1, y1, x2, y2);
            if (d < minWall) minWall = d;
          }
          const wallAlpha = clamp(0.5 - (minWall - wallRadius) * scale, 0, 1);
          if (wallAlpha > 0) {
            r = r * (1 - wallAlpha) + 255 * wallAlpha;
            g = g * (1 - wallAlpha) + 255 * wallAlpha;
            b = b * (1 - wallAlpha) + 255 * wallAlpha;
          }

          // Emerald roof chevron (#34D399)
          let minRoof = Infinity;
          for (const [x1, y1, x2, y2] of roofSegs) {
            const d = distToSegment(vx, vy, x1, y1, x2, y2);
            if (d < minRoof) minRoof = d;
          }
          const roofAlpha = clamp(0.5 - (minRoof - roofRadius) * scale, 0, 1);
          if (roofAlpha > 0) {
            r = r * (1 - roofAlpha) + 52 * roofAlpha;
            g = g * (1 - roofAlpha) + 211 * roofAlpha;
            b = b * (1 - roofAlpha) + 153 * roofAlpha;
          }

          rSum += r * bgAlpha;
          gSum += g * bgAlpha;
          bSum += b * bgAlpha;
          aSum += bgAlpha;
        }
      }

      const idx = (y * size + x) * 4;
      if (aSum > 0) {
        buf[idx] = Math.round(rSum / aSum);
        buf[idx + 1] = Math.round(gSum / aSum);
        buf[idx + 2] = Math.round(bSum / aSum);
        buf[idx + 3] = Math.round((aSum / (samples.length * samples.length)) * 255);
      }
    }
  }

  return encodePngRgba(size, size, buf);
}

/* ---------------- Clean 5x7 Pixel Font for Promo Tile ---------------- */
const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '%': ['11001', '11010', '00100', '00100', '01011', '10011', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '00110', '00100', '01000'],
  '·': ['00000', '00000', '00100', '01110', '00100', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function drawText(buf, width, height, text, startX, startY, scale, color) {
  const [r, g, b, a = 1] = color;
  let cursorX = startX;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT_5X7[ch] || FONT_5X7[' '];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] === '1') {
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              blendPixel(buf, width, height, cursorX + gx * scale + sx, startY + gy * scale + sy, r, g, b, a);
            }
          }
        }
      }
    }
    cursorX += 6 * scale;
  }
}

function fillRoundedRect(buf, width, height, x, y, w, h, radius, color) {
  const [r, g, b, a = 1] = color;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const x0 = Math.max(0, Math.floor(x - 1));
  const y0 = Math.max(0, Math.floor(y - 1));
  const x1 = Math.min(width - 1, Math.ceil(x + w + 1));
  const y1 = Math.min(height - 1, Math.ceil(y + h + 1));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const d = sdRoundedRect(px + 0.5, py + 0.5, cx, cy, w / 2, h / 2, radius);
      const cov = clamp(0.5 - d, 0, 1) * a;
      if (cov > 0) blendPixel(buf, width, height, px, py, r, g, b, cov);
    }
  }
}

/**
 * Generate Chrome Web Store Small Promo Tile (440x280 PNG, opaque).
 */
function renderPromoTilePng() {
  const width = 440;
  const height = 280;
  const buf = Buffer.alloc(width * height * 4);

  // Deep Slate Navy to Emerald-tinted dark gradient
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = clamp((x / width) * 0.55 + (y / height) * 0.45, 0, 1);
      const idx = (y * width + x) * 4;
      buf[idx] = Math.round(15 * (1 - t) + 23 * t);
      buf[idx + 1] = Math.round(23 * (1 - t) + 55 * t);
      buf[idx + 2] = Math.round(52 * (1 - t) + 115 * t);
      buf[idx + 3] = 255;
    }
  }

  // Emerald top accent stripe
  fillRoundedRect(buf, width, height, 0, 0, width, 4, 0, [52, 211, 153, 1]);

  // Brand icon badge (48x48) at top-left
  const badgeX = 28;
  const badgeY = 24;
  const badgeSize = 48;
  fillRoundedRect(buf, width, height, badgeX, badgeY, badgeSize, badgeSize, 11, [30, 58, 138, 1]);
  const scale = badgeSize / 32;
  const roofSegs = [
    [6.0, 16.8, 16.0, 8.2],
    [16.0, 8.2, 26.0, 16.8],
  ];
  const wallSegs = [
    [10.0, 15.2, 10.0, 24.2],
    [10.0, 24.2, 22.0, 24.2],
    [22.0, 24.2, 22.0, 15.2],
    [13.8, 24.2, 13.8, 18.6],
    [13.8, 18.6, 18.2, 18.6],
    [18.2, 18.6, 18.2, 24.2],
  ];
  for (let py = badgeY; py < badgeY + badgeSize; py++) {
    for (let px = badgeX; px < badgeX + badgeSize; px++) {
      const vx = (px + 0.5 - badgeX) / scale;
      const vy = (py + 0.5 - badgeY) / scale;
      let minWall = Infinity;
      for (const [x1, y1, x2, y2] of wallSegs) {
        const d = distToSegment(vx, vy, x1, y1, x2, y2);
        if (d < minWall) minWall = d;
      }
      const wallA = clamp(0.5 - (minWall - 0.95) * 1.5, 0, 1);
      if (wallA > 0) blendPixel(buf, width, height, px, py, 255, 255, 255, wallA);

      let minRoof = Infinity;
      for (const [x1, y1, x2, y2] of roofSegs) {
        const d = distToSegment(vx, vy, x1, y1, x2, y2);
        if (d < minRoof) minRoof = d;
      }
      const roofA = clamp(0.5 - (minRoof - 1.3) * 1.5, 0, 1);
      if (roofA > 0) blendPixel(buf, width, height, px, py, 52, 211, 153, roofA);
    }
  }

  // Title & subtitle
  drawText(buf, width, height, 'PISONETO', 88, 28, 3, [255, 255, 255, 1]);
  drawText(buf, width, height, 'CALCULADORA INMOBILIARIA ES', 88, 57, 1, [167, 243, 208, 1]);

  // Mini Side Panel preview card
  fillRoundedRect(buf, width, height, 28, 92, 384, 114, 12, [15, 23, 42, 0.82]);

  fillRoundedRect(buf, width, height, 42, 106, 168, 56, 8, [30, 58, 138, 0.42]);
  drawText(buf, width, height, 'NETA IRPF', 54, 116, 1, [191, 219, 254, 1]);
  drawText(buf, width, height, '6,4%', 54, 132, 3, [255, 255, 255, 1]);

  fillRoundedRect(buf, width, height, 222, 106, 176, 56, 8, [30, 41, 59, 0.92]);
  drawText(buf, width, height, 'CASHFLOW MES', 234, 116, 1, [148, 163, 184, 1]);
  drawText(buf, width, height, '+285 EUR', 234, 134, 2, [52, 211, 153, 1]);

  // Stacked breakdown bar
  fillRoundedRect(buf, width, height, 42, 178, 356, 12, 6, [30, 41, 59, 1]);
  fillRoundedRect(buf, width, height, 42, 178, 130, 12, 6, [52, 211, 153, 1]);
  fillRoundedRect(buf, width, height, 174, 178, 116, 12, 3, [59, 130, 246, 1]);
  fillRoundedRect(buf, width, height, 292, 178, 106, 12, 6, [245, 158, 11, 1]);

  // Feature pills along bottom
  const pills = ['ITP POR CCAA', 'HIPOTECA', 'IRPF 2026', '5 PISOS'];
  let px = 28;
  for (const label of pills) {
    const pw = 88;
    fillRoundedRect(buf, width, height, px, 224, pw, 28, 8, [255, 255, 255, 0.12]);
    const textW = label.length * 6;
    drawText(buf, width, height, label, Math.round(px + (pw - textW) / 2), 235, 1, [241, 245, 249, 1]);
    px += pw + 10;
  }

  return encodePngRgb24(width, height, buf);
}

/* ---------------- Pure-Node PKZIP Builder ---------------- */
function createZip(entries) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const compBuf = zlib.deflateRawSync(rawBuf, { level: 9 });
    const crc = crc32(rawBuf);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x5821, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compBuf.length, 18);
    local.writeUInt32LE(rawBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    localChunks.push(local, nameBuf, compBuf);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x5821, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compBuf.length, 20);
    central.writeUInt32LE(rawBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);

    centralChunks.push(central, nameBuf);
    offset += local.length + nameBuf.length + compBuf.length;
  }

  const centralSize = centralChunks.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, ...centralChunks, eocd]);
}

/* ---------------- Extension JS Bundler ---------------- */
function stripModuleSyntax(source) {
  return source
    .replace(/^\s*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+\{[\s\S]*?\};?\s*$/gm, '')
    .replace(/^\s*export\s+(?=(?:function|const|let|var|class)\b)/gm, '');
}

function buildExtensionBundle() {
  const parts = [
    path.join(ROOT, 'src', 'data', 'taxes.mjs'),
    path.join(ROOT, 'src', 'lib', 'calculators.mjs'),
    path.join(EXT_SRC, 'sidepanel-ui.js'),
  ];

  const combined = parts
    .map((filePath) => {
      const rel = path.relative(ROOT, filePath).replace(/\\/g, '/');
      const code = stripModuleSyntax(fs.readFileSync(filePath, 'utf8'));
      return `/* --- ${rel} --- */\n${code.trim()}`;
    })
    .join('\n\n');

  const bundle = `(function () {\n'use strict';\n\n${combined}\n\n})();\n`;
  new Function(bundle);
  return bundle;
}

function collectFilesRecursive(dir, baseDir = dir) {
  const out = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFilesRecursive(full, baseDir));
    } else {
      out.push({
        name: path.relative(baseDir, full).replace(/\\/g, '/'),
        data: fs.readFileSync(full),
      });
    }
  }
  return out;
}

export function buildExtension() {
  const start = Date.now();

  fs.rmSync(EXT_DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(EXT_DIST, 'icons'), { recursive: true });
  fs.mkdirSync(EXT_STORE, { recursive: true });

  // 1. Copy static MV3 files
  const staticFiles = ['manifest.json', 'background.js', 'sidepanel.html', 'sidepanel.css'];
  for (const file of staticFiles) {
    fs.copyFileSync(path.join(EXT_SRC, file), path.join(EXT_DIST, file));
  }

  // 2. Bundle shared taxes + calculators + sidepanel UI
  const bundle = buildExtensionBundle();
  fs.writeFileSync(path.join(EXT_DIST, 'bundle.js'), bundle, 'utf8');

  // 3. Generate PNG icons (16, 32, 48, 128 for toolbar; 128 with 16px transparent margin for Chrome Web Store)
  const iconSizes = [16, 32, 48, 128];
  for (const size of iconSizes) {
    const png = renderIconPng(size, 0);
    fs.writeFileSync(path.join(EXT_DIST, 'icons', `icon${size}.png`), png);
  }
  fs.writeFileSync(path.join(EXT_STORE, 'icon-128x128.png'), renderIconPng(128, 16));
  fs.writeFileSync(path.join(EXT_STORE, 'icon-300x300.png'), renderIconPng(300, 0));

  // 4. Generate 440x280 Chrome Web Store Small Promo Tile
  fs.writeFileSync(path.join(EXT_STORE, 'promo-440x280.png'), renderPromoTilePng());

  // 5. Pack extension/dist/ into extension/pisoneto-extension.zip (root-relative paths)
  const zipEntries = collectFilesRecursive(EXT_DIST);
  const zipBuf = createZip(zipEntries);
  fs.writeFileSync(EXT_ZIP, zipBuf);

  const elapsedMs = Date.now() - start;
  return {
    filesPacked: zipEntries.length,
    bundleBytes: Buffer.byteLength(bundle),
    zipBytes: zipBuf.length,
    zipPath: EXT_ZIP,
    elapsedMs,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const stats = buildExtension();
  console.log(
    `Built PisoNeto MV3 extension (${stats.filesPacked} files, bundle.js: ${stats.bundleBytes} B, ZIP: ${stats.zipBytes} B) -> extension/pisoneto-extension.zip in ${stats.elapsedMs} ms.`
  );
}
