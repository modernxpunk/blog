import { expect, test, type Page } from '@playwright/test';

import { wingPose, wingMotions, type WingMotion } from '../src/desktop/wing-motion';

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
  await page.goto('/');
  const rig = page.locator('[data-ready] [data-guardian]');
  await expect(rig).toBeVisible();
  await page.clock.pauseAt('2026-01-01T12:01:00Z');
  const sheet = rig.locator('[data-wing-sequence]');
  const folded = rig.locator('[data-limb="wing"] .articulation > img');
  await expect(sheet).toHaveCSS('background-image', 'none');
  const click = () => (isMobile ? page.touchscreen.tap(10, 10) : page.mouse.click(10, 10));
  for (let i = 0; i < 4; i++) await click();
  await expect(rig).not.toHaveAttribute('data-flapping', '');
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
  await page.clock.runFor(1300);
  expect(await poses.evaluate((s) => s.size)).toBe(32);
  await expect(rig).toHaveAttribute('data-flapping', '');
  await expect(sheet).toHaveCSS('background-image', /guardian-wingbeat-power/);
  await page.clock.fastForward(1800);
  await expect(rig).not.toHaveAttribute('data-flapping', '');
  await expect(folded).toBeVisible();
  await expect(sheet).toBeHidden();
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
  await expect(rig).toHaveAttribute('data-flapping', '');
  await setting.selectOption('off');
  await expect(rig).not.toHaveAttribute('data-flapping', '');
  await expect(rig.locator('[data-wing-sequence]')).toHaveCSS('background-image', 'none');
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
  for (let i = 0; i < 5; i++) await page.mouse.click(10, 10);
  await expect(rig).toHaveAttribute('data-flapping', '');
  await expect(folded).toBeVisible();
  await expect(rig).not.toHaveAttribute('data-wing-sequence-playing', '');
  await page.clock.fastForward(1400);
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

test('the articulated wing follows consecutive click reactions', async ({ page }) => {
  await page.goto('/');
  const rig = page.locator('[data-ready] [data-guardian]');
  await expect(rig).toBeVisible();
  for (let i = 0; i < 5; i++) await page.mouse.click(10, 10);
  await expect(rig.locator('canvas')).toBeVisible();
  await expect(rig.locator('[data-limb="wing"] img')).toHaveCSS('visibility', 'hidden');
  await expect(rig.locator('canvas')).toBeHidden({ timeout: 4000 });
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

test('motion poses lock at rest, hold a stretch, and lead the downstroke with the shoulder', () => {
  for (const id of Object.keys(wingMotions) as WingMotion[]) {
    for (const value of Object.values(wingPose(id, 0))) expect(value).toBe(0);
    for (const value of Object.values(wingPose(id, 1))) expect(Math.abs(value)).toBeLessThan(1e-9);
  }
  expect(wingPose('awaken', 0.18)).toEqual(wingPose('awaken', 0));
  expect(wingPose('stretch', 0.46)).toEqual(wingPose('stretch', 0.6));
  const raised = wingPose('flap', 0.39);
  const driving = wingPose('flap', 0.53);
  expect(driving.shoulder).toBeLessThan(raised.shoulder);
  expect(driving.elbow).toBeGreaterThan(raised.elbow);
  expect(driving.spread).toBeLessThan(raised.spread);
  expect(driving.pressure).toBeGreaterThan(0);
  expect(wingPose('flap', 0.53, 0).pressure).toBe(0);
});
