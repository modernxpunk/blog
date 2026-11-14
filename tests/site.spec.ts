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

test('the wallpaper displays separate sprites and pans by depth', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Parallax', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const wallpaper = page.locator('[data-parallax]');
  await expect(wallpaper).toBeVisible();
  await expect(wallpaper).toHaveCSS('opacity', '1');
  const layers = wallpaper.locator('img[data-depth]');
  await expect(layers).toHaveCount(3);
  await expect
    .poll(() =>
      layers.evaluateAll((elements) =>
        elements.map((element) => {
          const image = element as HTMLImageElement;
          return image.complete && image.naturalWidth > 0 ? image.dataset.depth : '';
        }),
      ),
    )
    .toEqual(['sky', 'ruins', 'foreground']);
  expect(
    await layers.evaluateAll(
      (elements) =>
        new Set(elements.map((element) => (element as HTMLImageElement).currentSrc)).size,
    ),
  ).toBe(3);
  const offsets = () =>
    layers.evaluateAll((elements) =>
      elements.map((layer) => Number.parseFloat(getComputedStyle(layer).translate) || 0),
    );
  await expect.poll(offsets).toEqual([0, 0, 0]);

  const workspace = (await page.locator('.workspace').boundingBox())!;
  const expectDepth = async (direction: 1 | -1) => {
    await expect
      .poll(async () => {
        const [sky, ruins, foreground] = (await offsets()).map((offset) => offset * direction);
        return sky > 0 && ruins > sky && foreground > ruins;
      })
      .toBe(true);
  };

  if (isMobile) {
    const touch = await page.context().newCDPSession(page);
    const x = workspace.x + 16;
    const y = workspace.y + workspace.height * 0.4;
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
    await expect.poll(offsets).toEqual([0, 0, 0]);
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
  await page.mouse.move(1, 1);
  await expect.poll(offsets).toEqual([0, 0, 0]);
});

test('parallax starts enabled and remembers being turned off', async ({ page, isMobile }) => {
  test.skip(isMobile, 'This checks the mouse response along with the motion control.');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  const toggle = page.getByRole('button', { name: 'Parallax', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-parallax]')).toHaveCSS('opacity', '1');

  const workspace = (await page.locator('.workspace').boundingBox())!;
  const pointerX = workspace.x + workspace.width * 0.85;
  const pointerY = workspace.y + workspace.height * 0.5;
  const foreground = page.locator('[data-depth="foreground"]');
  const foregroundX = () => foreground.evaluate((layer) => layer.getBoundingClientRect().left);
  const atRest = await foregroundX();

  await page.mouse.move(pointerX, pointerY);
  await expect.poll(foregroundX).toBeLessThan(atRest - 12);

  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await foregroundX()).toBe(atRest);
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.move(pointerX, pointerY);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  expect(await foregroundX()).toBe(atRest);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(pointerX, pointerY);
  await expect.poll(foregroundX).toBeLessThan(atRest - 12);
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
    .toEqual([true, true, true]);
  await expect(page.locator('[data-black-hole]')).toHaveCount(0);
});

test('desktop windows minimize, restore, close, and reopen', async ({ page, isMobile }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: 'ModernPunk', exact: true }),
  ).toBeVisible();
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/);
  const navigation = page.getByRole('navigation', { name: 'Desktop navigation' });
  await expect(navigation.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute(
    'href',
    '/',
  );
  await expect(navigation.getByRole('link', { name: 'Blog', exact: true })).toHaveAttribute(
    'href',
    '/blog/',
  );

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
    await expect(window).toBeHidden();
    await expect(task).toBeHidden();
    await activate(shortcut);
    await expect(window).toBeVisible();
    await expect(task).toBeVisible();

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

test('DOOM opens in a desktop window and pauses when minimized', async ({ page }) => {
  await page.goto('/');
  const shell = page.locator('[data-window="doom"]');
  const shortcut = page.getByRole('link', { name: 'DOOM', exact: true });
  const iframe = shell.locator('iframe');
  await expect(shell).toBeHidden();
  await expect(iframe).not.toHaveAttribute('src');
  await shortcut.click();
  await expect(page).toHaveURL('/');
  await expect(shell).toBeVisible();
  const frame = iframe.contentFrame();
  const game = frame.locator('[data-doom-game]');
  await expect(frame.getByRole('button', { name: 'Fullscreen', exact: true })).toBeHidden();
  await frame.getByRole('button', { name: 'Start mission' }).click();
  await expect(game).toHaveAttribute('data-game-state', 'playing');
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
  await page.getByRole('link', { name: 'Open About Me', exact: true }).click();
  await page.getByRole('link', { name: /^Play DOOM/ }).click();
  await expect(shell).toBeVisible();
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

  await expect(shell).toBeHidden();
  const { x, y, cellWidth, cellHeight } = await grid();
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
  await expect(page).toHaveURL('/');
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
  await expect(
    page.getByRole('heading', { level: 1, name: 'ModernPunk', exact: true }),
  ).toBeVisible();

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
      await shortcut.click();
      await expect(noScript).toHaveURL(`/#${id}`);
      const wasOpen = await folder.evaluate((element) => (element as HTMLDetailsElement).open);
      await summary.press('Enter');
      await expect(folder).toHaveJSProperty('open', !wasOpen);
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
  expect(homeImage.pathname).toMatch(/\/gothic-arch\.[^/]+\.webp$/);
  expect((await request.get(homeImage.pathname)).status()).toBe(200);
  await page
    .getByRole('navigation', { name: 'Desktop navigation' })
    .getByRole('link', {
      name: 'Blog',
      exact: true,
    })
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
  await expect(page).toHaveTitle(title);

  const canonical = new URL(articlePath, homeCanonical);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical.href);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonical.href);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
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
  const schema = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent())!,
  );
  expect(schema).toMatchObject({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    url: canonical.href,
    headline: title,
    description: descriptionText,
    datePublished: published,
  });
  if (await dates.nth(1).count()) {
    expect(schema.dateModified).toBe(await dates.nth(1).getAttribute('datetime'));
  }

  await expect(page.locator('link[rel="stylesheet"]').first()).toBeAttached();
  await expect(page.locator('link[rel="preload"][as="font"]').first()).toBeAttached();
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(new URL(image!).origin).toBe(canonical.origin);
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
  await expect(page).toHaveURL('/');
  await page.getByRole('link', { name: 'Open Blog Posts', exact: true }).click();
  await expect(
    page
      .getByRole('main')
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

test('robots, RSS, and sitemap agree on the published URLs', async ({
  page,
  request,
  isMobile,
}) => {
  test.skip(isMobile, 'Discovery files are identical on both viewports');
  await page.goto('/blog/');
  const canonical = new URL((await page.locator('link[rel="canonical"]').getAttribute('href'))!);
  const articlePaths = await page
    .getByRole('main')
    .getByRole('link')
    .evaluateAll((links) =>
      links.map((link) => new URL((link as HTMLAnchorElement).href).pathname),
    );
  expect(articlePaths.length).toBeGreaterThan(0);
  const articleURLs = articlePaths.map((path) => new URL(path, canonical).href);

  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain('User-agent: *\nAllow: /');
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
