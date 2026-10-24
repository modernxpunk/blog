import { expect, test } from '@playwright/test';

test('read an article and return home with valid metadata and assets', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/\S/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/);
  const homeCanonical = new URL(
    (await page.locator('link[rel="canonical"]').getAttribute('href'))!,
  );
  expect(homeCanonical.protocol).toBe('https:');
  expect(homeCanonical.pathname).toBe('/');

  const articleLink = page.getByRole('main').getByRole('link').first();
  const title = (await articleLink.innerText()).trim();
  const articlePath = await articleLink.getAttribute('href');
  expect(articlePath).toMatch(/^\/blog\//);
  await articleLink.click();
  expect(new URL(page.url()).pathname.replace(/\/$/, '')).toBe(articlePath!.replace(/\/$/, ''));
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  await expect(page).toHaveTitle(title);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/);
  const canonical = new URL((await page.locator('link[rel="canonical"]').getAttribute('href'))!);
  expect(canonical.origin).toBe(homeCanonical.origin);
  expect(canonical.pathname.replace(/\/$/, '')).toBe(articlePath!.replace(/\/$/, ''));
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    'content',
    (await page.locator('meta[name="description"]').getAttribute('content'))!,
  );

  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  expect(await page.locator('link[rel="stylesheet"]').count()).toBeGreaterThan(0);
  expect(await page.locator('link[rel="preload"][as="font"]').count()).toBeGreaterThan(0);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\S/);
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
      const response = await request.get(url.pathname + url.search);
      expect(response.status(), asset).toBe(200);
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.getByRole('navigation').getByRole('link').click();
  await expect(page).toHaveURL('/');
  await expect(
    page.getByRole('main').getByRole('link', { name: title, exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('RSS items link to built articles', async ({ page, request }) => {
  await page.goto('/');
  const title = await page.title();
  const description = await page.locator('meta[name="description"]').getAttribute('content');
  const canonical = new URL((await page.locator('link[rel="canonical"]').getAttribute('href'))!);
  const articlePaths = await page
    .getByRole('main')
    .getByRole('link')
    .evaluateAll((links) =>
      links.map((link) => new URL((link as HTMLAnchorElement).href).pathname.replace(/\/$/, '')),
    );
  expect(articlePaths.length).toBeGreaterThan(0);
  const feedURL = new URL(
    (await page.locator('link[type="application/rss+xml"]').getAttribute('href'))!,
  );
  const response = await request.get(feedURL.pathname);
  expect(response.status()).toBe(200);
  const feed = await page.evaluate(
    (xml) => {
      const document = new DOMParser().parseFromString(xml, 'application/xml');
      return {
        root: document.documentElement.localName,
        version: document.documentElement.getAttribute('version'),
        errors: document.querySelectorAll('parsererror').length,
        title: document.querySelector('channel > title')?.textContent,
        description: document.querySelector('channel > description')?.textContent,
        link: document.querySelector('channel > link')?.textContent,
        items: Array.from(document.querySelectorAll('channel > item'), (item) => ({
          title: item.querySelector('title')?.textContent?.trim(),
          link: item.querySelector('link')?.textContent?.trim(),
          description: item.querySelector('description')?.textContent?.trim(),
        })),
      };
    },
    await response.text(),
  );
  expect(feed.errors).toBe(0);
  expect(feed.root).toBe('rss');
  expect(feed.version).toBe('2.0');
  expect(feed.title).toBe(title);
  expect(feed.description).toBe(description);
  expect(new URL(feed.link!).href).toBe(canonical.href);
  expect(feed.items).toHaveLength(articlePaths.length);
  for (const item of feed.items) {
    expect(item.title).toBeTruthy();
    expect(item.description).toBeTruthy();
    const url = new URL(item.link!);
    expect(url.origin).toBe(feedURL.origin);
    expect(articlePaths).toContain(url.pathname.replace(/\/$/, ''));
    expect((await request.get(url.pathname)).status(), item.link).toBe(200);
  }
});

test('sitemap XML lists reachable local routes', async ({ page, request }) => {
  await page.goto('/');
  const sitemapPath = await page.locator('link[rel="sitemap"]').getAttribute('href');
  const canonical = new URL((await page.locator('link[rel="canonical"]').getAttribute('href'))!);
  const indexResponse = await request.get(sitemapPath!);
  expect(indexResponse.status()).toBe(200);
  const index = await page.evaluate(
    (xml) => {
      const document = new DOMParser().parseFromString(xml, 'application/xml');
      return {
        root: document.documentElement.localName,
        namespace: document.documentElement.namespaceURI,
        errors: document.querySelectorAll('parsererror').length,
        locations: Array.from(document.querySelectorAll('sitemap > loc'), (loc) =>
          loc.textContent!.trim(),
        ),
      };
    },
    await indexResponse.text(),
  );
  expect(index.errors).toBe(0);
  expect(index.root).toBe('sitemapindex');
  expect(index.namespace).toBe('http://www.sitemaps.org/schemas/sitemap/0.9');
  expect(index.locations.length).toBeGreaterThan(0);
  const routes: string[] = [];
  for (const location of index.locations) {
    const url = new URL(location);
    expect(url.origin).toBe(canonical.origin);
    const response = await request.get(url.pathname);
    expect(response.status(), location).toBe(200);
    const sitemap = await page.evaluate(
      (xml) => {
        const document = new DOMParser().parseFromString(xml, 'application/xml');
        return {
          root: document.documentElement.localName,
          namespace: document.documentElement.namespaceURI,
          errors: document.querySelectorAll('parsererror').length,
          locations: Array.from(document.querySelectorAll('url > loc'), (loc) =>
            loc.textContent!.trim(),
          ),
        };
      },
      await response.text(),
    );
    expect(sitemap.errors).toBe(0);
    expect(sitemap.root).toBe('urlset');
    expect(sitemap.namespace).toBe(index.namespace);
    expect(sitemap.locations.length).toBeGreaterThan(0);
    for (const location of sitemap.locations) {
      const url = new URL(location);
      expect(url.origin).toBe(canonical.origin);
      routes.push(url.pathname.replace(/\/$/, '') || '/');
      expect((await request.get(url.pathname)).status(), location).toBe(200);
    }
  }
  expect(routes).toContain('/');
  for (const href of await page
    .getByRole('main')
    .getByRole('link')
    .evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href))) {
    expect(routes).toContain(new URL(href).pathname.replace(/\/$/, ''));
  }
});

test('missing routes return 404', async ({ request }) => {
  expect((await request.get('/this-route-does-not-exist/')).status()).toBe(404);
});
