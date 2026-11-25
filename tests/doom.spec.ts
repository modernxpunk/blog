import { expect, test } from '@playwright/test';

const article = '/blog/the-math-behind-doom/';

test('renders the article without JavaScript and links to the chapters', async ({
  browser,
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The static article HTML is identical across viewports');
  const noScript = await browser.newPage({ javaScriptEnabled: false });
  try {
    await noScript.goto(new URL(article, (await page.request.get('/')).url()).href);
    await expect(noScript.getByRole('heading', { level: 1 })).toHaveText('The Math Behind DOOM');
    await expect(noScript.getByRole('article').getByRole('heading', { level: 2 })).toHaveCount(9);
    await expect(noScript.locator('#perspective .equation')).toContainText('→ (400, 120)');
    await expect(noScript.locator('#perspective .equation')).toContainText('→ (400, 280)');
    await expect(noScript.getByRole('link', { name: /horizontal spans/ })).toHaveAttribute(
      'href',
      'https://github.com/id-Software/DOOM/blob/master/linuxdoom-1.10/r_plane.c',
    );
    await noScript.getByRole('link', { name: 'Play the game' }).click();
    await expect(noScript).toHaveURL(/#play$/);
  } finally {
    await noScript.close();
  }
});

test('the labs recalculate projections, traversal, and rendering workload', async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(article);
  const lab = (number: number) => page.locator(`[data-doom-lab="${number}"]`);
  const field = (number: number, name: string) => lab(number).locator(`[data-lab-value="${name}"]`);
  const control = (number: number, name: string) =>
    lab(number).locator(`[data-lab-control="${name}"]`);

  async function visit(number: number) {
    await lab(number).scrollIntoViewIfNeeded();
    await expect(lab(number)).toHaveAttribute('data-ready', 'true');
  }
  await expect(lab(7)).not.toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-game-position]')).toHaveText('—');
  await visit(1);
  await expect(lab(1).locator('[data-lab-view="frame"]')).toBeVisible();
  await expect(field(1, 'pose')).not.toHaveText('—');
  const pose = await field(1, 'pose').innerText();
  await control(1, 'yaw').fill('40');
  await expect(field(1, 'pose')).not.toHaveText(pose);
  const rotated = await field(1, 'pose').innerText();
  const map = lab(1).locator('[data-lab-view="map"]');
  await map.scrollIntoViewIfNeeded();
  if (isMobile) {
    await map.tap({ position: { x: 40, y: 42 } });
  } else {
    const bounds = (await map.boundingBox())!;
    await page.mouse.move(bounds.x + 50, bounds.y + 50);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 100, bounds.y + 80, { steps: 3 });
    await page.mouse.up();
  }
  await expect(field(1, 'pose')).not.toHaveText(rotated);

  await visit(2);
  await expect(field(2, 'focal')).toHaveText('320.0 px');
  if (isMobile) {
    await page.locator('#perspective').getByRole('link', { name: 'Jump to diagram' }).click();
    await expect(page).toHaveURL(/#perspective-diagram$/);
    await expect(page.locator('#perspective-diagram')).toBeFocused();
  }
  await expect(field(2, 'screen')).toHaveText('(400.00, 120.00)');
  await expect(field(2, 'screen-bottom')).toHaveText('(400.00, 280.00)');
  await expect(field(2, 'apparent-height')).toHaveText('160.0 px');
  await control(2, 'distance').fill('8');
  await expect(field(2, 'screen')).toHaveText('(360.00, 160.00)');
  await expect(field(2, 'screen-bottom')).toHaveText('(360.00, 240.00)');
  await expect(field(2, 'apparent-height')).toHaveText('80.0 px');
  const focal = await field(2, 'focal').innerText();
  await control(2, 'fov').fill('105');
  await expect(field(2, 'focal')).not.toHaveText(focal);
  await control(2, 'yaw').fill('180');
  await expect(field(2, 'screen')).toHaveText('Too close or behind');

  await visit(3);
  const visibility = lab(3).getByRole('combobox', { name: 'Visibility method' });
  await expect(field(3, 'projected')).not.toHaveText('—');
  const projected = await field(3, 'projected').innerText();
  await visibility.selectOption('naive');
  await expect(field(3, 'projected')).not.toHaveText(projected);

  const rays = page.locator('[data-doom-ray-lab]');
  const raySummary = rays.getByText('Compare with grid raycasting', { exact: true });
  await raySummary.click();
  await expect(rays.locator('[data-ray-depth]')).toHaveText('8.50 tiles');
  await rays.locator('[data-ray-column]').fill('75');
  await expect(rays.locator('[data-ray-hit]')).toHaveText('7, 5');
  await expect(rays.locator('[data-ray-depth]')).toHaveText('4.50 tiles');
  await rays.locator('[data-ray-fov]').fill('40');
  await expect(rays.locator('[data-ray-hit]')).toHaveText('11, 5');
  await expect(rays.locator('[data-ray-depth]')).toHaveText('8.50 tiles');
  await raySummary.click();

  const bspLink = page.getByRole('link', { name: 'BSP', exact: true });
  await bspLink.click();
  await expect(bspLink).toHaveAttribute('aria-current', 'location');
  await visit(4);
  await expect(field(4, 'step')).not.toHaveText('—');
  const first = await field(4, 'step').innerText();
  await lab(4).getByRole('button', { name: 'Next step' }).click();
  await expect(field(4, 'step')).not.toHaveText(first);
  await lab(4).getByRole('button', { name: 'Previous step' }).click();
  await expect(field(4, 'step')).toHaveText(first);
  const playTraversal = lab(4).getByRole('button', { name: 'Play', exact: true });
  const pauseTraversal = lab(4).getByRole('button', { name: 'Pause', exact: true });
  await playTraversal.press('Enter');
  await expect(pauseTraversal).toBeFocused();
  await pauseTraversal.press('Enter');
  await expect(playTraversal).toBeFocused();

  await visit(5);
  const stage = await field(5, 'stage').innerText();
  await lab(5).getByRole('button', { name: 'Next step' }).click();
  await expect(field(5, 'stage')).not.toHaveText(stage);
  await visit(6);
  const texture = lab(6).locator('canvas');
  const pixels = () => texture.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  await control(6, 'yaw').fill('28');
  const corrected = await pixels();
  await control(6, 'perspective').uncheck();
  expect((await pixels()) === corrected).toBe(false);
  await control(6, 'perspective').check();
  expect((await pixels()) === corrected).toBe(true);
  await control(6, 'style').selectOption('wireframe');
  await expect(field(6, 'columns')).not.toHaveText('—');

  await visit(7);
  await expect(field(7, 'frameMs')).toContainText(/\d/);
  await expect(lab(7)).toHaveAttribute('data-samples', /[1-9]/);
  await control(7, 'resolution').selectOption('160');
  await expect(lab(7).locator('[data-lab-view="frame"]')).toHaveAttribute('width', '160');
  expect(errors).toEqual([]);
});

test('the performance lab samples while only its framebuffer is in view', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 300 });
  await page.goto(article);
  const lab = page.locator('[data-doom-lab="7"]');
  const frame = lab.getByRole('img', { name: 'Live framebuffer' });
  await frame.evaluate((canvas) => canvas.scrollIntoView({ block: 'end', behavior: 'instant' }));
  await expect(frame).toBeInViewport({ ratio: 0.95 });
  await expect(lab.getByRole('img', { name: 'Recent frame times' })).not.toBeInViewport();
  await expect(lab.locator('[data-lab-value="fps"]')).toHaveText(/^\d+\.\d+$/);
});

test('starts the mission, moves and fires, inspects a wall, pauses, and restarts', async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${article}#play`);
  const playChapter = page.getByRole('link', { name: 'Play', exact: true });
  await expect(playChapter).toHaveAttribute('aria-current', 'location');
  await expect(playChapter).toBeInViewport({ ratio: 0.95 });
  const game = page.locator('[data-doom-game]');
  const item = (id: string) => game.locator(`[data-game-${id}]`);
  await expect(game).toHaveAttribute('data-game-state', 'ready');
  await expect(item('view')).toHaveAttribute('width', '426');
  await expect(item('view')).toHaveAttribute('height', '200');
  const display = (await item('view').boundingBox())!;
  expect(display.width / display.height).toBeCloseTo(16 / 9, 2);
  if (isMobile) await expect(game.getByRole('button', { name: 'Move forward' })).toBeDisabled();
  await item('inspector').check();
  await expect(game.getByText('Visible walls', { exact: true })).toBeVisible();
  // Both visible pieces of wall 16 count as one source wall from the starting view.
  await expect(item('visible')).toHaveText(/^11 \/ 146 ·/);
  await item('start').click();
  await expect(game).toHaveAttribute('data-game-state', 'playing');
  await expect(item('position')).toContainText(/\d/);
  await expect(item('camera')).toHaveText('0° / 91°');
  const shotDigits = game.locator('[data-hud-digits="shots"] path');
  const zeroGlyph = await shotDigits.getAttribute('d');
  const start = await item('position').innerText();

  if (isMobile) {
    const forward = game.getByRole('button', { name: 'Move forward' });
    await forward.tap();
    await expect(item('position')).not.toHaveText(start);
    await game.getByRole('button', { name: 'Fire' }).tap();
  } else {
    await item('view').focus();
    for (const chord of [
      { code: 'KeyS', metaKey: true },
      { code: 'KeyA', ctrlKey: true },
      { code: 'ArrowLeft', altKey: true },
    ]) {
      const allowed = await item('view').evaluate(
        (view, init) =>
          view.dispatchEvent(
            new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true }),
          ),
        chord,
      );
      expect(allowed).toBe(true);
    }
    await expect(item('position')).toHaveText(start);
    await page.keyboard.down('w');
    try {
      await expect(item('position')).not.toHaveText(start);
      await expect(game).toHaveAttribute('data-moving', '');
    } finally {
      await page.keyboard.up('w');
    }
    await page.keyboard.press('Space');
  }
  await expect(item('shots')).toHaveText(/[1-9]/);
  await expect(shotDigits).not.toHaveAttribute('d', zeroGlyph!);
  if (!isMobile) {
    const heading = await item('camera').innerText();
    await item('view').click();
    let locked = false;
    await expect
      .poll(async () => {
        locked = await page.evaluate(
          () => document.pointerLockElement?.hasAttribute('data-game-view') ?? false,
        );
        return locked || (await item('status').innerText()).includes('Turn with the arrow keys');
      })
      .toBe(true);
    if (locked) {
      await page.mouse.move(50, 100);
      await expect(item('camera')).not.toHaveText(heading);
      await page.evaluate(() => document.exitPointerLock());
    } else {
      await page.keyboard.down('ArrowRight');
      try {
        await expect(item('camera')).not.toHaveText(heading);
      } finally {
        await page.keyboard.up('ArrowRight');
      }
      await page.keyboard.press('Escape');
    }
    await expect(game).toHaveAttribute('data-game-state', 'paused');
    await item('start').click();
  }
  await item('wall').selectOption({ index: 1 });
  await expect(item('projection')).not.toHaveText('—');
  await expect(game).toHaveAttribute('data-game-state', 'playing');
  await item('resolution').selectOption('320');
  await expect(item('view')).toHaveAttribute('width', '320');
  await expect(item('view')).toHaveAttribute('height', '150');
  await item('pause').click();
  await expect(game).toHaveAttribute('data-game-state', 'paused');
  await expect(item('menu-title')).toHaveText('Paused');
  await item('menu-restart').click();
  await expect(item('health')).toHaveText('100');
  await expect(item('shots')).toHaveText('0');
  await page
    .getByRole('link', { name: 'BSP', exact: true })
    .evaluate((link) => link.focus({ preventScroll: true }));
  await expect(game).toHaveAttribute('data-game-state', 'paused');
  expect(errors).toEqual([]);
});
