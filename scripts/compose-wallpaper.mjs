// Rebuild the still wallpapers from the same registered plates the desktop moves.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import scene from '../src/assets/desktop/moonlit-lake/registration.json' with { type: 'json' };

const directory = new URL('../src/assets/desktop/moonlit-lake/', import.meta.url);
/** @param {string} name */
const file = (name) => fileURLToPath(new URL(name, directory));
const { height, widths, plates } = scene;

// Derive emission from the painted amber pixels so masonry and window mullions stay dark.
const abbey = plates.find((plate) => plate.name === 'abbey');
if (!abbey?.lights) throw new Error('Missing abbey light registration');
for (const [name, rect] of Object.entries(abbey.lights)) {
  const [left, top, width, height] = rect;
  const pixels = await sharp(file('abbey.webp'))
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
    .toFile(file(`${name}.webp`));
}

for (const framing of /** @type {(keyof typeof widths)[]} */ (Object.keys(widths))) {
  const width = widths[framing];
  const layers = [];
  for (const plate of plates) {
    const [x, y, drawnWidth] = plate[framing];
    const image = sharp(file(`${plate.name}.webp`));
    const source = await image.metadata();
    const drawnHeight = Math.round((drawnWidth * source.height) / source.width);
    image.resize(drawnWidth, drawnHeight).extract({
      left: Math.max(0, -x),
      top: Math.max(0, -y),
      width: Math.min(x + drawnWidth, width) - Math.max(0, x),
      height: Math.min(y + drawnHeight, height) - Math.max(0, y),
    });
    if (plate.opacity) image.linear([1, 1, 1, plate.opacity], [0, 0, 0, 0]);
    layers.push({ input: await image.png().toBuffer(), left: Math.max(0, x), top: Math.max(0, y) });
  }
  await sharp({ create: { width, height, channels: 3, background: '#120f20' } })
    .composite(layers)
    .webp({ quality: 88, smartSubsample: true })
    .toFile(file(`cathedral-${framing}.webp`));
}
