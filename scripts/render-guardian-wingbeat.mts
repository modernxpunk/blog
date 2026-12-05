// With the development server running: node scripts/render-guardian-wingbeat.mts <url>
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { wingMotions, wingPlayback, type WingMotion } from '../src/desktop/wing-motion.ts';
import scene from '../src/assets/desktop/moonlit-lake/registration.json' with { type: 'json' };

const directory = new URL('../src/assets/desktop/moonlit-lake/', import.meta.url);
const columns = 8,
  cellWidth = 384;
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
const motions = Object.keys(wingMotions) as WingMotion[];
type Tile = { input: Buffer; left: number; top: number; width: number; height: number };
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  // Use the preview's scene and lighting on a fixed offscreen canvas. Layout,
  // hot reloading and the playground transport cannot change a frame's scale.
  const origin = process.argv[2] ?? 'http://localhost:4321';
  await page.route('**/__wing-bake', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto(new URL('/__wing-bake', origin).href);
  const wing = scene.guardian.parts.find((p) => p.name === 'wing')!;
  const [, , plateWidth, plateHeight] = wing.rect;
  const studio = await page.evaluateHandle(
    async ({ modulePath, width }) => {
      const { wingRenderer, wingViewport } = (await import(
        modulePath
      )) as typeof import('../src/dev/wing-mesh.ts');
      const rig = await wingRenderer();
      if (!rig) throw new Error('Wing export requires WebGL');
      rig.resize(Math.ceil(width * wingViewport.width));
      return { rig, viewport: wingViewport };
    },
    { modulePath: '/src/dev/wing-mesh.ts', width: plateWidth },
  );
  const camera = await studio.evaluate(({ rig, viewport }) => ({
    ...viewport,
    pixels: rig.canvas.width,
    height: rig.canvas.height,
  }));
  const plates = new Map<WingMotion, Tile[]>();
  for (const id of motions) {
    const count = Math.min(
      wingPlayback.maxFrames,
      columns * Math.ceil((wingMotions[id].duration * wingPlayback.frameRate) / columns),
    );
    const frames: Tile[] = [];
    console.log(`Rendering ${id} (${count} frames)`);
    for (let i = 0; i < count; i++) {
      const png = await studio.evaluate(
        ({ rig }, { motion, phase }) => {
          rig.paint(motion, phase);
          return rig.canvas.toDataURL().split(',')[1];
        },
        { motion: id, phase: i / (count - 1) },
      );
      const { data, info } = await sharp(Buffer.from(png, 'base64'))
        .trim({ threshold: 1 })
        .png()
        .toBuffer({ resolveWithObject: true });
      const left = -(info.trimOffsetLeft ?? 0),
        top = -(info.trimOffsetTop ?? 0);
      if (
        left <= 0 ||
        top <= 0 ||
        left + info.width >= camera.pixels ||
        top + info.height >= camera.height
      )
        throw new Error(`Wing crosses camera boundary in ${id} frame ${i}`);
      frames.push({ input: data, left, top, width: info.width, height: info.height });
    }
    plates.set(id, frames);
  }
  const all = [...plates.values()].flat();
  const left = Math.min(...all.map((f) => f.left)) - 2,
    top = Math.min(...all.map((f) => f.top)) - 2;
  const width = Math.max(...all.map((f) => f.left + f.width)) + 2 - left,
    height = Math.max(...all.map((f) => f.top + f.height)) + 2 - top;
  const unit = (camera.width * plateWidth) / camera.pixels;
  function registered(x: number, y: number, w: number, h: number) {
    return [
      camera.left * plateWidth + x * unit,
      camera.top * plateHeight + y * unit,
      w * unit,
      h * unit,
    ].map(Math.round);
  }
  const folded = plates.get('flap')![0];
  for (const [id, frames] of plates) {
    for (const frame of [frames[0], frames[frames.length - 1]]) {
      if (
        Math.abs(frame.left - folded.left) > 1 ||
        Math.abs(frame.top - folded.top) > 1 ||
        Math.abs(frame.width - folded.width) > 1 ||
        Math.abs(frame.height - folded.height) > 1
      )
        throw new Error(`Folded pose lost registration in ${id}`);
    }
  }
  const cellHeight = Math.round((cellWidth * height) / width);
  const files = new Map<string, Buffer>();
  files.set(
    'guardian-folded',
    await sharp(folded.input).webp({ quality: 95, alphaQuality: 100 }).toBuffer(),
  );
  for (const [id, frames] of plates) {
    const cells = [];
    for (const [i, f] of frames.entries()) {
      const input = await sharp(f.input)
        .extend({
          left: f.left - left,
          top: f.top - top,
          right: left + width - f.left - f.width,
          bottom: top + height - f.top - f.height,
          background: clear,
        })
        .png()
        .toBuffer();
      cells.push({
        input: await sharp(input).resize(cellWidth, cellHeight, { fit: 'fill' }).png().toBuffer(),
        left: (i % columns) * cellWidth,
        top: Math.floor(i / columns) * cellHeight,
      });
    }
    const sheet = sharp({
      create: {
        width: cellWidth * columns,
        height: cellHeight * Math.ceil(frames.length / columns),
        channels: 4,
        background: clear,
      },
    });
    files.set(
      id === 'flap' ? 'guardian-wingbeat' : 'guardian-wingbeat-' + id,
      await sheet.composite(cells).webp({ quality: 80, alphaQuality: 100 }).toBuffer(),
    );
  }
  for (const [name, data] of files) await writeFile(new URL(name + '.webp', directory), data);
  const metadata = {
    rect: registered(left, top, width, height),
    folded: registered(folded.left, folded.top, folded.width, folded.height),
    columns,
    frames: Object.fromEntries([...plates].map(([id, f]) => [id, f.length])),
  };
  await writeFile(
    new URL('guardian-wingbeat.json', directory),
    JSON.stringify(metadata, null, 2) + '\n',
  );
} finally {
  await browser.close();
}
