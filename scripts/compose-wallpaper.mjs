// Rebuild the posters and registered material textures from the actual parallax plates.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import scene from '../src/assets/desktop/moonlit-lake/registration.json' with { type: 'json' };

import wingSequence from '../src/assets/desktop/moonlit-lake/guardian-wingbeat.json' with { type: 'json' };
const directory = new URL('../src/assets/desktop/moonlit-lake/', import.meta.url);
/** @param {string} name */
const file = (name) => fileURLToPath(new URL(name + '.webp', directory));

// Emit from the amber paint only. Stone mullions and the iron lantern cage stay dark.
for (const plate of scene.plates) {
  for (const [name, [left, top, width, height]] of Object.entries(plate.lights ?? {})) {
    const pixels = await sharp(file(plate.name))
      .extract({ left, top, width, height })
      .ensureAlpha()
      .raw()
      .toBuffer();
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b] = pixels.subarray(i, i + 3);
      const amber = Math.max(0, Math.min(1, (r - b - 48) / 96, (g - b - 12) / 52, (r - 108) / 90));
      pixels[i + 3] = Math.round(pixels[i + 3] * amber);
      pixels[i] = 255;
      pixels[i + 1] = Math.min(250, g + 63);
      pixels[i + 2] = Math.min(190, b + 65);
    }
    await sharp(pixels, { raw: { width, height, channels: 4 } })
      .webp({ quality: 90, alphaQuality: 96 })
      .toFile(file(name));
  }
}

// Follow the falling sheets in the original drawing. The fixed matte keeps the rocks still.
const abbey = scene.plates.find((plate) => plate.cascade);
if (!abbey?.cascade) throw new Error('Missing waterfall registration');
const [left, top, width, height] = abbey.cascade;
const matte =
  Buffer.from(`<svg width="${width}" height="${height}" viewBox="8 39 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
<g fill="white">
<path d="M147 112 Q163 117 187 112 L175 128 161 143 157 151 123 158Q131 131 147 112Z"/>
<path d="M83 171 Q119 165 189 161 Q175 168 163 183 L147 202 Q143 242 121 290 L104 343 97 361 50 364 Q63 336 71 299 L81 247 86 212 96 184 76 195Z"/>
<path d="M387 65 Q396 61 414 58 L405 85 402 110 Q394 141 392 201 L369 212 345 222Q354 179 352 161L361 114 374 92Z"/>
<path d="M305 111 Q316 107 331 102 Q317 126 309 153 L298 210 278 228Q288 163 290 145Z"/>
<path d="M487 148 Q511 139 528 136 L510 153 504 177 492 200 468 209Q472 173 487 148Z"/>
</g></svg>`);
const mask = await sharp(matte).blur(2).ensureAlpha().raw().toBuffer();
const pixels = await sharp(file(abbey.name))
  .extract({ left, top, width, height })
  .ensureAlpha()
  .raw()
  .toBuffer();
for (let i = 0; i < pixels.length; i += 4) {
  const water = Math.max(0, Math.min(1, (pixels[i + 2] - 66) / 60));
  pixels[i + 3] = Math.round(mask[i + 3] * water);
}
await sharp(pixels, { raw: { width, height, channels: 4 } })
  .webp({ quality: 95, alphaQuality: 100 })
  .toFile(file('cascade'));

/** @param {keyof typeof scene.widths} framing @param {number} outWidth @param {number} outHeight @param {string} name */
async function poster(framing, outWidth, outHeight, name) {
  const sx = outWidth / scene.widths[framing];
  const sy = outHeight / scene.height;
  /** @type {import('sharp').OverlayOptions[]} */
  const layers = [];
  /** @param {string} asset @param {number} x @param {number} y @param {number} targetWidth @param {number} [opacity] */
  async function place(asset, x, y, targetWidth, opacity = 1) {
    const image = sharp(file(asset));
    const source = await image.metadata();
    const w = Math.round(targetWidth * sx);
    const h = Math.round((w * source.height) / source.width);
    const px = Math.round(x * sx),
      py = Math.round(y * sy);
    const left = Math.max(0, px),
      top = Math.max(0, py);
    const width = Math.min(px + w, outWidth) - left,
      height = Math.min(py + h, outHeight) - top;
    if (width <= 0 || height <= 0) return;
    image.resize(w, h).extract({ left: left - px, top: top - py, width, height });
    if (opacity !== 1) image.linear([1, 1, 1, opacity], [0, 0, 0, 0]);
    layers.push({ input: await image.png().toBuffer(), left, top });
  }
  for (const plate of scene.plates) {
    const [x, y, w] = plate[framing];
    await place(plate.name, x, y, w, plate.opacity);
    if (plate.name !== 'balustrade') continue;
    const [gx, gy, gw] = scene.guardian.box;
    const scale = w / (await sharp(file(plate.name)).metadata()).width;
    const unit = gw / scene.guardian.size;
    for (const {
      name,
      rect: [left, top, width],
    } of scene.guardian.parts) {
      const [dx, dy, w] = name === 'wing' ? wingSequence.folded : [0, 0, width];
      await place(
        'guardian-' + (name === 'wing' ? 'folded' : name),
        x + (gx + (left + dx) * unit) * scale,
        y + (gy + (top + dy) * unit) * scale,
        w * unit * scale,
      );
    }
  }
  await sharp({
    create: { width: outWidth, height: outHeight, channels: 3, background: '#120f20' },
  })
    .composite(layers)
    .webp({ quality: 90, smartSubsample: true })
    .toFile(file(name));
}

for (const framing of /** @type {(keyof typeof scene.widths)[]} */ (Object.keys(scene.widths)))
  await poster(framing, scene.widths[framing], scene.height, 'cathedral-' + framing);
await poster('landscape', 3840, 2160, 'cathedral-landscape-4k');
