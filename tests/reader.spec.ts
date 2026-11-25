import { expect, test } from '@playwright/test';

const article = '/recipes/the-genie-effect/';
const endpoint = '/api/feedback/recipes/the-genie-effect';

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
