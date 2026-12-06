import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { articleDate } from '../src/content/article-date';

async function xmlLinks(page: Page, request: APIRequestContext, path: string, selector: string) {
  const response = await request.get(path);
  expect(response.status(), path).toBe(200);
  return page.evaluate(
    ({ xml, selector }) => {
      const document = new DOMParser().parseFromString(xml, 'application/xml');
      const error = document.querySelector('parsererror');
      if (error) throw new Error(error.textContent ?? 'Invalid XML');
      return Array.from(document.querySelectorAll(selector), (link) => link.textContent!.trim());
    },
    { xml: await response.text(), selector },
  );
}

test('the cathedral wallpaper pans its individual layers by depth', async ({ page, isMobile }) => {
  const depthOrder = ['sky', 'cirrus', 'lake', 'inlet-haze', 'abbey', 'mist', 'balustrade', 'bank'];
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => localStorage.setItem('modernpunk-parallax', 'off'));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Parallax', exact: true })).toHaveCount(0);
  const wallpaper = page.locator('[data-parallax]');
  await expect(wallpaper).toBeVisible();
  await expect(wallpaper).toHaveAttribute('data-ready', '');
  const layers = wallpaper.locator('img[data-depth]');
  await expect(layers).toHaveCount(depthOrder.length);
  await expect
    .poll(() =>
      layers.evaluateAll((elements) =>
        elements.map((element) => {
          const image = element as HTMLImageElement;
          return image.complete && image.naturalWidth > 0 ? image.dataset.depth : '';
        }),
      ),
    )
    .toEqual(depthOrder);
  expect(
    await layers.evaluateAll(
      (elements) =>
        new Set(elements.map((element) => (element as HTMLImageElement).currentSrc)).size,
    ),
  ).toBe(depthOrder.length);
  const offsets = () =>
    wallpaper
      .locator('[data-plane]')
      .evaluateAll((elements) =>
        elements.map((layer) => Number.parseFloat(getComputedStyle(layer).translate) || 0),
      );
  const atRest = depthOrder.map(() => 0);
  await expect.poll(offsets).toEqual(atRest);

  const workspace = (await page.locator('.workspace').boundingBox())!;
  const expectDepth = async (direction: 1 | -1) => {
    await expect
      .poll(async () => {
        const movement = (await offsets()).map((offset) => offset * direction);
        return movement.every((offset, index) => offset > (movement[index - 1] ?? 0));
      })
      .toBe(true);
    await expect(wallpaper.locator('[data-depth="abbey"]')).toHaveCSS('transform', 'none');
  };
  const expectRest = async () => {
    await expect.poll(offsets).toEqual(atRest);
  };

  if (isMobile) {
    const touch = await page.context().newCDPSession(page);
    const stage = (await page.locator('.desktop-stage').boundingBox())!;
    const x = stage.x + 16;
    const y = stage.y + stage.height * 0.4;
    expect(
      await page.evaluate(
        ({ x, y }) => {
          const target = document.elementFromPoint(x, y);
          return Boolean(target?.closest('.workspace') && !target.closest('a, button'));
        },
        { x, y },
      ),
    ).toBe(true);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + 85, y }],
    });
    await expectDepth(1);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expectRest();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const coverage = await wallpaper.boundingBox();
    expect(coverage!.y).toBe(0);
    expect(coverage!.height).toBeGreaterThanOrEqual(page.viewportSize()!.height);
    return;
  }

  const hoverX = workspace.x + workspace.width * 0.8;
  const hoverY = workspace.y + workspace.height * 0.25;
  const shortcuts = page.getByRole('navigation', { name: 'Desktop shortcuts' });
  const shortcut = shortcuts.getByRole('link', { name: 'Open About Me' });
  const shortcutAtRest = await shortcut.boundingBox();
  await page.mouse.move(hoverX, hoverY);
  await expectDepth(-1);
  await page.mouse.move(workspace.x + workspace.width * 0.2, hoverY);
  await expectDepth(1);
  expect(await shortcut.boundingBox()).toEqual(shortcutAtRest);
  const taskbar = (await page.getByRole('contentinfo').boundingBox())!;
  await page.mouse.move(1, taskbar.y + taskbar.height / 2);
  await expectRest();
});

test('system mode uses the complete still and responds to reduced-motion changes', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('modernpunk-desktop-effects', 'system'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const wallpaper = page.locator('[data-parallax]');
  const painting = wallpaper.locator('.painting');
  const foreground = wallpaper.locator('[data-depth="balustrade"]');
  await expect(painting).toHaveCSS('background-image', /cathedral-(landscape|portrait|panorama)/);
  await expect(wallpaper.locator('img[src]')).toHaveCount(0);
  await page.mouse.move(1, 1);
  await expect(foreground).toBeHidden();

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(wallpaper).toHaveAttribute('data-ready', '');
  await expect(foreground).toBeVisible();
  await expect(wallpaper.locator('[data-depth="mist"]')).toHaveCSS('animation-name', /lake-mist/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(foreground).toBeHidden();
  await expect(wallpaper.locator('[data-depth="mist"]')).toHaveCSS('animation-name', 'none');
  await expect(painting).toHaveCSS('background-image', /cathedral-(landscape|portrait|panorama)/);
});

test('desktop effects default to on and remember a different choice after reload', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const plate = Promise.withResolvers<void>();
  await page.route('**/abbey.*.webp', async (route) => {
    await plate.promise;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const start = page.getByRole('button', { name: 'Start', exact: true });
  const setting = page.getByLabel('Desktop effects');
  const scene = page.locator('[data-parallax]');
  const foreground = scene.locator('[data-plane="balustrade"]');
  await page.mouse.move(28, 100);
  plate.resolve();
  await expect(scene).toHaveAttribute('data-ready', '');
  await expect
    .poll(() => foreground.evaluate((el) => parseFloat(getComputedStyle(el).translate)))
    .toBeGreaterThan(2);
  const about = page.locator('[data-window="about"]');
  const task = page.locator('[data-window-task="about"]');
  // Observe actual painted frames even if a busy browser completes the motion between assertions.
  await about.evaluate((el) => {
    new MutationObserver(() => {
      if (el.hasAttribute('data-genie'))
        el.setAttribute('data-tested-genie', el.getAttribute('data-window-state')!);
    }).observe(el, { attributes: true, attributeFilter: ['data-genie'] });
  });
  await about.getByRole('button', { name: 'Minimize About Me' }).click();
  await expect(about).toBeHidden();
  await expect(about).toHaveAttribute('data-tested-genie', 'minimized');
  await task.click();
  await expect(about).toHaveAttribute('data-tested-genie', 'open');
  await page.reload();
  await expect(scene).toHaveAttribute('data-ready', '');
  await start.click();
  await expect(setting).toHaveValue('on');
  await setting.selectOption('system');
  await expect(foreground).toBeHidden();
  await page.reload();
  await expect(scene.locator('img[src]')).toHaveCount(0);
  await start.click();
  await expect(setting).toHaveValue('system');
  await setting.selectOption('off');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await start.click();
  await expect(setting).toHaveValue('off');
  await expect(scene.locator('img[src]')).toHaveCount(0);
});

test('opening the local preview in another browser carries its explicit effects setting', async ({
  page,
  browser,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?preview=desktop#about');
  await expect(page).toHaveURL('/?preview=desktop&motion=on#about');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByLabel('Desktop effects').selectOption('on');
  const shared = new URL(page.url());
  expect(shared.searchParams.get('motion')).toBe('on');
  expect(shared.searchParams.get('preview')).toBe('desktop');
  expect(shared.hash).toBe('#about');

  const external = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await external.addInitScript(() => {
      if (!localStorage.getItem('modernpunk-desktop-effects'))
        localStorage.setItem('modernpunk-desktop-effects', 'off');
    });
    await external.goto(shared.href);
    const scene = external.locator('[data-parallax]');
    await expect(scene).toHaveAttribute('data-ready', '');
    await expect(external).toHaveURL(shared.href);
    await external.getByRole('button', { name: 'Start', exact: true }).click();
    const setting = external.getByLabel('Desktop effects');
    await expect(setting).toHaveValue('on');
    await setting.selectOption('system');
    await expect(external).toHaveURL(/\/\?preview=desktop#about$/);
    await external.reload();
    await expect(scene.locator('img[src]')).toHaveCount(0);
    await expect(page.getByLabel('Desktop effects')).toHaveValue('on');
  } finally {
    await external.close();
  }
});

test('an unavailable architectural plate leaves the whole wallpaper visible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const missing = page.waitForEvent('requestfailed', (request) =>
    /\/abbey\.[^/]+\.webp/.test(request.url()),
  );
  await page.route('**/abbey.*.webp', (route) => route.abort());
  await page.goto('/');
  await missing;
  await expect(page.locator('[data-parallax] .painting')).toHaveCSS(
    'background-image',
    /cathedral-(landscape|portrait|panorama)/,
  );
  await expect(page.locator('[data-depth="sky"]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeEnabled();
});

test('a slow compositor keeps depth and water with still atmospheric layers', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => frame((time) => callback(time * 10));
  });
  await page.goto('/');
  const wallpaper = page.locator('[data-parallax]');
  await expect(wallpaper).toHaveAttribute('data-quiet', '');
  await expect(wallpaper.locator('[data-depth="cirrus"]')).toHaveCSS('animation-name', 'none');
  await expect(wallpaper.locator('[data-depth="balustrade"]')).toBeVisible();
  await expect(wallpaper.locator('canvas[data-painted]')).toHaveCount(2);
});

test('the painted waterfalls remain visible while the GPU current recovers', async ({ page }) => {
  await page.goto('/');
  const scene = page.locator('[data-parallax][data-ready]');
  const falls = scene.locator('canvas[data-cascade]');
  await expect(scene.locator('[data-depth="abbey"]')).toBeVisible();
  const webgl = await falls.evaluate((el) =>
    Boolean((el as HTMLCanvasElement).getContext('webgl')),
  );
  if (!webgl) {
    await expect(falls).not.toHaveAttribute('data-flowing', '');
    return;
  }
  await expect(falls).toHaveAttribute('data-flowing', '');
  const extension = await falls.evaluateHandle((el) =>
    (el as HTMLCanvasElement).getContext('webgl')!.getExtension('WEBGL_lose_context'),
  );
  if (await extension.evaluate((value) => value !== null)) {
    await extension.evaluate((ext) => ext!.loseContext());
    await expect(falls).not.toHaveAttribute('data-flowing', '');
    await expect(scene.locator('[data-depth="abbey"]')).toBeVisible();
    await extension.evaluate((ext) => ext!.restoreContext());
    await expect(falls).toHaveAttribute('data-flowing', '');
  }
  await extension.dispose();
});

test('the guardian turns its head while the perch and wing mount stay fixed', async ({ page }) => {
  await page.goto('/');
  const guardian = page.locator('[data-ready] [data-guardian]');
  await expect(guardian).toBeVisible();
  const poses = await guardian.evaluate((rig) => {
    for (const animation of rig.getAnimations({ subtree: true })) animation.pause();
    const sample = (name: string, phase: number) => {
      const part = rig.querySelector<HTMLElement>(`[data-limb="${name}"]`)!;
      const [animation] = part.getAnimations();
      if (animation) {
        const timing = animation.effect!.getTiming();
        animation.currentTime = Number(timing.duration) * phase + (timing.delay ?? 0);
      }
      const { x, y, width, height } = part.getBoundingClientRect();
      return { box: [x, y, width, height], decoded: part.querySelector('img')!.naturalWidth > 0 };
    };
    const neutral = ['body', 'head', 'wing'].map((part) => sample(part, 0.05));
    const turned = [sample('body', 0), sample('head', 0.28), sample('wing', 0.39)];
    return { neutral, turned };
  });
  expect(poses.neutral.every((part) => part.decoded)).toBe(true);
  expect(poses.turned[0].box).toEqual(poses.neutral[0].box);
  expect(poses.turned[2].box).toEqual(poses.neutral[2].box);
  expect(
    poses.turned[1].box.some((value, j) => Math.abs(value - poses.neutral[1].box[j]) > 1),
  ).toBe(true);
});

test('lake reflections move at rest, freeze for DOOM, and resume after minimizing', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const wallpaper = page.locator('[data-parallax]');
  const water = wallpaper.locator('canvas[data-painted]');
  await expect(water).toHaveCount(2);
  const reflections = () =>
    water.evaluateAll((bands) =>
      bands.map((band) => {
        const canvas = band as HTMLCanvasElement;
        // The first patch contains moonlight, the second the reflection of a bridge lamp.
        const x = canvas.width * (canvas.parentElement!.dataset.plane === 'lake' ? 0.67 : 0.39);
        const pixels = canvas.getContext('2d')!.getImageData(x, canvas.height * 0.25, 24, 8).data;
        return Array.from(pixels).join(',');
      }),
    );
  const still = await reflections();
  await expect
    .poll(async () => (await reflections()).every((patch, i) => patch !== still[i]))
    .toBe(true);
  const game = page.locator('[data-window="doom"]');
  await page
    .getByRole('navigation', { name: 'Desktop shortcuts' })
    .getByRole('link', { name: 'DOOM' })
    .click();
  await expect(wallpaper).toHaveAttribute('data-paused', '');
  await expect(wallpaper.locator('[data-limb="head"]')).toHaveCSS('animation-play-state', 'paused');
  await expect(wallpaper.locator('[data-depth="cirrus"]')).toHaveCSS(
    'animation-play-state',
    'paused',
  );
  const frozen = await reflections();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 180)));
  expect(await reflections()).toEqual(frozen);
  await game.locator('[data-window-minimize]').click();
  await expect(wallpaper).not.toHaveAttribute('data-paused', '');
  await expect(wallpaper.locator('[data-limb="head"]')).toHaveCSS(
    'animation-play-state',
    'running',
  );
  await expect
    .poll(async () => (await reflections()).some((patch, i) => patch !== frozen[i]))
    .toBe(true);
});

test('desktop shortcut artwork forms a reachable arc above the taskbar', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(isMobile ? { width: 390, height: 664 } : { width: 1280, height: 720 });
  await page.goto('/');
  const shortcuts = page.getByRole('navigation', { name: 'Desktop shortcuts' });
  const about = shortcuts.getByRole('link', { name: 'Open About Me' });
  const blog = shortcuts.getByRole('link', { name: 'Open Blog Posts' });
  const doom = shortcuts.getByRole('link', { name: 'DOOM' });
  const [left, middle, right] = await Promise.all([
    about.boundingBox(),
    blog.boundingBox(),
    doom.boundingBox(),
  ]);
  expect(left!.x).toBeLessThan(middle!.x);
  expect(middle!.x).toBeLessThan(right!.x);
  expect(middle!.y).toBeLessThan(left!.y);
  expect(left!.y).toBe(right!.y);
  for (const shortcut of [about, blog, doom]) await expect(shortcut).toBeInViewport({ ratio: 1 });
  if (!isMobile) {
    const taskbar = (await page.getByRole('contentinfo').boundingBox())!;
    for (const name of ['About Me', 'Blog Posts']) {
      const folder = (await page.getByRole('region', { name }).boundingBox())!;
      expect(folder.y + folder.height).toBeLessThanOrEqual(taskbar.y);
    }
  }
  const labels = shortcuts.locator('a > span:last-child');
  await expect
    .poll(() =>
      labels.evaluateAll((items) =>
        items.map((label) => {
          const { x, y, width, height } = label.getBoundingClientRect();
          const target = document.elementFromPoint(x + width / 2, y + height / 2);
          return target?.closest('a') === label.parentElement;
        }),
      ),
    )
    .toEqual([true, true, true, true]);
  await expect(page.locator('[data-black-hole]')).toHaveCount(0);
});

test('resizing a window adds carved repeats around fixed corners and a centered sill jewel', async ({
  page,
}) => {
  await page.goto('/');
  const shell = page.locator('[data-window="about"]');
  await expect(shell).toBeVisible();
  const samples = await shell.evaluate((window) => {
    const frame = window.querySelector<HTMLElement>('.window-carving')!;
    const sill = frame.querySelector<HTMLElement>('.window-sill')!;
    return [
      [240, 250],
      [530, 390],
      [830, 630],
    ].map(([width, height]) => {
      Object.assign(window.style, { width: width + 'px', height: height + 'px', maxWidth: 'none' });
      const corner = sill.querySelector('img')!.getBoundingClientRect();
      const jewel = sill.querySelector('.sill-keystone')!.getBoundingClientRect();
      const box = sill.getBoundingClientRect();
      const shaft = getComputedStyle(frame, '::before');
      const band = getComputedStyle(sill, '::before');
      return {
        centerError: Math.abs(jewel.x + jewel.width / 2 - box.x - box.width / 2),
        corner: [corner.width, corner.height],
        shaft: parseFloat(shaft.height),
        run: parseFloat(band.width),
        tile: [shaft.width, shaft.backgroundSize, band.height, band.backgroundSize],
        repeats: [shaft.backgroundRepeat, band.backgroundRepeat],
      };
    });
  });
  for (const sample of samples) {
    expect(sample.centerError).toBeLessThan(0.1);
    expect(sample.corner).toEqual(samples[0].corner);
    expect(sample.tile).toEqual(samples[0].tile);
    expect(sample.repeats).toEqual(['repeat-y', 'repeat-x']);
  }
  expect(samples[2].shaft - samples[0].shaft).toBeCloseTo(380, 0);
  expect(samples[2].run).toBeGreaterThan(samples[1].run);
});

test('hanging window controls keep their hit targets and respect reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const blog = page.getByRole('region', { name: 'Blog Posts' });
  const close = blog.getByRole('button', { name: 'Close Blog Posts' });
  const minimize = blog.getByRole('button', { name: 'Minimize Blog Posts' });
  const first = (await minimize.boundingBox())!;
  const second = (await close.boundingBox())!;
  expect(first.width).toBeGreaterThanOrEqual(44);
  expect(first.height).toBeGreaterThanOrEqual(44);
  expect(first.x + first.width).toBeLessThanOrEqual(second.x);
  await minimize.focus();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  const shield = close.locator('.pendant');
  await expect(shield).not.toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(shield).toHaveCSS('animation-name', 'none');
  await expect(blog.locator('.sill-keystone')).toHaveCSS('animation-name', 'none', {
    pseudo: 'after',
  });
});

test('desktop windows minimize, restore, close, and reopen', async ({ page, isMobile }) => {
  await page.goto('/');
  const heading = page.getByRole('heading', { name: 'ModernPunk', exact: true });
  await expect(heading).toHaveCount(1);
  await expect(
    page.getByRole('region', { name: 'About Me' }).getByRole('heading', { name: 'ModernPunk' }),
  ).toBeVisible();
  await expect(
    page.getByText('I build things for the web and write about how they work.', { exact: true }),
  ).toHaveCount(0);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/);
  await expect(page.getByRole('banner')).toHaveCount(0);
  const taskbar = page.getByRole('contentinfo');
  await expect(taskbar.getByRole('link', { name: 'RSS', exact: true })).toHaveAttribute(
    'href',
    '/rss.xml',
  );
  const start = taskbar.getByRole('button', { name: 'Start', exact: true });
  const startBounds = (await start.boundingBox())!;
  expect(startBounds.x).toBeGreaterThanOrEqual(0);
  expect(startBounds.x).toBeLessThan(isMobile ? 24 : 40);
  const crest = taskbar.locator('.dock-crest');
  if (isMobile) {
    await expect(crest).toBeHidden();
  } else {
    await expect(crest).toBeVisible();
    await expect(crest).toHaveAttribute('aria-hidden', 'true');
    const crestBox = (await crest.boundingBox())!;
    expect(crestBox.x + crestBox.width / 2).toBeCloseTo(page.viewportSize()!.width / 2, 0);
  }
  const openWindows = page.getByRole('group', { name: 'Open windows' });
  const activate = (control: Locator) => (isMobile ? control.tap() : control.press('Enter'));
  for (const [id, name] of [
    ['about', 'About Me'],
    ['posts', 'Blog Posts'],
  ]) {
    const window = page.locator('[data-window]').filter({ has: page.locator(`#${id}`) });
    const titleBar = window.locator('[data-window-bar]');
    const task = openWindows.getByRole('button', { name, exact: true });
    const shortcut = page.getByRole('link', { name: `Open ${name}`, exact: true });
    await expect(window).toBeVisible();
    await expect(task).toBeVisible();
    await expect(task).toHaveText('');
    await expect(task.locator('img')).toBeVisible();
    await expect(task.locator('img')).toHaveAttribute(
      'src',
      (await shortcut.locator('img').getAttribute('src'))!,
    );

    await activate(window.getByRole('button', { name: `Minimize ${name}`, exact: true }));
    await expect(window).toBeHidden();
    await expect(task).toBeVisible();
    await activate(task);
    await expect(window).toBeVisible();
    await expect(titleBar).toBeFocused();

    await activate(window.getByRole('button', { name: `Close ${name}`, exact: true }));
    await expect(window).toBeHidden();
    await expect(task).toBeHidden();
    await activate(shortcut);
    await expect(window).toBeVisible();
    await expect(task).toBeVisible();
    await expect(titleBar).toBeFocused();
  }
});

test('the Start menu launches a window and restores focus after closing', async ({ page }) => {
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Start', exact: true });
  const menu = page.getByRole('navigation', { name: 'Launch a window' });
  await expect(menu).toBeHidden();
  await start.press('Enter');
  await expect(menu).toBeVisible();
  for (const name of ['About Me', 'Blog Posts', 'DOOM']) {
    await expect(menu.getByRole('link', { name, exact: true })).toBeVisible();
  }
  const menuPosition = () =>
    menu.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const start = document.querySelector('[data-start-button]')!.getBoundingClientRect();
      const left = Math.max(8, Math.min(start.left, innerWidth - bounds.width - 8));
      return {
        insideViewport: bounds.left >= 8 && bounds.right <= innerWidth - 8 && bounds.top >= 0,
        aboveStart: bounds.bottom <= start.top,
        anchored: Math.abs(bounds.left - left) < 1,
      };
    });
  const viewport = page.viewportSize()!;
  for (const width of [viewport.width, Math.max(320, viewport.width - 160)]) {
    await page.setViewportSize({ ...viewport, width });
    await expect.poll(menuPosition).toEqual({
      insideViewport: true,
      aboveStart: true,
      anchored: true,
    });
  }
  await page.setViewportSize(viewport);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(start).toBeFocused();

  const posts = page.locator('[data-window="posts"]');
  await posts.getByRole('button', { name: 'Close Blog Posts' }).click();
  await expect(posts).toBeHidden();
  await start.click();
  await menu.getByRole('link', { name: 'Blog Posts', exact: true }).click();
  const titleBar = posts.locator('[data-window-bar]');
  const task = page.getByRole('group', { name: 'Open windows' }).getByRole('button', {
    name: 'Blog Posts',
    exact: true,
  });
  await expect(menu).toBeHidden();
  await expect(posts).toBeVisible();
  await expect(titleBar).toBeFocused();
  await posts.getByRole('button', { name: 'Minimize Blog Posts' }).click();
  await expect(posts).toBeHidden();
  await expect(task).toBeFocused();
  await task.click();
  await expect(posts).toBeVisible();
  await posts.getByRole('button', { name: 'Close Blog Posts' }).click();
  await expect(posts).toBeHidden();
  await expect(start).toBeFocused();
});

test('DOOM fits the desktop window and pauses when minimized', async ({ page, isMobile }) => {
  await page.goto('/');
  const shell = page.locator('[data-window="doom"]');
  const shortcut = page.getByRole('link', { name: 'DOOM', exact: true });
  const iframe = shell.locator('iframe');
  await expect(shell).toBeHidden();
  await expect(iframe).not.toHaveAttribute('src');
  await shortcut.click();
  await expect(page).toHaveURL('/?motion=on');
  await expect(shell).toBeVisible();
  const frame = iframe.contentFrame();
  const game = frame.locator('[data-doom-game]');
  const touch = frame.getByRole('group', { name: 'On-screen controls' });
  await expect(frame.locator('#doom-controls')).toBeHidden();
  await expect(frame.locator('.game-toolbar')).toBeHidden();
  await expect(touch).toBeHidden();
  await expect(frame.getByRole('button', { name: 'Options', exact: true })).toBeVisible();
  await expect(frame.getByRole('button', { name: 'Fullscreen', exact: true })).toBeHidden();

  const fitsFrame = () =>
    game.evaluate((element) => {
      const scene = element.querySelector('[data-game-viewport]')!.getBoundingClientRect();
      const hud = element.querySelector('.hud')!.getBoundingClientRect();
      const { clientHeight, clientWidth, scrollHeight, scrollWidth } =
        element.ownerDocument.documentElement;
      return (
        scene.height > 0 &&
        hud.height > 0 &&
        Math.abs(scene.bottom - hud.top) <= 1 &&
        Math.abs(hud.bottom - clientHeight) <= 2 &&
        scrollHeight <= clientHeight + 1 &&
        scrollWidth <= clientWidth + 1
      );
    });
  await expect.poll(fitsFrame).toBe(true);
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 900, height: 560 });
  await expect.poll(fitsFrame).toBe(true);

  await frame.getByRole('button', { name: 'Start mission' }).click();
  await expect(game).toHaveAttribute('data-game-state', 'playing');
  if (isMobile) {
    await expect(touch).toBeVisible();
    await expect.poll(fitsFrame).toBe(true);
    const touchBox = (await touch.boundingBox())!;
    const hudBox = (await frame.getByRole('group', { name: 'Mission HUD' }).boundingBox())!;
    expect(touchBox.y + touchBox.height).toBeLessThanOrEqual(hudBox.y + 1);
    const taskbar = page.getByRole('contentinfo');
    const tasks = taskbar.getByRole('group', { name: 'Open windows' });
    for (const control of [
      ...(await tasks.getByRole('button').all()),
      taskbar.getByRole('button', { name: 'Start', exact: true }),
      taskbar.getByRole('link', { name: 'RSS', exact: true }),
    ]) {
      await control.scrollIntoViewIfNeeded();
      await expect(control).toBeInViewport({ ratio: 1 });
      expect(
        await control.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
        }),
      ).toBe(true);
    }
  }
  await shell.getByRole('button', { name: 'Minimize DOOM' }).click();
  await expect(shell).toBeHidden();
  await expect(game).toHaveAttribute('data-game-state', 'paused');
  const task = page
    .getByRole('group', { name: 'Open windows' })
    .getByRole('button', { name: 'DOOM', exact: true });
  await task.click();
  await expect(frame.getByRole('button', { name: 'Resume mission' })).toBeVisible();
  await shell.getByRole('button', { name: 'Close DOOM' }).click();
  await expect(shell).toBeHidden();
  await expect(task).toBeHidden();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Launch a window' })
    .getByRole('link', { name: 'About Me', exact: true })
    .click();
  await page.getByRole('link', { name: /^Play DOOM/ }).click();
  await expect(shell).toBeVisible();
  await shell.evaluate(async (window) => {
    await Promise.allSettled(window.getAnimations().map((animation) => animation.finished));
  });
  await frame.getByRole('button', { name: 'Resume mission' }).click();
  await expect(game).toHaveAttribute('data-game-state', 'playing');
  await shell.getByRole('button', { name: 'Close DOOM' }).click();
  await expect(shell).toBeHidden();
  await expect(game).toHaveAttribute('data-game-state', 'paused');
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
});

test('desktop shortcuts snap to empty slots, swap, and retain their positions', async ({
  page,
  isMobile,
}) => {
  await page.addInitScript(
    ({ layout, slots }) => localStorage.setItem(`modernpunk-desktop-icon-slots-${layout}`, slots),
    isMobile ? { layout: '5x4', slots: '[6,7,8]' } : { layout: '9x5', slots: '[1,2,3]' },
  );
  await page.goto('/');
  const shortcuts = page.getByRole('navigation', { name: 'Desktop shortcuts' });
  const about = shortcuts.getByRole('link', { name: 'Open About Me' });
  const blog = shortcuts.getByRole('link', { name: 'Open Blog Posts' });
  const shell = page.locator('[data-window="about"]');
  const grid = async () =>
    shortcuts.evaluate((element) => {
      const style = getComputedStyle(element);
      const { x, y, width, height } = element.getBoundingClientRect();
      const columns = Number(style.getPropertyValue('--slot-columns'));
      const rows = Number(style.getPropertyValue('--slot-rows'));
      return { x, y, cellWidth: width / columns, cellHeight: height / rows };
    });
  const slot = (shortcut: Locator) =>
    shortcut.evaluate((element) => {
      const style = getComputedStyle(element);
      return [
        Number(style.getPropertyValue('--slot-column')),
        Number(style.getPropertyValue('--slot-row')),
      ];
    });
  const touch = isMobile ? await page.context().newCDPSession(page) : null;
  const drag = async (shortcut: Locator, x: number, y: number) => {
    const source = (await shortcut.boundingBox())!;
    const start = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
    if (touch) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return;
    }
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 5 });
    await page.mouse.up();
  };

  await shell.getByRole('button', { name: 'Close About Me' }).click();
  await expect(shell).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 0));
  const { x, y, cellWidth, cellHeight } = await grid();
  expect(cellWidth).toBeLessThan(isMobile ? 65 : 100);
  expect(cellHeight).toBeLessThan(isMobile ? 65 : 100);
  expect((await about.boundingBox())!.height).toBeLessThanOrEqual(Math.ceil(cellHeight));
  expect(await slot(about)).toEqual(isMobile ? [2, 2] : [3, 1]);
  const emptySlot = [2, 1];
  const blogSlot = await slot(blog);
  await drag(about, x + cellWidth * 1.5, y + cellHeight / 2);
  await expect.poll(() => slot(about)).toEqual(emptySlot);
  await expect.poll(() => slot(blog)).toEqual(blogSlot);
  const moved = (await about.boundingBox())!;
  expect(moved.x + moved.width / 2).toBeCloseTo(x + cellWidth * 1.5, 0);
  expect(moved.y + moved.height / 2).toBeCloseTo(y + cellHeight / 2, 0);
  const blogRect = (await blog.boundingBox())!;
  await drag(about, blogRect.x + blogRect.width / 2, blogRect.y + blogRect.height / 2);
  await expect.poll(() => slot(about)).toEqual(blogSlot);
  await expect.poll(() => slot(blog)).toEqual(emptySlot);
  await expect(shell).toBeHidden();
  await expect(page).toHaveURL('/?motion=on');
  await page.reload();
  await expect.poll(() => slot(about)).toEqual(blogSlot);
  await expect.poll(() => slot(blog)).toEqual(emptySlot);
  if (isMobile) return;
  await about.press('Shift+ArrowLeft');
  await expect(about).toBeFocused();
  await expect.poll(() => slot(about)).toEqual([blogSlot[0] - 1, blogSlot[1]]);
});

test('windows animate to and from their task button without a stale hide', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Desktop motion is checked with explicit timing');
  await page.addInitScript(() => localStorage.setItem('modernpunk-desktop-effects', 'system'));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const shell = page.locator('[data-window="about"]');
  const minimize = shell.getByRole('button', { name: 'Minimize About Me' });
  const shortcut = page.getByRole('link', { name: 'Open About Me' });
  const task = page
    .getByRole('group', { name: 'Open windows' })
    .getByRole('button', { name: 'About Me' });
  await shortcut.click();
  await shell.evaluate(async (window) => {
    await Promise.allSettled(window.getAnimations().map((animation) => animation.finished));
  });
  const during = await minimize.evaluate((button) => {
    (button as HTMLButtonElement).click();
    const window = button.closest<HTMLElement>('[data-window]')!;
    return { hidden: window.hidden, animations: window.getAnimations().length };
  });
  expect(during).toEqual({ hidden: false, animations: 1 });
  await task.press('Enter');
  await expect(shell).toHaveAttribute('data-window-state', 'open');
  await shell.evaluate(async (window) => {
    await Promise.allSettled(window.getAnimations().map((animation) => animation.finished));
  });
  await expect(shell).toBeVisible();
  const close = shell.getByRole('button', { name: 'Close About Me' });
  expect(
    await close.evaluate((button) => {
      (button as HTMLButtonElement).click();
      return button.closest('[data-window]')!.getAnimations().length;
    }),
  ).toBe(1);
  await expect(shell).toBeHidden();
  expect(
    await shortcut.evaluate((link) => {
      (link as HTMLAnchorElement).click();
      return document.querySelector('[data-window="about"]')!.getAnimations().length;
    }),
  ).toBe(1);
  await shell.evaluate(async (window) => {
    await Promise.allSettled(window.getAnimations().map((animation) => animation.finished));
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await minimize.press('Enter');
  await expect(shell).toBeHidden();
  expect(await shell.evaluate((window) => window.getAnimations().length)).toBe(0);
});

test('dragging the desktop title bar moves the window', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The mobile layout keeps windows in a vertical stack');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  await page.getByRole('link', { name: 'Open About Me', exact: true }).click();
  const window = page.locator('[data-window]').filter({ has: page.locator('#about') });
  await page.getByRole('link', { name: 'Open Blog Posts', exact: true }).press('Enter');
  await expect(window).not.toHaveAttribute('data-window-active', '');
  const project = window.getByRole('link', { name: /Play DOOM/ });
  expect(
    await project.evaluate((link) => {
      const { x, y, width, height } = link.getBoundingClientRect();
      return link.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    }),
  ).toBe(true);
  const titleBar = window.locator('[data-window-bar]');
  const before = (await titleBar.boundingBox())!;
  const x = before.x + before.width / 3;
  const y = before.y + before.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y + 60, { steps: 5 });
  await page.mouse.up();

  await expect(window).toBeVisible();
  const after = (await titleBar.boundingBox())!;
  expect(after.x).toBeCloseTo(before.x + 80, 0);
  expect(after.y).toBeCloseTo(before.y + 60, 0);
  await expect(window.getByRole('heading', { name: 'ModernPunk', exact: true })).toBeVisible();

  await titleBar.press('ArrowLeft');
  expect((await titleBar.boundingBox())!.x).toBeCloseTo(after.x - 8, 0);

  const taskbar = (await page.locator('.taskbar').boundingBox())!;
  await page.mouse.move(after.x + 30, after.y + 15);
  await page.mouse.down();
  await page.mouse.move(1439, 899, { steps: 5 });
  await page.mouse.up();
  const clamped = (await window.boundingBox())!;
  expect(clamped.x + clamped.width).toBeLessThanOrEqual(1440);
  expect(clamped.y + clamped.height).toBeLessThanOrEqual(taskbar.y);
});

test('desktop shortcuts jump to native folder controls without JavaScript', async ({
  browser,
  baseURL,
  isMobile,
}) => {
  test.skip(isMobile, 'The static folder links are identical on both viewports');
  const noScript = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await noScript.goto('/');
    const shortcuts = noScript.getByRole('navigation', { name: 'Desktop shortcuts' });
    for (const [id, name] of [
      ['about', 'About Me'],
      ['posts', 'Blog Posts'],
    ]) {
      const folder = noScript.locator(`details#${id}`);
      const summary = folder.locator('summary');
      const shortcut = shortcuts.getByRole('link', { name, exact: true });
      await expect(folder).toHaveJSProperty('open', true);
      await shortcut.click();
      await expect(noScript).toHaveURL(`/#${id}`);
      await summary.press('Enter');
      await expect(folder).toHaveJSProperty('open', false);
    }
    await shortcuts.getByRole('link', { name: 'DOOM', exact: true }).click();
    await expect(noScript).toHaveURL('/play/doom/');
  } finally {
    await noScript.close();
  }
});

test('read an article and return home with valid metadata and assets', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const homeCanonical = new URL(
    (await page.locator('link[rel="canonical"]').getAttribute('href'))!,
  );
  expect(homeCanonical.protocol).toBe('https:');
  expect(homeCanonical.pathname).toBe('/');
  const homeImage = new URL(
    (await page.locator('meta[property="og:image"]').getAttribute('content'))!,
  );
  expect(homeImage.origin).toBe(homeCanonical.origin);
  expect(homeImage.pathname).toMatch(/\/cathedral-landscape\.[^/]+\.webp$/);
  expect((await request.get(homeImage.pathname)).status()).toBe(200);
  await page
    .getByRole('region', { name: 'Blog Posts' })
    .getByRole('link', { name: 'Open Blog', exact: true })
    .click();
  await expect(page).toHaveURL('/blog/');
  await expect(page.getByRole('heading', { level: 1, name: 'Blog', exact: true })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    new URL('/blog/', homeCanonical).href,
  );
  await expect(
    page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Blog' }),
  ).toHaveAttribute('aria-current', 'page');
  const articleLink = page.getByRole('main').getByRole('link').first();
  const title = (await articleLink.innerText()).trim();
  const articlePath = (await articleLink.getAttribute('href'))!;
  expect(articlePath).toMatch(/^\/blog\/.+\/$/);
  await articleLink.click();
  await expect(page).toHaveURL(articlePath);
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  const documentTitle = `${title} · ModernPunk`;
  await expect(page).toHaveTitle(documentTitle);

  const canonical = new URL(articlePath, homeCanonical);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical.href);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonical.href);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', documentTitle);
  const description = page.locator('meta[name="description"]');
  await expect(description).toHaveAttribute('content', /\S/);
  const descriptionText = (await description.getAttribute('content'))!;
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    'content',
    descriptionText,
  );

  const dates = page.locator('article > header').first().locator('time');
  await expect(dates.first()).toBeVisible();
  const published = await dates.first().getAttribute('datetime');
  expect(published).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
  const graph = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent())!,
  );
  expect(graph['@context']).toBe('https://schema.org');
  const schema = graph['@graph'].find(
    (node: { '@type': string }) => node['@type'] === 'BlogPosting',
  );
  const author = page.locator('article [rel="author"]');
  await expect(author).toHaveText('ModernPunk');
  expect(schema).toMatchObject({
    url: canonical.href,
    mainEntityOfPage: { '@id': canonical.href },
    articleSection: 'Blog',
    author: { '@id': new URL((await author.getAttribute('href'))!, canonical).href },
    headline: title,
    description: descriptionText,
    datePublished: published,
  });
  await expect(page.locator('meta[property="article:published_time"]')).toHaveAttribute(
    'content',
    published!,
  );
  if (await dates.nth(1).count()) {
    expect(schema.dateModified).toBe(await dates.nth(1).getAttribute('datetime'));
  }

  await expect(page.locator('link[rel="stylesheet"]').first()).toBeAttached();
  await expect(page.locator('link[rel="preload"][as="font"]').first()).toBeAttached();
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(new URL(image!).origin).toBe(canonical.origin);
  expect(schema.image).toMatchObject({ url: image, width: 1200, height: 630 });
  const assets = await page.evaluate(() => [
    ...Array.from(
      document.querySelectorAll<HTMLLinkElement>(
        'link[rel="stylesheet"], link[rel="preload"][as="font"]',
      ),
      (link) => link.href,
    ),
    ...Array.from(document.images, (image) => image.currentSrc || image.src),
    document.querySelector<HTMLMetaElement>('meta[property="og:image"]')!.content,
  ]);
  for (const asset of new Set(assets)) {
    const url = new URL(asset);
    if (url.origin === canonical.origin || url.origin === new URL(page.url()).origin) {
      expect((await request.get(url.pathname + url.search)).status(), asset).toBe(200);
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.getByRole('banner').getByRole('link', { name: 'Blog', exact: true }).click();
  await expect(page).toHaveURL('/blog/');
  await page.getByRole('banner').getByRole('link', { name: 'modernpunk', exact: true }).click();
  await expect(page).toHaveURL('/?motion=on');
  await expect(
    page
      .getByRole('region', { name: 'Blog Posts' })
      .getByRole('link')
      .filter({ has: page.getByText(title, { exact: true }) }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('frontmatter dates reject rollover and missing values', ({ isMobile }) => {
  test.skip(isMobile, 'Date validation is identical on both viewports');
  for (const date of ['2026-02-30', new Date('2026-03-02'), null]) {
    expect(articleDate.safeParse(date).success).toBe(false);
  }
  expect(articleDate.parse('2024-02-29').toISOString()).toBe('2024-02-29T00:00:00.000Z');
});

test('the homepage and recipe expose crawlable links, an answer, and matching metadata without JavaScript', async ({
  browser,
  baseURL,
  request,
  isMobile,
}) => {
  test.skip(isMobile, 'Crawlers receive the same static HTML');
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.goto('/');
    const home = (await page.locator('link[rel="canonical"]').getAttribute('href'))!;
    const recipeIndex = page.getByRole('link', { name: 'frontend code recipes', exact: true });
    await expect(recipeIndex).toHaveAttribute('href', '/recipes/');
    await recipeIndex.click();
    await page.getByRole('link', { name: 'The Genie Effect', exact: true }).click();
    await page.goto('/recipes/the-genie-effect/?utm_source=share');

    const canonical = new URL('/recipes/the-genie-effect/', home).href;
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'max-image-preview:large',
    );
    await expect(page.getByRole('heading', { name: 'How the Genie Effect works' })).toBeVisible();
    await expect(
      page.getByText('The Genie Effect turns a rectangular window', { exact: false }),
    ).toBeVisible();
    await expect(page.locator('article pre').first()).toBeVisible();
    const image = new URL(
      (await page.locator('meta[property="og:image"]').getAttribute('content'))!,
    );
    expect(image.pathname).toMatch(/genie-effect-social\.[^/]+\.jpg$/);
    expect((await request.get(image.pathname)).status()).toBe(200);
    const graph = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent())!,
    )['@graph'];
    const date = await page.locator('article header time').last().getAttribute('datetime');
    expect(graph).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ '@type': 'WebSite', url: home, name: 'ModernPunk' }),
        expect.objectContaining({
          '@type': 'BlogPosting',
          url: canonical,
          articleSection: 'Recipes',
          dateModified: date,
        }),
        expect.objectContaining({
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'ModernPunk', item: home },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Recipes',
              item: new URL('/recipes/', home).href,
            },
            { '@type': 'ListItem', position: 3, name: 'The Genie Effect', item: canonical },
          ],
        }),
      ]),
    );
  } finally {
    await page.close();
  }
});

test('robots, RSS, and sitemap agree on the published URLs', async ({
  page,
  request,
  isMobile,
}) => {
  test.skip(isMobile, 'Discovery files are identical on both viewports');
  await page.goto('/blog/');
  const canonical = new URL((await page.locator('link[rel="canonical"]').getAttribute('href'))!);
  const articles = [];
  for (const archive of ['/blog/', '/recipes/']) {
    await page.goto(archive);
    articles.push(
      ...(await page.locator('main li').evaluateAll((items) =>
        items.map((item) => ({
          path: new URL(item.querySelector('a')!.href).pathname,
          date: item.querySelector('time')!.dateTime,
        })),
      )),
    );
  }
  expect(articles.length).toBeGreaterThan(0);
  const articleURLs = articles
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(({ path }) => new URL(path, canonical).href);

  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain('User-agent: *\nAllow: /');
  expect(await robots.text()).toContain('Disallow: /api/');
  const sitemap = new URL(
    (await page.locator('link[rel="sitemap"]').getAttribute('href'))!,
    canonical,
  );
  expect(await robots.text()).toContain(`Sitemap: ${sitemap.href}`);

  const feed = new URL(
    (await page.locator('link[type="application/rss+xml"]').getAttribute('href'))!,
  );
  expect(feed.origin).toBe(canonical.origin);
  const feedLinks = await xmlLinks(page, request, feed.pathname, 'rss > channel > item > link');
  expect(feedLinks).toEqual(articleURLs);

  const sitemapFiles = await xmlLinks(
    page,
    request,
    sitemap.pathname,
    'sitemapindex > sitemap > loc',
  );
  expect(sitemapFiles.length).toBeGreaterThan(0);
  const routes: string[] = [];
  for (const file of sitemapFiles) {
    const url = new URL(file);
    expect(url.origin).toBe(canonical.origin);
    routes.push(...(await xmlLinks(page, request, url.pathname, 'urlset > url > loc')));
  }
  expect(routes.sort()).toEqual(
    [
      new URL('/', canonical).href,
      canonical.href,
      new URL('/recipes/', canonical).href,
      new URL('/play/doom/', canonical).href,
      ...articleURLs,
    ].sort(),
  );
  for (const url of routes) {
    expect((await request.get(new URL(url).pathname)).status(), url).toBe(200);
  }
});

test('missing routes return 404', async ({ request, isMobile }) => {
  test.skip(isMobile, 'Routing is identical on both viewports');
  expect((await request.get('/this-route-does-not-exist/')).status()).toBe(404);
});

test('desktop windows stack by activation order, including interaction inside DOOM', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Only the desktop layout overlaps windows');
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  const launch = async (name: string) => {
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Launch a window' })
      .getByRole('link', { name, exact: true })
      .click();
  };
  const task = (name: string) =>
    page.getByRole('group', { name: 'Open windows' }).getByRole('button', { name, exact: true });
  const doom = page.locator('[data-window="doom"]');
  const stack = () =>
    page
      .locator('[data-window-state="open"]')
      .evaluateAll((windows) =>
        windows
          .sort((a, b) => Number(getComputedStyle(a).zIndex) - Number(getComputedStyle(b).zIndex))
          .map((window) => window.getAttribute('data-window')),
      );

  await launch('About Me');
  await page.getByRole('link', { name: /^Play DOOM/ }).click();
  await launch('Blog Posts');
  await task('DOOM').click();
  expect(await stack()).toEqual(['about', 'posts', 'doom']);
  await doom.getByRole('button', { name: 'Close DOOM' }).click();
  await expect(task('Blog Posts')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Close Blog Posts' }).click();

  await launch('DOOM');
  const iframe = doom.locator('iframe');
  await expect(iframe.contentFrame().getByRole('button', { name: 'Start mission' })).toBeVisible();
  await launch('About Me');
  await expect(task('About Me')).toHaveAttribute('aria-pressed', 'true');
  const frameBox = (await iframe.boundingBox())!;
  await iframe.click({ position: { x: frameBox.width - 24, y: 24 } });
  await expect(task('DOOM')).toHaveAttribute('aria-pressed', 'true');
});

test('folder fragments open the matching window in a new tab', async ({ page, isMobile }) => {
  await page.goto('/');
  const postsLink = page.getByRole('link', { name: 'Open Blog Posts' });
  await expect(postsLink).toHaveAttribute('href', '#posts');
  const tab = isMobile
    ? await page.context().newPage()
    : await Promise.all([
        page.context().waitForEvent('page'),
        postsLink.click({ button: 'middle' }),
      ]).then(([opened]) => opened);
  if (isMobile) await tab.goto('/#posts');

  await expect(tab).toHaveURL('/?motion=on#posts');
  const tasks = tab.getByRole('group', { name: 'Open windows' });
  await expect(tasks.getByRole('button', { name: 'Blog Posts', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await tab.evaluate(() => {
    location.hash = '#about';
  });
  await expect(tasks.getByRole('button', { name: 'About Me', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('Recipes opens as a desktop folder and its Genie study can be scrubbed and reversed', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const folder = page.getByRole('region', { name: 'Recipes', exact: true });
  await page.getByRole('link', { name: 'Open Recipes', exact: true }).click();
  await expect(folder).toBeVisible();
  await folder.getByRole('button', { name: 'Minimize Recipes' }).click();
  await expect(folder).toBeHidden();
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await folder.getByRole('link', { name: /The Genie Effect/ }).click();
  await expect(page).toHaveURL('/recipes/the-genie-effect/');
  await expect(page.getByRole('heading', { name: 'The Genie Effect', exact: true })).toBeVisible();
  const slider = page.getByRole('slider', { name: 'Progress' });
  const mesh = page.locator('[data-part="surface"]');
  const initial = await mesh.getAttribute('d');
  await slider.focus();
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('45');
  await expect(mesh).not.toHaveAttribute('d', initial!);
  const beforeFirstFrame = await page
    .getByRole('button', { name: 'Minimize', exact: true })
    .evaluate((button) => {
      (button as HTMLButtonElement).click();
      return document.querySelector<HTMLInputElement>('[data-genie-study] input')!.valueAsNumber;
    });
  expect(beforeFirstFrame).toBe(45);
  await expect(slider).toHaveValue('100');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect.poll(() => slider.inputValue()).toBe('0');
  await expect(page.getByRole('main').getByText('96 bands', { exact: true })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Recipes' }).click();
  await expect(
    page.getByRole('main').getByRole('link', { name: 'The Genie Effect' }),
  ).toHaveAttribute('href', '/recipes/the-genie-effect/');
});
