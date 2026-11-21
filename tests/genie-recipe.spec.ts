import { expect, test } from '@playwright/test';

const recipe = '/recipes/the-genie-effect/';

test('the presets, timing and destination control the same window mesh', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('modernpunk-desktop-effects', 'off'));
  await page.goto(recipe);
  const study = page.locator('[data-genie-study]');
  const top = study.locator('[data-width=top]');
  const bottom = study.locator('[data-width=bottom]');
  await expect(top).toHaveText('78%');
  await expect(bottom).toHaveText('40%');
  await study.getByRole('button', { name: 'In unison' }).click();
  await expect(top).toHaveText(await bottom.innerText());
  await study.getByRole('button', { name: 'Deep pull' }).click();
  await expect(bottom).toHaveText('13%');
  await expect(study.getByLabel('Duration', { exact: true })).toHaveValue('980');
  await study.getByLabel('Edge lead', { exact: true }).press('ArrowLeft');
  await expect(study.getByRole('button', { name: 'Deep pull' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await study.getByLabel('Dock position', { exact: true }).press('Home');
  await study.getByRole('button', { name: 'Minimize', exact: true }).click();
  const bounds = () =>
    study.locator('[data-part=surface]').evaluate((el) => {
      const { x, y, width, height } = (el as SVGPathElement).getBBox();
      return [x, y, width, height];
    });
  expect(await bounds()).toEqual([39, 228, 40, 34]);
  await study.getByLabel('Dock position', { exact: true }).press('End');
  expect(await bounds()).toEqual([536, 228, 40, 34]);
  await study.getByRole('button', { name: 'Mesh', exact: true }).click();
  await expect(study.locator('[data-part=grid]')).toBeHidden();
  await study.getByRole('button', { name: 'Restore', exact: true }).click();
  expect(await bounds()).toEqual([39, 41, 304, 158]);
});

test('the draft survives a round trip and the photo can reverse during its fold', async ({
  page,
}) => {
  await page.goto(recipe);
  const draft = page.locator('[data-example=draft]');
  const note = draft.getByLabel('Field notes');
  await note.fill('Look up at the rose window.');
  await draft.locator('summary').press('Enter');
  await expect(draft).not.toHaveAttribute('open', '');
  // The serialized textarea is also the text painted onto the animated snapshot.
  await expect(draft.locator('textarea')).toHaveText('Look up at the rose window.');
  await draft.locator('summary').press('Space');
  await expect(draft.locator('[data-sheet]')).not.toHaveAttribute('inert', '');
  await expect(note).toBeEditable();
  await expect(note).toHaveValue('Look up at the rose window.');
  const photo = page.locator('[data-example=photo]');
  const panel = photo.locator('[data-sheet]');
  await photo.locator('summary').scrollIntoViewIfNeeded();
  // Reverse on the first real mesh frame, even on a slow headless compositor.
  await photo.evaluate((el) => {
    const sheet = el.querySelector('[data-sheet]')!;
    const toggle = el.querySelector('summary')!;
    const observer = new MutationObserver(() => {
      if (!sheet.hasAttribute('data-genie')) return;
      observer.disconnect();
      el.setAttribute('data-tested-reversal', '');
      toggle.click();
    });
    observer.observe(sheet, { attributes: true, attributeFilter: ['data-genie'] });
    toggle.click();
  });
  await expect(photo).toHaveAttribute('data-tested-reversal', '');
  await expect(photo.locator('summary')).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).not.toHaveAttribute('inert', '');
  await expect(panel.locator('canvas')).toHaveCount(0);
  await expect(panel.getByRole('img')).toBeVisible();
});

test('the published row function can be copied verbatim', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (s: string) => {
          document.documentElement.dataset.copied = s;
        },
      },
    });
  });
  await page.goto(recipe);
  const snippet = page.locator('[data-snippet]');
  const source = await snippet.locator('code').innerText();
  expect(source).toContain('function rowBounds(from, dock, progress, row)');
  await snippet.getByRole('button', { name: 'Copy code' }).click();
  await expect(snippet.getByRole('status')).toHaveText('Copied to clipboard.');
  expect(await page.locator('html').getAttribute('data-copied')).toBe(source);
});
