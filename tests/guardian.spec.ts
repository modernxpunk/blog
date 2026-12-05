import sequence from '../src/assets/desktop/moonlit-lake/guardian-wingbeat.json' with { type: 'json' };
import { expect, test, type Page } from '@playwright/test';

import { Mesh, Texture, Vector3 } from 'three';
import { articulatedWing } from '../src/dev/wing-rig';
import { wingMotions, wingPlayback, type WingMotion } from '../src/desktop/wing-motion';

const durationMs = (id: WingMotion) => (1000 * wingMotions[id].duration) / wingPlayback.speed;

test('the first reaction loads one right-sized atlas and releases it when the flap ends', async ({
  page,
  isMobile,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.clock.pauseAt('2026-01-01T12:00:01Z');
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('guardian-wingbeat')) requests.push(request.url());
  });
  await page.goto('/?motion=on');
  const rig = page.locator('[data-ready] [data-guardian]');
  await expect(rig).toBeVisible();
  expect(requests).toEqual([]);
  const response = page.waitForResponse((r) => r.url().includes('guardian-wingbeat.'));
  for (let i = 0; i < 5; i++)
    if (isMobile) await page.touchscreen.tap(10, 10);
    else await page.mouse.click(10, 10);
  const atlas = await response;
  const slot = rig.locator('[data-wing-sequence]');
  await expect(slot).toBeVisible();
  const [compact, expected] = await slot.evaluate((el) => {
    const flap = JSON.parse(el.dataset.atlases!).flap;
    const compact = (el as HTMLElement).offsetWidth * devicePixelRatio <= flap.compactCell;
    return [compact, new URL(compact ? flap.compact : flap.src, location.href).href] as const;
  });
  expect(requests).toEqual([expected]);
  expect((await atlas.body()).byteLength).toBeLessThan(compact ? 300_000 : 600_000);
  await page.clock.runFor(durationMs('flap') + 100);
  await expect(slot).toBeHidden();
  await expect(slot).toHaveCSS('background-image', 'none');
});

test('the carved eye follows the pointer, closes at rest, and opens on keyboard input', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/');
  const rig = page.locator('[data-ready] [data-guardian]');
  await expect(rig).toBeVisible();
  const iris = rig.locator('.iris');
  const shift = () => iris.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).e);
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(3, height * 0.4);
  await expect.poll(shift).toBeLessThan(-1);
  await page.mouse.move(width - 2, height * 0.4);
  await expect.poll(shift).toBeGreaterThan(1);
  await page.clock.fastForward(15_000);
  await expect(rig).not.toHaveAttribute('data-sleeping', '');
  await page.keyboard.press('Shift');
  await page.clock.fastForward(15_000);
  await expect(rig).not.toHaveAttribute('data-sleeping', '');
  await page.clock.fastForward(3_100);
  await expect(rig).toHaveAttribute('data-sleeping', '');
  await expect(rig.locator('.eye-light')).toHaveCSS('opacity', '0');
  await expect(rig.locator('.eyelid')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 2)');
  await page.keyboard.press('Shift');
  await expect(rig.locator('.eye-light')).toHaveCSS('opacity', '1');
  await expect(rig.locator('.eyelid')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -27)');
});

test('every fifth click plays a full wing response, including a second group during the first beat', async ({
  page,
  isMobile,
}) => {
  await disableWebGL(page);
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.clock.pauseAt('2026-01-01T12:00:01Z');
  await page.goto('/');
  const rig = page.locator('[data-ready] [data-guardian]');
  await expect(rig).toBeVisible();
  const sheet = rig.locator('[data-wing-sequence]');
  const folded = rig.locator('[data-limb="wing"] .articulation > img');
  await expect(sheet).toHaveCSS('background-image', 'none');
  const click = () => (isMobile ? page.touchscreen.tap(10, 10) : page.mouse.click(10, 10));
  for (let i = 0; i < 4; i++) await click();
  await expect(sheet).toBeHidden();
  await expect(sheet).toHaveCSS('background-image', /guardian-wingbeat/);
  const poses = await sheet.evaluateHandle((el) => {
    const shifts = new Set<string>();
    new MutationObserver(() => shifts.add((el as HTMLElement).style.backgroundPosition)).observe(
      el,
      {
        attributes: true,
        attributeFilter: ['style'],
      },
    );
    return shifts;
  });
  await click();
  await expect(sheet).toBeVisible();
  await expect(folded).toHaveCSS('visibility', 'hidden');
  for (let i = 0; i < 5; i++) await click();
  await page.clock.runFor(durationMs('flap') - 8);
  expect(await poses.evaluate((s) => s.size)).toBe(sequence.frames.flap);
  await page.clock.runFor(80);
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveCSS('background-image', /guardian-wingbeat-power/);
  await page.clock.fastForward(durationMs('power') + 100);
  await expect(folded).toBeVisible();
  await expect(sheet).toBeHidden();
  await expect(sheet).toHaveCSS('background-image', 'none');
  await poses.dispose();
});

test('turning desktop effects off interrupts the reaction and releases the sprite sheet', async ({
  page,
}) => {
  await page.goto('/');
  const rig = page.locator('[data-guardian]');
  await expect(page.locator('[data-parallax]')).toHaveAttribute('data-ready', '');
  const start = page.getByRole('button', { name: 'Start', exact: true });
  await start.click();
  const setting = page.getByLabel('Desktop effects');
  await expect(setting).toBeVisible();
  // Keep the menu open while the remaining four clicks land on its heading.
  const menu = page.getByRole('navigation', { name: 'Launch a window' });
  const heading = menu.getByText('ModernPunk', { exact: true }).first();
  for (let i = 0; i < 4; i++) await heading.click();
  const sheet = rig.locator('[data-wing-sequence]');
  await expect(sheet).toBeVisible();
  await setting.selectOption('off');
  await expect(sheet).toBeHidden();
  await expect(sheet).toHaveCSS('background-image', 'none');
  await expect(rig).toBeHidden();
  await setting.selectOption('on');
  await expect(rig).toBeVisible();
  await expect(rig).not.toHaveAttribute('data-sleeping', '');
});

test('a missing wing sheet keeps the stone wing visible and the next reaction can recover', async ({
  page,
}) => {
  await disableWebGL(page);
  await page.route('**/guardian-wingbeat*.webp', (route) => route.abort());
  await page.clock.install();
  await page.goto('/');
  const rig = page.locator('[data-ready] [data-guardian]');
  await expect(rig).toBeVisible();
  const folded = rig.locator('[data-limb="wing"] .articulation > img');
  const requestFailed = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().includes('guardian-wingbeat.'),
  });
  for (let i = 0; i < 5; i++) await page.mouse.click(10, 10);
  await requestFailed;
  await expect(folded).toBeVisible();
  await expect(rig).not.toHaveAttribute('data-wing-sequence-playing', '');
  await page.unroute('**/guardian-wingbeat*.webp');
  for (let i = 0; i < 5; i++) await page.mouse.click(10, 10);
  await expect(rig).toHaveAttribute('data-wing-sequence-playing', '');
  await expect(rig.locator('[data-wing-sequence]')).toBeVisible();
});

async function disableWebGL(page: Page) {
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof native>
    ) {
      if (String(args[0]).includes('webgl')) return null;
      return Reflect.apply(native, this, args);
    } as typeof native;
  });
}

test('the flap keeps the body and shoulder registration stationary throughout the stroke', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.clock.pauseAt('2026-01-01T12:00:01Z');
  await page.goto('/');
  const rig = page.locator('[data-ready] [data-guardian]');
  await expect(rig).toBeVisible();
  // Measure in terrace coordinates so camera pan cannot conceal recoil in the rig.
  const silhouette = () =>
    rig.evaluate((el) => {
      const terrace = el.parentElement!.getBoundingClientRect();
      return ['[data-limb="body"] img', '[data-limb="wing"]'].flatMap((selector) => {
        const r = el.querySelector(selector)!.getBoundingClientRect();
        return [r.left - terrace.left, r.top - terrace.top, r.width, r.height];
      });
    });
  const neutral = await silhouette();
  for (let i = 0; i < 5; i++) await page.mouse.click(10, 10);
  await expect(rig.locator('[data-wing-sequence]')).toBeVisible();
  await expect(rig.locator('[data-limb="wing"] img')).toHaveCSS('visibility', 'hidden');
  for (let i = 0; i < 5; i++) {
    await page.clock.runFor(durationMs('flap') / 6);
    const frame = await silhouette();
    frame.forEach((value, j) => expect(value).toBeCloseTo(neutral[j], 1));
  }
  await page.clock.runFor(durationMs('flap') / 6 + 100);
  await expect(rig.locator('[data-wing-sequence]')).toBeHidden();
});

test('a moved folder window reopens at its saved desktop position', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phone windows follow document flow');
  await page.goto('/');
  const shell = page.locator('[data-window="about"]'),
    bar = shell.locator('[data-window-bar]');
  await bar.press('Shift+ArrowRight');
  const position = await shell.boundingBox();
  await page.reload();
  await expect(page.locator('[data-enhanced]')).toBeVisible();
  expect((await shell.boundingBox())!.x).toBeCloseTo(position!.x, 0);
});

test('paired skeletons keep their sockets and bone lengths while spreading and folding', () => {
  const texture = new Texture();
  const pair = [articulatedWing(texture, false), articulatedWing(texture, true)];
  const measure = () =>
    pair.map(({ mount }) => {
      const chain = ['shoulder', 'elbow', 'wrist', 'primary6'].map((name) =>
        mount.getObjectByName(name)!,
      );
      const feather = chain.at(-1)!.getObjectByName('flight-feather') as Mesh;
      const vertices = feather.geometry.getAttribute('position');
      const tip = new Vector3().fromBufferAttribute(vertices, vertices.count - 1);
      return [
        ...chain.map((joint) => joint.getWorldPosition(new Vector3())),
        feather.localToWorld(tip),
      ];
    });
  for (const wing of pair) wing.paint('flap', 0, 1, 1);
  const rest = measure();
  expect(rest[0][0].distanceTo(rest[1][0])).toBeGreaterThan(40);
  for (const id of Object.keys(wingMotions) as WingMotion[]) {
    for (const time of [0, 0.2, 0.4, 0.55, 0.75, 1, 0]) {
      for (const wing of pair) wing.paint(id, time, 1, 1);
      for (const [side, pose] of measure().entries()) {
        expect(pose[0].distanceTo(rest[side][0])).toBeCloseTo(0, 5);
        for (let i = 1; i < pose.length; i++) {
          expect(pose[i].distanceTo(pose[i - 1])).toBeCloseTo(
            rest[side][i].distanceTo(rest[side][i - 1]),
            4,
          );
          if (time === 0 || time === 1) expect(pose[i].distanceTo(rest[side][i])).toBeCloseTo(0, 3);
        }
      }
      if (id === 'flap' && time === 0.55) {
        // Front and rear hand silhouettes separate horizontally at the crest.
        const [near, far] = measure();
        expect(near.at(-1)!.x - far.at(-1)!.x).toBeGreaterThan(100);
      }
    }
  }
  pair.forEach((w) => w.dispose());
  texture.dispose();
});
