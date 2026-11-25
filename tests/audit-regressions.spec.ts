import { expect, test } from '@playwright/test';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { promisify } from 'node:util';

test('a missing cirrus layer leaves the guardian, water and camera active', async ({ page }) => {
  await page.route('**/cirrus.*.webp', (route) => route.abort());
  await page.goto('/');
  const scene = page.locator('[data-parallax]');
  await expect(scene).toHaveAttribute('data-ready', '');
  await expect(scene.locator('[data-depth="cirrus"]')).toBeHidden();
  await expect(scene.locator('[data-guardian]')).toBeVisible();
  await expect(scene.locator('canvas[data-painted]')).toHaveCount(2);
  await page.mouse.move(17, 22);
  await expect
    .poll(() =>
      scene
        .locator('.painting')
        .evaluate((el) => Number((el as HTMLElement).style.getPropertyValue('--pan-x'))),
    )
    .toBeGreaterThan(0.1);
});

test('a cold portrait homepage fetches only its portrait poster', async ({
  browser,
  baseURL,
  isMobile,
}) => {
  test.skip(!isMobile, 'Exercises a portrait phone');
  for (const javaScriptEnabled of [false, true]) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width: 412, height: 839 },
      isMobile: true,
      deviceScaleFactor: 2.625,
      javaScriptEnabled,
    });
    try {
      const posters: string[] = [];
      page.on('request', (req) => {
        const name = /\/cathedral-(landscape(?:-4k)?|portrait|panorama)\./.exec(req.url())?.[1];
        if (name) posters.push(name);
      });
      await page.goto('/');
      await expect.poll(() => posters.slice()).toEqual(['portrait']);
    } finally {
      await page.close();
    }
  }
});

test('the wing study scrubs, compares and plays the registered artwork', async ({ page }) => {
  await page.goto('/recipes/one-painted-wing-32-poses/');
  const study = page.getByRole('region', { name: 'Wing motion study' });
  const scrub = study.getByRole('slider', { name: 'Pose' });
  const output = study.locator('output');
  await scrub.fill('12');
  await expect(output).toHaveText('12 / 32');
  const pin = study.locator('.pin');
  const joint = () => pin.evaluate((el: HTMLElement) => [el.offsetLeft, el.offsetTop]);
  const location = await joint();
  const position = await study
    .locator('.posed')
    .evaluate((el) => getComputedStyle(el).backgroundPosition);
  await study.getByLabel('Hinge only').check();
  await expect(study.locator('.hinged')).toBeVisible();
  expect(await joint()).toEqual(location);
  await study.getByLabel('Flex and follow-through').check();
  await expect(study.locator('.posed')).toHaveCSS('background-position', position);
  await study.getByRole('button', { name: 'Play one beat' }).click();
  await expect(study.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(output).toHaveText('1 / 32');
  await expect(study.getByRole('button', { name: 'Play one beat' })).toBeEnabled();
});

test('the public smoke check rejects a catch-all host and accepts the static build', async ({
  baseURL,
  isMobile,
}) => {
  test.skip(isMobile, 'Checks HTTP responses independently of viewport');
  const run = (url: string) =>
    promisify(execFile)(process.execPath, ['scripts/smoke-public.mjs', url]);
  const result = await run(baseURL!);
  expect(result.stdout).toContain('404 ');
  const server = createServer((_request, response) =>
    response.end('<title>ModernPunk — Personal Desktop</title>'),
  );
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    await expect(run(url)).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringMatching(/unexpected response content/),
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
