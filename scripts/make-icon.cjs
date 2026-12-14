// Generates assets/icon.png (512x512): dark rounded square, gold open book + pen.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const S = 512;
const px = new Uint8Array(S * S * 4); // RGBA

function set(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= S || y >= S) return;
  const i = (y * S + x) * 4;
  // alpha blend over existing
  const ea = px[i + 3] / 255, na = a / 255;
  const oa = na + ea * (1 - na);
  if (oa === 0) return;
  px[i]     = Math.round((r * na + px[i] * ea * (1 - na)) / oa);
  px[i + 1] = Math.round((g * na + px[i + 1] * ea * (1 - na)) / oa);
  px[i + 2] = Math.round((b * na + px[i + 2] * ea * (1 - na)) / oa);
  px[i + 3] = Math.round(oa * 255);
}

const R = 96; // corner radius
function insideRounded(x, y) {
  const cx = Math.min(Math.max(x, R), S - R), cy = Math.min(Math.max(y, R), S - R);
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= R * R || (x >= R && x <= S - R) || (y >= R && y <= S - R);
}

function inPoly(px_, py_, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > py_) !== (yj > py_) && px_ < ((xj - xi) * (py_ - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const GOLD = [212, 165, 55], GOLD_DARK = [166, 124, 30], GOLD_LIGHT = [235, 200, 110];
const DARK = [30, 34, 46], DARKER = [22, 25, 35];

// background with subtle vertical gradient + rounded corners, anti-aliased edges via 2x2 sampling
for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    let hit = 0;
    for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      if (insideRounded(x + dx, y + dy)) hit++;
    }
    if (hit === 0) continue;
    const a = (hit / 4) * 255;
    const t = y / S;
    const r = DARK[0] + (DARKER[0] - DARK[0]) * t;
    const g = DARK[1] + (DARKER[1] - DARK[1]) * t;
    const b = DARK[2] + (DARKER[2] - DARK[2]) * t;
    set(x, y, r, g, b, a);
  }
}

// open book: two page quads, centered
const leftPage = [[96, 190], [252, 158], [252, 386], [96, 350]];
const rightPage = [[252, 158], [408, 190], [408, 350], [252, 386]];
const leftInner = [[116, 208], [232, 182], [232, 366], [116, 338]];
const rightInner = [[272, 182], [388, 208], [388, 338], [272, 366]];

function drawPoly(pts, color, alpha = 255) {
  const minX = Math.max(0, Math.floor(Math.min(...pts.map(p => p[0]))));
  const maxX = Math.min(S - 1, Math.ceil(Math.max(...pts.map(p => p[0]))));
  const minY = Math.max(0, Math.floor(Math.min(...pts.map(p => p[1]))));
  const maxY = Math.min(S - 1, Math.ceil(Math.max(...pts.map(p => p[1]))));
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++)
      if (inPoly(x + 0.5, y + 0.5, pts)) set(x, y, color[0], color[1], color[2], alpha);
}

// page bottom "stack" shadow
drawPoly([[96, 350], [252, 386], [408, 350], [408, 364], [252, 402], [96, 364]], GOLD_DARK, 200);

drawPoly(leftPage, GOLD);
drawPoly(rightPage, GOLD);
drawPoly(leftInner, DARK, 255);   // page face (dark) framed in gold
drawPoly(rightInner, DARK, 255);

// text lines on pages (gold light)
function hline(x1, y, x2, color, a = 255) { for (let x = x1; x <= x2; x++) set(x, y, color[0], color[1], color[2], a); }
for (let k = 0; k < 4; k++) {
  const yl = 216 + k * 26, yr = 216 + k * 26;
  const shrink = k * 6;
  hline(136 + shrink, yl, 216 - shrink, GOLD_LIGHT, 190);
  hline(288 + shrink, yr, 368 - shrink, GOLD_LIGHT, 190);
}

// pen: diagonal from upper-right to lower-middle over the book
// pen body: rotated rectangle along direction (from (430,96) to (300,330))
const penA = [430, 96], penB = [300, 330];
const dx = penB[0] - penA[0], dy = penB[1] - penA[1];
const len = Math.hypot(dx, dy);
const ux = dx / len, uy = dy / len;      // along pen
const nx = -uy, ny = ux;                  // normal
const halfW = 13;
function inPenBand(x, y, t0, t1, w) {
  const relx = x - penA[0], rely = y - penA[1];
  const t = relx * ux + rely * uy;
  const n = relx * nx + rely * ny;
  return t >= t0 && t <= t1 && Math.abs(n) <= w;
}
for (let y = 60; y < 380; y++) {
  for (let x = 260; x < 470; x++) {
    // dark outline
    if (inPenBand(x + 0.5, y + 0.5, -2, len * 0.78 + 2, halfW + 3)) set(x, y, DARKER[0], DARKER[1], DARKER[2], 255);
    // gold body
    if (inPenBand(x + 0.5, y + 0.5, 0, len * 0.62, halfW)) set(x, y, GOLD[0], GOLD[1], GOLD[2], 255);
    // highlight stripe
    if (inPenBand(x + 0.5, y + 0.5, 6, len * 0.62, 3)) set(x, y, GOLD_LIGHT[0], GOLD_LIGHT[1], GOLD_LIGHT[2], 220);
    // nib (tapered triangle)
    if (inPenBand(x + 0.5, y + 0.5, len * 0.62, len * 0.78, 6)) set(x, y, GOLD_DARK[0], GOLD_DARK[1], GOLD_DARK[2], 255);
  }
}

// encode PNG
function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4);
ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
const raw = Buffer.alloc(S * (S * 4 + 1));
for (let y = 0; y < S; y++) {
  raw[y * (S * 4 + 1)] = 0; // filter none
  Buffer.from(px.buffer, y * S * 4, S * 4).copy(raw, y * (S * 4 + 1) + 1);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
const out = path.join(__dirname, '..', 'assets', 'icon.png');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, png);
console.log('wrote', out, png.length, 'bytes');
