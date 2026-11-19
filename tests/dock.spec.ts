import { expect, test } from '@playwright/test';
import { withTenWindows } from './fixtures/dock-windows';

test('the facade exchanges blind and live arches as windows open, close and reverse', async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await withTenWindows(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const dock = page.locator('[data-dock-ready]');
  const apps = dock.getByRole('group', { name: 'Open windows' }).getByRole('button');
  const open = (id: string) =>
    page
      .locator(`.start-menu [data-window-open="${id}"]`)
      .evaluate((el: HTMLElement) => el.click());
  const close = (id: string) =>
    page
      .locator(`[data-window="${id}"] [data-window-close]`)
      .evaluate((el: HTMLElement) => el.click());
  // Wait for a paint before taking animations, including transitions created by a resize.
  const settle = () =>
    dock.evaluate(async (el) => {
      await new Promise(requestAnimationFrame);
      await Promise.allSettled(
        el.getAnimations({ subtree: true }).map((animation) => animation.finished),
      );
    });
  const geometry = () =>
    dock.evaluate((el) =>
      [...el.querySelectorAll('.wing-track')].every((track) => {
        const bays = [...track.children].map((bay) => bay.getBoundingClientRect());
        const wing = track.getBoundingClientRect();
        return (
          bays.every(
            (bay, index) =>
              Math.abs(bay.left - (index ? bays[index - 1].right : wing.left)) < 0.15 &&
              Math.abs(bay.bottom - wing.bottom) < 0.15,
          ) && bays.at(-1)!.right >= wing.right - 0.15
        );
      }),
    );
  async function check(count: number) {
    await settle();
    await expect(apps).toHaveCount(count);
    expect(await geometry()).toBe(true);
    for (const button of await apps.all()) {
      await button.scrollIntoViewIfNeeded();
      expect(
        await button.evaluate((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return (
            width >= 44 &&
            height >= 44 &&
            el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
          );
        }),
      ).toBe(true);
    }
  }

  await close('posts');
  await check(1);
  await dock.evaluate(() => {
    document.querySelector<HTMLAnchorElement>('.start-menu [data-window-open="posts"]')!.click();
    document
      .querySelector<HTMLButtonElement>('[data-window="posts"] [data-window-minimize]')!
      .click();
  });
  await expect(dock.getByRole('button', { name: 'Blog Posts', exact: true })).toBeFocused();
  await open('posts');

  await open('doom');
  await check(3);
  await open('fixture-4');
  await open('fixture-5');
  await check(5);

  for (let n = 6; n <= 10; n++) await open('fixture-' + n);
  await check(10);
  const first = dock.locator('[data-window-task="about"]');
  const bay = first.locator('..');
  const width = (await bay.boundingBox())!.width;
  await close('about');
  await expect
    .poll(
      async () => {
        const current = (await bay.boundingBox())?.width ?? 0;
        return current > 0 && current < width - 0.5;
      },
      { intervals: [10] },
    )
    .toBe(true);
  expect(await geometry()).toBe(true);
  await open('about');
  await close('fixture-6');
  await page.setViewportSize(isMobile ? { width: 320, height: 700 } : { width: 1100, height: 768 });
  await open('fixture-6');
  await check(10);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await close('fixture-10');
  await open('fixture-10');
  await expect(apps).toHaveCount(10);
  expect(await bay.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
  expect(errors).toEqual([]);
});

test('START and existing niches stay anchored when DOOM joins the row', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const dock = page.locator('[data-dock-ready]');
  const start = dock.getByRole('button', { name: 'Start', exact: true });
  const slots = dock.getByRole('group', { name: 'Open windows' }).getByRole('button');
  const readRow = () =>
    slots.evaluateAll((buttons) =>
      buttons.map((button) => {
        const bay = button.parentElement!.getBoundingClientRect();
        return { id: button.getAttribute('data-window-task'), left: bay.left, right: bay.right };
      }),
    );

  const portal = (await start.boundingBox())!;
  const carving = await start.locator('svg').boundingBox();
  expect(carving).toEqual(portal);
  const label = (await start.locator('span').boundingBox())!;
  expect(Math.abs((label.x + label.width / 2 - portal.x) / portal.width - 99 / 166)).toBeLessThan(
    0.02,
  );
  const vine = dock.locator('.dock-vine');
  await expect(vine.locator('.empty-vine')).toBeHidden();
  await expect(vine.locator('.app-vine')).toBeVisible();
  const initial = await readRow();
  expect(initial.map(({ id }) => id)).toEqual(['about', 'posts']);
  expect(initial[0].left).toBeCloseTo(portal.x + portal.width, 1);
  expect(initial[1].left).toBeCloseTo(initial[0].right, 1);

  await start.click();
  await dock.getByRole('link', { name: 'DOOM', exact: true }).click();
  await expect(slots).toHaveCount(3);
  const populated = await readRow();
  expect(populated.slice(0, 2)).toEqual(initial);
  expect(populated[2].left).toBeCloseTo(initial[1].right, 1);
  expect(populated[2].id).toBe('doom');

  await page.getByRole('button', { name: 'Close DOOM', exact: true }).click();
  await expect(slots).toHaveCount(2);
  expect(await readRow()).toEqual(initial);
  expect((await start.boundingBox())!.width).toBe(portal.width);
  for (const name of ['About Me', 'Blog Posts']) {
    await page.getByRole('button', { name: `Close ${name}`, exact: true }).click();
  }
  await expect(slots).toHaveCount(0);
  await expect(vine.locator('.empty-vine')).toBeVisible();
  await expect(vine.locator('.app-vine')).toBeHidden();
});

test('window motion follows the launcher and task, and the next niche slides into place', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const shell = page.locator('[data-window="about"]');
  await shell.getByRole('button', { name: 'Close About Me' }).click();
  const tasks = page.getByRole('group', { name: 'Open windows' });
  const posts = tasks.getByRole('button', { name: 'Blog Posts' });
  const before = (await posts.boundingBox())!.x;
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const launch = page.locator('.start-menu [data-window-open="about"]');

  // Seek real browser animations so a slow test machine cannot miss the intermediate frame.
  const sample = async (control: typeof launch, progress: number, anchor: string) =>
    control.evaluate(
      (element, { progress, anchor }) => {
        (element as HTMLElement).click();
        const win = document.querySelector<HTMLElement>('[data-window="about"]')!;
        const animation = win.getAnimations()[0];
        animation.pause();
        animation.currentTime = Number(animation.effect!.getTiming().duration) * progress;
        const rect = win.getBoundingClientRect();
        const target = document.querySelector(anchor)!.getBoundingClientRect();
        const result = {
          centerDelta: rect.left + rect.width / 2 - target.left - target.width / 2,
          topDelta: rect.top - target.top,
          widthRatio: rect.width / win.offsetWidth,
          heightRatio: rect.height / win.offsetHeight,
        };
        animation.finish();
        return result;
      },
      { progress, anchor },
    );

  const opened = await sample(launch, 0, '[data-start-button]');
  expect(Math.abs(opened.centerDelta)).toBeLessThan(1);
  expect(Math.abs(opened.topDelta)).toBeLessThan(1);
  const bay = page.locator('[data-window-task="about"]').locator('..');
  await expect.poll(async () => (await posts.boundingBox())!.x - before).toBeGreaterThan(43);
  await bay.evaluate(async (el) => {
    await Promise.allSettled(el.getAnimations().map((a) => a.finished));
  });

  const target = '[data-window-task="about"]';
  const minimized = await sample(
    shell.getByRole('button', { name: 'Minimize About Me' }),
    0.9999,
    target,
  );
  await expect(shell).toBeHidden();
  const restored = await sample(tasks.getByRole('button', { name: 'About Me' }), 0, target);
  for (const frame of [minimized, restored]) {
    expect(Math.abs(frame.centerDelta)).toBeLessThan(1);
    expect(Math.abs(frame.topDelta)).toBeLessThan(1);
  }
  const shutter = await sample(shell.getByRole('button', { name: 'Close About Me' }), 0.8, target);
  expect(shutter.heightRatio).toBeLessThan(0.1);
  expect(shutter.widthRatio).toBeGreaterThan(shutter.heightRatio * 5);
  await expect(shell).toBeHidden();
  await expect.poll(async () => (await posts.boundingBox())!.x).toBeCloseTo(before, 1);
});
