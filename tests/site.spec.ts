import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(await page.title());
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/);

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

  await page.getByRole('banner').getByRole('link').click();
  await expect(page).toHaveURL('/');
  await expect(
    page.getByRole('main').getByRole('link', { name: title, exact: true }),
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
  await page.goto('/');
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
  expect(routes.sort()).toEqual([canonical.href, ...articleURLs].sort());
  for (const url of routes) {
    expect((await request.get(new URL(url).pathname)).status(), url).toBe(200);
  }
});

test('missing routes return 404', async ({ request, isMobile }) => {
  test.skip(isMobile, 'Routing is identical on both viewports');
  expect((await request.get('/this-route-does-not-exist/')).status()).toBe(404);
});
