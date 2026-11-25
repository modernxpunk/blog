import { expect, test } from '@playwright/test';
import { ammoTypes, monsterTypes, weaponTypes } from '../src/doom/classic-rules';
import { Simulation, type Movement } from '../src/doom/simulation';

const idle = { forward: 0, strafe: 0, turn: 0, fire: false };
const tick = (game: Simulation, count = 1, movement: Partial<Movement> = {}) => {
  const input = { ...idle, ...movement };
  for (let step = 0; step < count; step++) game.tick(input);
};

function position(game: Simulation, x: number, y: number) {
  game.camera.x = x;
  game.camera.y = y;
}

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, 'The fixed-step simulation is independent of viewport');
});

test('walk, run, strafe and turn update floor-relative view and weapon bob', () => {
  const walk = new Simulation();
  const run = new Simulation();
  tick(walk, 18, { forward: 1 });
  tick(run, 18, { forward: 1, run: true });
  expect(run.camera.x).toBeGreaterThan(walk.camera.x);
  expect(Math.abs(walk.viewBob)).toBeGreaterThan(0.001);
  expect(Math.abs(walk.weaponBobX)).toBeGreaterThan(0.01);
  tick(walk, 16, { forward: -1, strafe: 1, turn: 1 });
  expect(walk.camera.angle).toBeGreaterThan(0);
  expect(walk.camera.y).toBeGreaterThan(4.5);
  tick(walk, 18);
  expect(walk.viewBob).toBe(0);
  expect(walk.weaponBobX).toBe(0);

  position(walk, 6.7, 3.5);
  walk.camera.angle = 0;
  tick(walk, 7, { forward: 1, strafe: -0.4 });
  expect(walk.camera.x).toBeLessThan(7);
  expect(walk.camera.y).toBeLessThan(3.45);
});

test('a save restores moving enemies, gate state, the lift and active shots', () => {
  const game = new Simulation({ episode: 1, map: 2 });
  position(game, 6.2, 4.5);
  const enemy = game.drones[2];
  const before = { x: enemy.x, y: enemy.y };
  game.useDoor();
  tick(game, 19, { fire: true });
  expect(game.doors.get(1)).toBeGreaterThan(0);
  expect(game.doors.get(1)).toBeLessThan(1);
  expect({ x: enemy.x, y: enemy.y }).not.toEqual(before);

  position(game, 19.55, 15.5);
  game.useDoor();
  game.weapons.add('plasma');
  game.selectWeapon('plasma');
  game.ammo.cells = 40;
  game.camera.angle = Math.PI;
  tick(game, 23, { fire: true });
  expect(game.world.sectors[7].floor).toBeLessThan(0.56);
  expect(game.projectiles.length).toBeGreaterThan(0);
  const saved = JSON.parse(JSON.stringify(game.snapshot())) as unknown;
  const restored = Simulation.restore(saved);
  expect(restored.snapshot()).toEqual(saved);
  tick(game, 35);
  tick(restored, 35);
  expect(restored.snapshot()).toEqual(game.snapshot());
  expect(() => Simulation.restore({ ...game.snapshot(), doors: [[1, -1]] })).toThrow(
    'Invalid DOOM save',
  );
  expect(() => Simulation.restore({ ...game.snapshot(), camera: { x: 900, y: 900 } })).toThrow();
  const snapshot = game.snapshot();
  for (const items of [
    [],
    snapshot.items.slice(1),
    [{ ...snapshot.items[0], x: snapshot.items[0].x + 0.25 }, ...snapshot.items.slice(1)],
    [snapshot.items[1], snapshot.items[0], ...snapshot.items.slice(2)],
    [...snapshot.items, { ...snapshot.items[0], kind: 'bfg' }],
  ])
    expect(() => Simulation.restore({ ...snapshot, items })).toThrow('Invalid DOOM save');
  snapshot.items[0].taken = true;
  snapshot.items.push({ x: 3.5, y: 4.5, taken: false, kind: 'bullets' });
  expect(Simulation.restore(snapshot).items).toEqual(snapshot.items);
  expect(() =>
    Simulation.restore({ ...snapshot, doors: [snapshot.doors[0], snapshot.doors[0]] }),
  ).toThrow('Invalid DOOM save');
  expect(() =>
    Simulation.restore({
      ...snapshot,
      items: [{ ...snapshot.items[0], kind: 'puff' }, ...snapshot.items.slice(1)],
    }),
  ).toThrow('Invalid DOOM save');
});

test('every campaign variant places the matching key before its gate and routes exits', () => {
  const roster = new Set<string>();
  const layouts = new Set<string>();
  for (let episode = 1; episode <= 4; episode++) {
    for (let map = 1; map <= 9; map++) {
      const game = new Simulation({ episode, map });
      game.drones.forEach(({ kind }) => roster.add(kind));
      layouts.add(game.world.walls.map(({ a, b }) => `${a.x},${a.y},${b.x},${b.y}`).join(';'));
      expect(game.world.sectorAt(11.5, 15.5)?.id, `E${episode}M${map} crusher`).toBe(8);
      if (episode === 1 && map === 1) continue;
      position(game, 16.5, 12.3);
      game.useDoor();
      expect(game.message).toMatch(/You need the (blue|yellow|red) key/);
      position(game, 15.4, 7.5);
      tick(game, 20);
      position(game, 16.5, 12.3);
      game.useDoor();
      tick(game, 26);
      expect(game.doors.get(2)).toBe(1);

      position(game, game.world.exit.x, game.world.exit.y);
      game.useDoor();
      expect(game.outcome).toBe('won');
      const target = map === 9 ? [4, 6, 7, 3][episode - 1] : map + 1;
      expect(game.nextLevel()?.map ?? null).toBe(map === 8 ? null : target);
      expect(game.stats.totalKills).toBeGreaterThan(0);
    }

    const game = new Simulation({ episode, map: [3, 5, 6, 2][episode - 1] });
    position(game, 22.5, 16.5);
    tick(game, 25);
    expect(game.stats.secrets).toBe(1);
    game.useDoor();
    expect(game.secretExit).toBe(true);
    const secret = game.nextLevel()!;
    expect(secret.map).toBe(9);
    expect(secret.episode).toBe(episode);
  }
  expect(layouts.size).toBe(36);
  expect([...roster].sort()).toEqual([...monsterTypes].sort());
});

test('placed pickups grant the full arsenal, backpack, armor, health, keys and timed powers', () => {
  const game = new Simulation();
  for (const enemy of game.drones) enemy.health = 0;
  game.health = 50;
  for (const item of game.items) {
    position(game, item.x, item.y);
    tick(game, 24);
    expect(item.taken, item.kind).toBe(true);
  }
  expect(game.stats.items).toBe(game.stats.totalItems);
  expect([...game.weapons].sort()).toEqual([...weaponTypes].sort());
  expect(game.armor).toBe(200);
  expect(game.health).toBe(200);
  expect(game.mapRevealed).toBe(true);
  expect(game.fullLight).toBe(true);
  expect([...game.keys].sort()).toEqual(['blue', 'red', 'yellow']);
  for (const ammo of ammoTypes) {
    expect(game.ammoLimits[ammo]).toBeGreaterThanOrEqual(100);
    expect(game.ammo[ammo]).toBeGreaterThan(0);
  }

  const noSuit = new Simulation();
  position(noSuit, 21.35, 8.1);
  tick(noSuit, 60);
  expect(noSuit.health).toBeLessThan(100);
  const suit = new Simulation();
  position(suit, 21.2, 6.45);
  tick(suit);
  position(suit, 21.35, 8.1);
  tick(suit, 60);
  expect(suit.health).toBe(100);
});

test('a window sill blocks nearby pickups', () => {
  const game = new Simulation();
  const item = { x: 7.05, y: 3.5, kind: 'bullets', taken: false };
  game.items = [item];
  const ammo = game.ammo.bullets;

  position(game, 6.65, 3.5);
  tick(game);
  expect(item.taken).toBe(false);
  expect(game.ammo.bullets).toBe(ammo);

  position(game, 7.35, 3.5);
  tick(game);
  expect(item.taken).toBe(true);
  expect(game.ammo.bullets).toBe(ammo + 10);
});

test('a pressed crusher switch moves the ceiling, kills the player and freezes the level', () => {
  const game = new Simulation({ map: 3 });
  // Version 1 saves identify explored walls by their IDs.
  expect(game.world.walls[152]).toMatchObject({
    a: { x: 16.4, y: 7.2 },
    b: { x: 18.7, y: 8.7 },
  });
  position(game, 12.35, 15.5);
  game.useDoor();
  expect(game.message).toBe('Crusher activated');
  expect(game.sounds.at(-1)?.kind).toBe('switch');
  position(game, 11.5, 15.5);
  game.health = 10;
  tick(game, 150);
  expect(game.world.sectors[8].ceiling).toBeLessThan(0.76);
  expect(game.outcome).toBe('lost');
  const finished = game.snapshot();
  tick(game, 60, { fire: true, forward: 1 });
  expect(game.snapshot()).toEqual(finished);
});
