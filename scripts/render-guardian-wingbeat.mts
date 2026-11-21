// Bake one registered transparent atlas from the original stone painting.
// Run with Node 24: node scripts/render-guardian-wingbeat.mts
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import scene from '../src/assets/desktop/moonlit-lake/registration.json' with { type: 'json' };

import beat from '../src/assets/desktop/moonlit-lake/guardian-wingbeat.json' with { type: 'json' };

const directory = new URL('../src/assets/desktop/moonlit-lake/', import.meta.url);
const wing = scene.guardian.parts.find((part) => part.name === 'wing')!;
const [left, top, width, height] = wing.rect;
const [shoulderX, shoulderY] = [wing.pivot![0] - left, wing.pivot![1] - top];
const source = await sharp(fileURLToPath(new URL('guardian-wing.webp', directory)))
  .ensureAlpha()
  .raw()
  .toBuffer();
const { columns, rows, rect, recoil } = beat;
const cell = 512;
function delayedStroke(frame: number, delay: number) {
  const t = Math.max(0, ((frame - delay) * recoil.length) / (recoil.length - delay));
  const index = Math.floor(t);
  const a = recoil[index],
    b = recoil[index + 1] ?? 0;
  return a + (b - a) * (t - index);
}

const tiles = [];
for (let frame = 0; frame < columns * rows; frame++) {
  const shoulder = recoil[frame];
  const ribs = delayedStroke(frame, 1.2);
  const tip = delayedStroke(frame, 2.3);
  const n = cell * 2;
  const pixels = Buffer.alloc(n * n * 4);
  const spread = 1 + 0.14 * ribs;
  const pitch = 1 - 0.045 * shoulder;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (rect[0] + ((x + 0.5) * rect[2]) / n - shoulderX) / spread;
      const dy = (rect[1] + ((y + 0.5) * rect[3]) / n - shoulderY) / pitch;
      const r = Math.hypot(dx, dy);
      const a = Math.max(0, Math.min(1, (r / height - 0.04) / 0.48));
      const reach = a * a * (3 - 2 * a);
      const sweep = reach * (1.14 * ribs + 0.16 * (tip - ribs) * reach);
      const angle = Math.atan2(dy, dx);
      let rest = angle;
      // Invert the curved sweep, so every output pixel samples the same continuous painting.
      for (let k = 0; k < 4; k++) {
        rest -=
          (rest + 0.23 * shoulder - sweep * (0.56 + 0.44 * Math.sin(rest)) - angle) /
          (1 - 0.44 * sweep * Math.cos(rest));
      }
      const sx = shoulderX + r * Math.cos(rest) - 0.5,
        sy = shoulderY + r * Math.sin(rest) - 0.5;
      if (sx < 0 || sy < 0 || sx >= width - 1 || sy >= height - 1) continue;
      const ix = Math.floor(sx),
        iy = Math.floor(sy);
      const u = sx - ix,
        v = sy - iy;
      let red = 0,
        green = 0,
        blue = 0,
        alpha = 0;
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 2; i++) {
          const p = ((iy + j) * width + ix + i) * 4;
          const w = source[p + 3] * (i ? u : 1 - u) * (j ? v : 1 - v);
          alpha += w;
          red += source[p] * w;
          green += source[p + 1] * w;
          blue += source[p + 2] * w;
        }
      if (alpha < 0.5) continue;
      const p = (y * n + x) * 4;
      const light = reach * (0.56 + 0.44 * Math.sin(rest)) * ribs;
      pixels[p] = Math.min(255, (red / alpha) * (1 + 0.105 * light));
      pixels[p + 1] = Math.min(255, (green / alpha) * (1 + 0.068 * light));
      pixels[p + 2] = Math.min(255, (blue / alpha) * (1 + 0.046 * light));
      pixels[p + 3] = Math.round(alpha);
      if (x < 3 || y < 3 || x >= n - 3 || y >= n - 3)
        throw new Error('Wing reaches sprite edge in frame ' + frame);
    }
  const tile = await sharp(pixels, { raw: { width: n, height: n, channels: 4 } })
    .resize(cell, cell)
    .png()
    .toBuffer();
  tiles.push({
    input: tile,
    left: (frame % columns) * cell,
    top: Math.floor(frame / columns) * cell,
  });
}
await sharp({
  create: { width: columns * cell, height: rows * cell, channels: 4, background: '#00000000' },
})
  .composite(tiles)
  .webp({ quality: 90, alphaQuality: 100, smartSubsample: true, effort: 6 })
  .toFile(fileURLToPath(new URL('guardian-wingbeat.webp', directory)));
