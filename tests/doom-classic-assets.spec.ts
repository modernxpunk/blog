import { expect, test } from '@playwright/test';
import { monsterArt, objectArt, type MonsterKind } from '../src/doom/classic-art';

const roster: MonsterKind[] = [
  'zombieman',
  'shotgun-guy',
  'imp',
  'pinky',
  'spectre',
  'lost-soul',
  'cacodemon',
  'baron',
  'cyberdemon',
  'spider-mastermind',
];

test('classic monster poses animate and are cached for all eight directions', ({ isMobile }) => {
  test.skip(isMobile, 'The same pixel assets are used on every viewport');
  for (const kind of roster) {
    const idle = monsterArt(kind, 'idle', 0, 0);
    const poses = new Set<string>();
    for (let phase = 0; phase < 4; phase++) {
      const walk = monsterArt(kind, 'chase', phase, 0);
      expect(walk.pixels.some((pixel) => pixel)).toBe(true);
      poses.add(walk.pixels.join());
    }
    expect(poses.size, kind).toBe(4);

    for (const state of ['melee', 'ranged', 'pain', 'death', 'corpse'] as const) {
      const pose = monsterArt(kind, state, state === 'death' ? 2 : 1, 0);
      expect(
        pose.pixels.some((pixel, index) => pixel !== idle.pixels[index]),
        kind,
      ).toBe(true);
    }

    const directions = new Set<string>();
    for (let direction = 0; direction < 8; direction++) {
      const pose = monsterArt(kind, 'idle', 0, direction);
      directions.add(pose.pixels.join());
      expect(monsterArt(kind, 'idle', 0, direction + 8)).toBe(pose);
    }
    expect(directions.size, kind).toBeGreaterThanOrEqual(5);
  }
});

test('combat and pickup sprites have visible pixels and reuse their cached textures', ({
  isMobile,
}) => {
  test.skip(isMobile, 'The same pixel assets are used on every viewport');
  const items = [
    'key-blue',
    'key-yellow',
    'key-red',
    'skull-blue',
    'skull-yellow',
    'skull-red',
    'health-bonus',
    'stimpack',
    'medikit',
    'armor',
    'armor-bonus',
    'backpack',
    'berserk',
    'suit',
    'invulnerability',
    'invisibility',
    'bullets',
    'shells',
    'rockets',
    'cells',
    'fist',
    'chainsaw',
    'pistol',
    'shotgun',
    'chaingun',
    'rocket-launcher',
    'plasma-gun',
    'bfg',
    'rocket',
    'plasma',
    'bfg-ball',
    'fireball',
    'blood',
    'puff',
    'explosion',
    'barrel',
    'switch-off',
    'switch-on',
  ];
  for (const item of items) {
    const sprite = objectArt(item)!;
    expect(sprite.pixels.length, item).toBe(sprite.width * sprite.height);
    expect(
      sprite.pixels.some((pixel) => pixel),
      item,
    ).toBe(true);
    expect(objectArt(item)).toBe(sprite);
  }
  expect(objectArt('invalid-object')).toBeUndefined();
});
