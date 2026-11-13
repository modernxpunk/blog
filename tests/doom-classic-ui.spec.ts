import { expect, test } from '@playwright/test';
import { Simulation } from '../src/doom/simulation';

test('classic HUD, walking weapon, automap, and save slot use live game state', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Keyboard bindings are exercised on desktop');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/blog/the-math-behind-doom/#play');
  const game = page.locator('[data-doom-game]');
  const field = (name: string) => game.locator(`[data-game-${name}]`);
  await field('start').click();
  await expect(field('ammo')).toHaveText('50');
  await expect(field('armor')).toHaveText('0');
  await expect(game.locator('[data-game-arm="pistol"]')).toHaveAttribute('data-owned', '');
  const weapon = field('weapon');
  await expect(weapon).toHaveCSS('--weapon-drop', '0%');
  const idle = await weapon.evaluate((el) => getComputedStyle(el).transform);

  await page.keyboard.down('w');
  try {
    await expect(game).toHaveAttribute('data-moving', '');
    await expect.poll(() => weapon.evaluate((el) => getComputedStyle(el).transform)).not.toBe(idle);
  } finally {
    await page.keyboard.up('w');
  }

  await page.keyboard.press('Space');
  await expect(field('ammo')).toHaveText('49');
  await expect(game.locator('[data-game-reserve="bullets"] [data-current]')).toHaveText('49');
  await page.keyboard.press('1');
  await expect(game).toHaveAttribute('data-weapon', 'fist');
  await expect(field('ammo')).toHaveText('—');
  await expect(game.locator('[data-weapon-art="fist"]')).toBeVisible();

  await page.keyboard.press('m');
  await expect(field('automap')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(field('map-out')).toBeFocused();
  const mapFrame = () =>
    field('automap-view').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const original = await mapFrame();
  await field('map-in').click();
  expect(await mapFrame()).not.toBe(original);
  await field('view').focus();
  const zoomed = await mapFrame();
  await page.keyboard.press('ArrowRight');
  expect(await mapFrame()).not.toBe(zoomed);
  await page.keyboard.press('Escape');
  await expect(field('automap')).toBeHidden();
  await expect(game).toHaveAttribute('data-game-state', 'playing');
  await page.keyboard.press('Tab');
  await expect(field('pause')).toBeFocused();

  await page.keyboard.press('Escape');
  await field('save').click();
  await expect(field('message')).toHaveText('Game saved in this browser.');
  await field('end').click();
  await expect(game).toHaveAttribute('data-game-state', 'ready');
  await expect(field('ammo')).toHaveText('50');
  await field('load').click();
  await expect(game).toHaveAttribute('data-game-state', 'playing');
  await expect(game).toHaveAttribute('data-weapon', 'fist');
  await expect(field('shots')).toHaveText('1');
  await expect(game.locator('[data-game-reserve="bullets"] [data-current]')).toHaveText('49');

  await page.keyboard.press('Escape');
  await field('new-game').click();
  await expect(field('difficulty').locator('option')).toHaveCount(5);
  await field('episode').selectOption('4');
  await field('difficulty').selectOption('5');
  await field('launch').click();
  await expect(game).toHaveAttribute('data-game-state', 'playing');
  await page.keyboard.press('Escape');
  await expect(field('message')).toContainText('E4M1');
});

test('the whole status bar fits during play on a short landscape phone', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The landscape layout requires a coarse pointer');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 740, height: 360 });
  await page.goto('/blog/the-math-behind-doom/#play');
  const game = page.locator('[data-doom-game]');
  await game.getByRole('button', { name: 'Start mission' }).tap();
  await expect(game).toHaveAttribute('data-game-state', 'playing');
  await expect(game.getByRole('group', { name: 'Mission HUD' })).toBeInViewport({ ratio: 1 });
});

test('normal and secret exits show intermission and continue to the right map', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Intermission routing is shared across viewport sizes');
  const game = page.locator('[data-doom-game]');
  const field = (name: string) => game.locator(`[data-game-${name}]`);

  for (const { map, secret, next } of [
    { map: 1, secret: false, next: 2 },
    { map: 3, secret: true, next: 9 },
    { map: 9, secret: false, next: 4 },
  ]) {
    const level = new Simulation({ map });
    for (const enemy of level.drones) enemy.health = 0;
    level.camera.x = secret ? 22.5 : level.world.exit.x + 0.8;
    level.camera.y = secret ? 16.5 : level.world.exit.y;
    for (let tick = 0; tick < 60; tick++) {
      level.tick({ forward: 0, strafe: 0, turn: 0, fire: false });
    }
    level.elapsed = 123;
    const { items, totalItems, secrets, totalSecrets } = level.stats;
    if (secret) expect(secrets).toBe(1);
    await page.goto('/blog/the-math-behind-doom/#play');
    await page.evaluate(
      (saved) => localStorage.setItem('doom-relay-save-v1', saved),
      JSON.stringify({ level: level.snapshot(), walls: [] }),
    );
    await field('load').click();
    await expect(game).toHaveAttribute('data-game-state', 'playing');
    await page.keyboard.press('e');
    await expect(game).toHaveAttribute('data-game-state', 'won');
    await expect(field('menu-title')).toHaveText(`E1M${map} finished`);
    await expect(field('message')).toHaveText(secret ? 'Secret exit found' : 'Level complete');
    await expect(field('kills')).toHaveText(`${level.drones.length} / ${level.drones.length}`);
    await expect(field('items')).toHaveText(`${items} / ${totalItems}`);
    await expect(field('secrets')).toHaveText(`${secrets} / ${totalSecrets}`);
    await expect(field('time')).toHaveText(/^2:\d{2}$/);
    await field('start').click();
    await page.keyboard.press('Escape');
    await expect(field('message')).toContainText(`E1M${next}`);
  }
});
