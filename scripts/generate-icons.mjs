// Generates clean, crisp OpenPath PNG icons (no external image libraries).
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import path from 'node:path';

const sizes = [16, 32, 48, 128];
const outDir = path.resolve(process.cwd(), 'public', 'icon');
const storeDir = path.resolve(process.cwd(), 'store');
mkdirSync(outDir, { recursive: true });
mkdirSync(storeDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function makeIcon(size) {
  // Deep teal rounded square with a clear white stylized path/compass arrow.
  const raw = Buffer.alloc(size * (1 + size * 4));
  const r = size * 0.22;
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    const rowOffset = y * (1 + size * 4);
    raw[rowOffset] = 0; // filter byte
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const dx = Math.max(Math.abs(px - cx) - (cx - r), 0);
      const dy = Math.max(Math.abs(py - cy) - (cy - r), 0);
      const distCorner = Math.hypot(dx, dy);
      const inside = distCorner <= r + 0.5;

      let alpha = 0;
      if (inside) {
        alpha = distCorner > r - 0.5 ? Math.round((r + 0.5 - distCorner) * 255) : 255;
      }

      // Base color: accessible deep teal (#0F5B66 -> slightly brighter top-left)
      const grad = (px + py) / (2 * size);
      let red = Math.round(11 + grad * 10);
      let green = Math.round(108 - grad * 22);
      let blue = Math.round(118 - grad * 14);

      // Draw crisp white "open path" stepping line + directional node
      const nx = px / size;
      const ny = py / size;
      const stroke = 0.085;
      // Lower-left dot to center to upper-right chevron
      const d1 = pointToSegment(nx, ny, 0.25, 0.72, 0.45, 0.52);
      const d2 = pointToSegment(nx, ny, 0.45, 0.52, 0.56, 0.62);
      const d3 = pointToSegment(nx, ny, 0.56, 0.62, 0.75, 0.30);
      const dHead1 = pointToSegment(nx, ny, 0.58, 0.30, 0.75, 0.30);
      const dHead2 = pointToSegment(nx, ny, 0.75, 0.30, 0.75, 0.47);
      const minD = Math.min(d1, d2, d3, dHead1, dHead2);

      // Subtle warm amber dot at start of path (#F4B740)
      const startDot = Math.hypot(nx - 0.25, ny - 0.72);
      if (startDot < 0.095) {
        red = 244;
        green = 183;
        blue = 64;
      } else if (minD < stroke / 2) {
        red = 255;
        green = 255;
        blue = 255;
      } else if (minD < stroke / 2 + 0.025) {
        const t = (stroke / 2 + 0.025 - minD) / 0.025;
        red = Math.round(red * (1 - t) + 255 * t);
        green = Math.round(green * (1 - t) + 255 * t);
        blue = Math.round(blue * (1 - t) + 255 * t);
      }

      const off = rowOffset + 1 + x * 4;
      raw[off] = red;
      raw[off + 1] = green;
      raw[off + 2] = blue;
      raw[off + 3] = alpha;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function pointToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

for (const size of sizes) {
  writeFileSync(path.join(outDir, `${size}.png`), makeIcon(size));
}
writeFileSync(path.join(storeDir, 'logo-300.png'), makeIcon(300));
console.log(`Generated ${sizes.length} icons in ${outDir} and 300x300 store logo in ${storeDir}`);
