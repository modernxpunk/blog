import { expect, test } from '@playwright/test';
import { withTenWindows } from './fixtures/dock-windows';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('modernpunk-desktop-effects', 'system'));
});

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
  await open('recipes');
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

test('window opening follows the launcher and the next niche slides into place on close', async ({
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

  const shutter = await sample(
    shell.getByRole('button', { name: 'Close About Me' }),
    0.8,
    '[data-window-task="about"]',
  );
  expect(shutter.heightRatio).toBeLessThan(0.1);
  expect(shutter.widthRatio).toBeGreaterThan(shutter.heightRatio * 5);
  await expect(shell).toBeHidden();
  await expect.poll(async () => (await posts.boundingBox())!.x).toBeCloseTo(before, 1);
});

test('Genie bends the window pixels into its own icon and reverses the same surface', async ({
  page,
  isMobile,
}) => {
  // Preserve GPU pixels for readback between paints. Exercise the software path on mobile.
  await page.addInitScript((software) => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(get, canvas, args) {
        if (args[0] === 'webgl') {
          if (software) return null;
          args[1] = { ...args[1], preserveDrawingBuffer: true };
        }
        return Reflect.apply(get, canvas, args);
      },
    });
  }, isMobile);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const shell = page.locator('[data-window="posts"]');
  const result = await shell.evaluate(async (el, mobile) => {
    const win = el as HTMLElement;
    const dock = document.querySelector<HTMLButtonElement>('[data-window-task="posts"]')!;
    // Measure a painted surface, including its interior texture. Widen one window to the desktop.
    Object.assign(win.style, {
      position: 'absolute',
      left: mobile ? '11vw' : '0',
      top: mobile ? '12vh' : '0',
      right: 'auto',
      width: mobile ? '82vw' : '100vw',
      maxWidth: 'none',
      height: '72vh',
    });
    const paint = document.createElement('div');
    paint.style.cssText =
      'position:absolute;inset:0;z-index:4;background:linear-gradient(#00ff00 48%,#00ffff 48% 52%,#00ff00 52%);pointer-events:none';
    win.append(paint);
    win.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const rest = win.getBoundingClientRect().toJSON();
    win.querySelector<HTMLButtonElement>('[data-window-minimize]')!.click();
    const motion = win.getAnimations()[0];
    const ms = Number(motion.effect!.getTiming().duration);
    const raf = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const ready = async () => {
      while (!win.hasAttribute('data-genie')) {
        if (!win.getAnimations().length) throw new Error('Genie finished without drawing');
        await raf();
      }
    };
    await ready();
    const mesh = win.querySelector<HTMLCanvasElement>(':scope > canvas')!;
    async function sample(animation: Animation, p: number) {
      animation.pause();
      animation.currentTime = ms * p;
      await raf();
      const canvas = win.querySelector<HTMLCanvasElement>(':scope > canvas')!;
      const rect = canvas.getBoundingClientRect();
      const read = document.createElement('canvas');
      const w = (read.width = Math.ceil(rect.width));
      const h = (read.height = Math.ceil(rect.height));
      const ctx = read.getContext('2d')!;
      ctx.drawImage(canvas, 0, 0, w, h);
      const pixels = ctx.getImageData(0, 0, w, h).data;
      const rows = [];
      let cyan = 0;
      for (let y = 0; y < h; y++) {
        let first = w,
          last = -1;
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (pixels[i] < 12 && pixels[i + 1] > 240 && pixels[i + 3] > 200) {
            first = Math.min(first, x);
            last = x;
            if (pixels[i + 2] > 235) cyan++;
          }
        }
        if (last >= first) rows.push({ x: rect.x + first, y: rect.y + y, w: last - first + 1 });
      }
      if (!rows.length)
        throw new Error(`Blank window texture at ${p} (${animation.playbackRate}×)`);
      return {
        top: rows[0],
        bottom: rows.at(-1)!,
        quarter: rows[Math.floor(rows.length / 4)],
        cyan,
      };
    }
    const full = await sample(motion, 0);
    const bend = await sample(motion, 0.48);
    const about = document.querySelector<HTMLElement>('[data-window="about"]')!;
    about.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const raised = Number(about.style.zIndex) > Number(win.style.zIndex);
    dock.click(); // Reverse while still curved.
    const reversed = win.getAnimations()[0];
    const same = motion === reversed && mesh === win.querySelector(':scope > canvas');
    const back = await sample(reversed, 0.48);
    reversed.finish();
    await raf();
    await raf();
    win.querySelector<HTMLButtonElement>('[data-window-minimize]')!.click();
    await ready();
    const second = win.getAnimations()[0];
    second.pause();
    await Promise.allSettled(
      dock
        .querySelector('img')!
        .getAnimations()
        .map((a) => a.finished),
    );
    const end = await sample(second, 0.9999);
    const icon = dock.querySelector('img')!.getBoundingClientRect().toJSON();
    second.finish();
    await raf();
    await raf();
    const hidden = win.hidden && !win.querySelector(':scope > canvas');
    dock.click();
    await ready();
    const restore = win.getAnimations()[0];
    const emerge = await sample(restore, 0.98);
    restore.finish();
    await raf();
    await raf();
    return {
      raised,
      ms,
      rest,
      full,
      bend,
      back,
      same,
      end,
      icon,
      hidden,
      emerge,
      restored: win.getBoundingClientRect().toJSON(),
    };
  }, isMobile);
  expect(result.ms).toBeGreaterThanOrEqual(500);
  expect(result.ms).toBeLessThanOrEqual(700);
  expect(Math.abs(result.rest.width - result.full.top.w)).toBeLessThan(3);
  expect(result.bend.cyan).toBeGreaterThan(40);
  expect(result.bend.top.w).toBeGreaterThan(result.bend.bottom.w * 2);
  // A tapered trapezoid would lose one quarter of its width in the first quarter.
  expect(result.bend.top.w - result.bend.quarter.w).toBeLessThan(
    (result.bend.top.w - result.bend.bottom.w) * 0.21,
  );
  expect(result.same).toBe(true);
  expect(result.raised).toBe(true);
  expect(Math.abs(result.bend.top.w - result.back.top.w)).toBeLessThan(4);
  expect(Math.abs(result.end.top.x - result.icon.x)).toBeLessThan(2);
  expect(Math.abs(result.end.top.y - result.icon.y)).toBeLessThan(2);
  expect(Math.abs(result.end.top.w - result.icon.width)).toBeLessThan(2);
  expect(result.hidden).toBe(true);
  expect(result.emerge.top.w).toBeLessThan(result.icon.width * 1.35);
  expect(result.restored).toEqual(result.rest);
  await expect(shell.locator('[data-window-bar]')).toBeFocused();
});
