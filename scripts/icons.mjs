// Draws the app icons (flat squares only), so no image library is needed.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const colours = ['#ffffff', '#ff4b3e', '#19c46b', '#4d8dff', '#ffd92e', '#ff8b1f', '#19c46b', '#ffffff', '#ff4b3e'].map(hex);
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};
for (const n of [192, 512]) {
  const raw = Buffer.alloc(n * (n * 3 + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / n - 0.22) / 0.56, v = (y / n - 0.22) / 0.56;
    let c = hex('#ff6f9c');
    if (u >= 0 && u < 1 && v >= 0 && v < 1) {
      c = hex('#1d1238');
      const a = (u - 0.05) / 0.3, b = (v - 0.05) / 0.3;
      if (a >= 0 && a < 3 && b >= 0 && b < 3 && a % 1 > 0.08 && a % 1 < 0.92 && b % 1 > 0.08 && b % 1 < 0.92) c = colours[Math.floor(b) * 3 + Math.floor(a)];
    }
    raw.set(c, y * (n * 3 + 1) + 1 + x * 3);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(n, 0); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 2;
  writeFileSync(new URL(`../public/icon-${n}.png`, import.meta.url), Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
