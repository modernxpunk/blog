import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const article = '/recipes/the-genie-effect/';
const wing = '/recipes/one-painted-wing-32-poses/';
const endpoint = '/api/feedback/recipes/the-genie-effect';

test('a bookmark follows the reader between the recipe and a saved-only archive', async ({
  page,
  context,
}) => {
  await page.goto('/recipes/');
  const filtered = page.getByRole('button', { name: 'Saved only' });
  await filtered.click();
  await expect(page.getByText(/No saved recipes on this device/)).toBeVisible();
  const other = await context.newPage();
  await other.goto(article);
  await other.getByRole('button', { name: 'Save The Genie Effect', exact: true }).click();
  await expect(page.getByRole('link', { name: 'The Genie Effect', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /One painted wing/ })).toBeHidden();
  await other.reload();
  await expect(
    other.getByRole('button', { name: 'Remove bookmark for The Genie Effect' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Remove bookmark for The Genie Effect' }).click();
  await expect(filtered).toBeFocused();
  await expect(
    other.getByRole('button', { name: 'Save The Genie Effect', exact: true }),
  ).toBeVisible();
});

test('counts are shared, switchable, retractable and isolated per article', async ({
  page,
  playwright,
  baseURL,
}) => {
  const observer = await playwright.request.newContext({ baseURL });
  try {
    const before = await (await observer.get(endpoint)).json();
    const otherArticle = '/api/feedback/recipes/one-painted-wing-32-poses';
    const independent = await (await observer.get(otherArticle)).json();
    await page.goto(article);
    const box = page.getByRole('region', { name: 'Reader feedback' });
    await box.scrollIntoViewIfNeeded();
    const helpful = box.getByRole('button', { name: /Helpful/ });
    const tried = box.getByRole('button', { name: /Tried it/ });
    await helpful.click();
    await expect(helpful).toHaveAttribute('aria-pressed', 'true');
    expect(await (await observer.get(endpoint)).json()).toEqual({
      counts: { ...before.counts, useful: before.counts.useful + 1 },
      mine: null,
    });
    await page.reload();
    await box.scrollIntoViewIfNeeded();
    await expect(helpful).toHaveAttribute('aria-pressed', 'true');
    await tried.click();
    await expect(tried).toHaveAttribute('aria-pressed', 'true');
    await expect(helpful).toHaveAttribute('aria-pressed', 'false');
    expect((await (await observer.get(endpoint)).json()).counts).toEqual({
      ...before.counts,
      tried: before.counts.tried + 1,
    });
    expect(await (await observer.get(otherArticle)).json()).toEqual(independent);
    const denied = await observer.put(endpoint + '?vote=useful', {
      headers: { Origin: 'https://example.org' },
    });
    expect(denied.status()).toBe(403);
    await tried.click();
    await expect(box.getByRole('status')).toHaveText('Reaction removed.');
    expect(await (await observer.get(endpoint)).json()).toEqual(before);
  } finally {
    await observer.dispose();
  }
});

test('share and copy use the canonical address, and downloads match the published code', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          document.body.dataset.copied = value;
        },
      },
    });
    Object.defineProperty(navigator, 'share', {
      value: async (data: ShareData) => {
        document.body.dataset.shared = data.url;
      },
    });
  });
  await page.goto(wing + '?from=archive#wing-study');
  const canonical = await page.locator('link[rel=canonical]').getAttribute('href');
  await page.getByRole('button', { name: 'Copy link', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', canonical!);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-shared', canonical!);
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await file;
  expect(download.suggestedFilename()).toBe('wing-timing.js');
  expect(await readFile((await download.path())!, 'utf8')).toBe(
    await page.locator('[data-snippet] pre code').textContent(),
  );
  await page.getByRole('button', { name: 'Copy feed URL' }).click();
  await expect(page.locator('body')).toHaveAttribute(
    'data-copied',
    new URL('/rss.xml', canonical!).href,
  );
});

test('contents, reading position and clipboard fallback work on both layouts', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined }),
  );
  await page.goto(article);
  const nav = page.getByRole('navigation', { name: 'In this recipe' });
  if (isMobile) await nav.locator('summary').click();
  const code = nav.getByRole('link', { name: 'Bend one row' });
  await code.click();
  await expect(page).toHaveURL(/#bend-one-row$/);
  await expect(nav.locator('[href="#bend-one-row"]')).toHaveAttribute('aria-current', 'location');
  const progress = nav.getByRole('progressbar');
  expect(Number(await progress.getAttribute('aria-valuenow'))).toBeGreaterThan(35);
  if (isMobile) await expect(nav.locator('details')).not.toHaveAttribute('open', '');
  await page.getByRole('button', { name: 'Copy link', exact: true }).click();
  const fallback = page.getByRole('textbox', { name: 'Link to copy' });
  await expect(fallback).toBeFocused();
  await expect(fallback).toHaveValue('https://modernpunk.dev' + article);
});

test('service interruption leaves counts unknown and permits retry', async ({ page }) => {
  await page.route('**' + endpoint, (r) => r.fulfill({ status: 503, body: '{}' }));
  await page.goto(article);
  const box = page.getByRole('region', { name: 'Reader feedback' });
  await box.scrollIntoViewIfNeeded();
  await expect(box.getByRole('status')).toContainText('temporarily unavailable');
  await expect(box.getByRole('button', { name: 'Helpful', exact: true })).toBeDisabled();
  await page.unroute('**' + endpoint);
  await box.getByRole('button', { name: 'Retry' }).click();
  await expect(box.getByRole('button', { name: /Helpful \d+/ })).toBeEnabled();
});

test('the archive renders a posed preview and respects reduced motion', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/recipes/');
  const wingLink = page.getByRole('link', { name: 'One painted wing, 32 poses' });
  await wingLink.focus();
  const sheet = page.locator('.wing-sheet');
  await expect(sheet).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  if (!isMobile) await wingLink.focus();
  await expect(sheet).not.toHaveCSS('animation-name', 'none');
  const preview = page.locator('.plate.genie .mesh');
  if (!isMobile) await page.getByRole('link', { name: 'The Genie Effect', exact: true }).focus();
  else await preview.scrollIntoViewIfNeeded();
  await expect(preview).not.toHaveCSS('animation-name', 'none');
});
