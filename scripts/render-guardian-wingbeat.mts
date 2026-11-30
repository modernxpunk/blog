// With pnpm dev running, bake the same textured mesh used on the desktop.
// node scripts/render-guardian-wingbeat.mts http://127.0.0.1:4321
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { wingMotions, type WingMotion } from '../src/desktop/wing-motion.ts';

const directory = new URL('../src/assets/desktop/moonlit-lake/', import.meta.url);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(
    new URL('/dev/animation-playground/', process.argv[2] ?? 'http://127.0.0.1:4321').href,
  );
  const canvas = page.locator('.stage canvas').first();
  await canvas.waitFor();
  // Fix the render resolution independently of playground layout and DPR.
  await canvas.evaluate((c) => {
    c.parentElement!.style.width = '320px';
  });
  await page.waitForFunction(() => {
    const surface = document.querySelector<HTMLCanvasElement>('.stage canvas')!;
    return surface.width === Math.ceil((320 * parseFloat(surface.style.width)) / 100);
  });
  const camera = await canvas.evaluate((node) => {
    const surface = node as HTMLCanvasElement;
    const plate = surface.parentElement!.querySelector('img')!;
    const local = (percent: string, size: number) => (parseFloat(percent) * size) / 100;
    return {
      x: local(surface.style.left, Number(plate.getAttribute('width'))),
      y: local(surface.style.top, Number(plate.getAttribute('height'))),
      scale: surface.width / local(surface.style.width, Number(plate.getAttribute('width'))),
    };
  });
  const rect = [-122, -340, 2112, 1650];
  const region = {
    left: Math.round((rect[0] - camera.x) * camera.scale),
    top: Math.round((rect[1] - camera.y) * camera.scale),
    width: Math.round(rect[2] * camera.scale),
    height: Math.round(rect[3] * camera.scale),
  };
  const columns = 8;
  const frames: Record<string, number> = {};
  const width = 512,
    height = 400;
  const sheets = new Map<string, Buffer>();
  for (const id of Object.keys(wingMotions) as WingMotion[]) {
    const count = wingMotions[id].duration > 2 ? 64 : 32;
    frames[id] = count;
    await page.getByLabel('Motion A').selectOption(id);
    const tiles = [];
    for (let i = 0; i < count; i++) {
      const png = await page.locator('input[name=frame]').evaluate(
        (element, frame) => {
          const slider = element as HTMLInputElement;
          slider.value = String(Math.round(frame * Number(slider.max)));
          slider.dispatchEvent(new Event('input', { bubbles: true }));
          // Read synchronously after drawing, before the compositor releases the buffer.
          const surface = document.querySelector<HTMLCanvasElement>('.stage canvas')!;
          return surface.toDataURL().split(',')[1];
        },
        i / (count - 1),
      );
      const source = Buffer.from(png, 'base64');
      const {
        trimOffsetLeft,
        trimOffsetTop,
        width: inkWidth,
        height: inkHeight,
      } = (await sharp(source).trim({ threshold: 2 }).toBuffer({ resolveWithObject: true })).info;
      const x = -(trimOffsetLeft ?? 0),
        y = -(trimOffsetTop ?? 0);
      if (
        x < region.left ||
        y < region.top ||
        x + inkWidth > region.left + region.width ||
        y + inkHeight > region.top + region.height
      )
        throw new Error(`Wing outside atlas in ${id} frame ${i}: ${[x, y, inkWidth, inkHeight]}`);
      const input = await sharp(source)
        .extract(region)
        .resize(width, height, { fit: 'fill' })
        .png()
        .toBuffer();
      tiles.push({ input, left: (i % columns) * width, top: Math.floor(i / columns) * height });
    }
    const name = id === 'flap' ? 'guardian-wingbeat' : 'guardian-wingbeat-' + id;
    sheets.set(
      name,
      await sharp({
        create: {
          width: columns * width,
          height: (count / columns) * height,
          channels: 4,
          background: '#00000000',
        },
      })
        .composite(tiles)
        .webp({ quality: 90, alphaQuality: 100 })
        .toBuffer(),
    );
  }
  for (const [name, data] of sheets) await writeFile(new URL(name + '.webp', directory), data);
  await writeFile(
    new URL('guardian-wingbeat.json', directory),
    JSON.stringify({ rect, columns, frames }, null, 2) + '\n',
  );
} finally {
  await browser.close();
}
