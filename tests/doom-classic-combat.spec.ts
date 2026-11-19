import { expect, test } from '@playwright/test';
import { monsterTypes, type Weapon } from '../src/doom/classic-rules';
import { Simulation, type Movement } from '../src/doom/simulation';

const idle: Movement = { forward: 0, strafe: 0, turn: 0, fire: false };
const fire: Movement = { ...idle, fire: true };

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, 'Combat uses the same fixed simulation step on every viewport');
});

function advance(game: Simulation, ticks: number, input = idle) {
  for (let tick = 0; tick < ticks; tick++) game.tick(input);
}

function enemyAt(game: Simulation, x: number, y: number, health = 60) {
  return { ...game.drones[0], x, y, health };
}

function aimAt(game: Simulation, target: { x: number; y: number }) {
  game.camera.angle = Math.atan2(target.y - game.camera.y, target.x - game.camera.x);
}

function equip(game: Simulation, weapon: Weapon, slot: number) {
  advance(game, 12);
  expect(game.weaponOffset).toBe(0);
  if (game.weapon === weapon) return;
  game.weapons.add(weapon);
  if (weapon === 'chainsaw') equip(game, 'fist', 1);
  game.selectWeapon(slot);
  advance(game, 1);
  expect(game.weaponOffset).toBeGreaterThan(0);
  advance(game, 25);
  expect(game.weapon).toBe(weapon);
  expect(game.weaponOffset).toBe(0);
}

test('all eight classic weapons switch, spend their own ammo, and damage an enemy', async () => {
  const arsenal = [
    ['fist', 1, null, 0, null],
    ['chainsaw', 1, null, 0, null],
    ['pistol', 2, 'bullets', 1, null],
    ['shotgun', 3, 'shells', 1, null],
    ['chaingun', 4, 'bullets', 1, null],
    ['rocket', 5, 'rockets', 1, 'rocket'],
    ['plasma', 6, 'cells', 1, 'plasma'],
    ['bfg', 7, 'cells', 40, 'bfg-ball'],
  ] as const;

  for (const [weapon, slot, ammo, cost, projectile] of arsenal) {
    await test.step(weapon, () => {
      const game = new Simulation();
      const target = enemyAt(game, projectile ? 6.1 : 4.22, 4.5);
      game.drones = [];
      game.ammo = { bullets: 50, shells: 12, rockets: 12, cells: 80 };
      equip(game, weapon, slot);
      game.drones = [target];
      const before = { ...game.ammo };
      game.tick(fire);
      expect(game.shots).toBe(1);
      expect(game.weaponRecoil).toBeGreaterThan(0);
      expect(game.ammo).toEqual(ammo ? { ...before, [ammo]: before[ammo] - cost } : before);
      expect(game.currentAmmo).toBe(ammo ? before[ammo] - cost : null);
      if (ammo) expect(game.fireFlash).toBeGreaterThan(0);
      if (projectile) {
        expect(target.health).toBe(60);
        expect(game.projectiles).toHaveLength(1);
        const shot = game.projectiles[0];
        expect(shot.kind).toBe(projectile);
        const launchX = shot.x;
        advance(game, 4);
        expect(shot.x).toBeGreaterThan(launchX);
        expect(
          game.activeSprites().some((sprite) => sprite.fullbright && sprite.x === shot.x),
        ).toBe(true);
        advance(game, 20);
      } else expect(game.projectiles).toHaveLength(0);
      expect(target.health).toBeLessThan(60);
      expect(game.projectiles).toHaveLength(0);
    });
  }
});

test('reselecting the raised weapon cancels a pending switch', () => {
  const game = new Simulation();
  advance(game, 12);
  game.weapons.add('shotgun');
  game.selectWeapon(3);
  advance(game, 3);
  expect(game.weaponOffset).toBeGreaterThan(0);

  const restored = Simulation.restore(game.snapshot());
  for (const [level, selection] of [
    [game, 2],
    [restored, 'pistol'],
  ] as const) {
    level.selectWeapon(selection);
    advance(level, 30);
    expect(level.weapon).toBe('pistol');
    expect(level.weaponOffset).toBe(0);
  }
});

test('opening-map enemies attack less often on the two easiest settings', () => {
  const easiest = new Simulation({ difficulty: 1 });
  const easy = new Simulation({ difficulty: 2 });
  const normal = new Simulation({ difficulty: 3 });
  for (const level of [easiest, easy, normal]) {
    level.drones = [{ ...enemyAt(level, 5, 4.5), cooldown: 0 }];
    advance(level, 76);
  }

  expect(easiest.health).toBe(94);
  expect(easy.health).toBe(94);
  expect(normal.health).toBe(88);
  advance(easy, 18);
  expect(easy.health).toBe(normal.health);
});

test('a Spectre pursues through the open gate when the window blocks its way', () => {
  const game = new Simulation({ map: 4, difficulty: 1 });
  const spectre = game.drones.find(({ kind }) => kind === 'spectre')!;

  advance(game, 51, { ...idle, forward: 1 });
  game.useDoor();
  advance(game, 6, { ...idle, forward: -1 });
  advance(game, 19, { ...idle, strafe: -1 });
  advance(game, 300);

  expect(game.doors.get(1)).toBe(1);
  expect(spectre.x).toBeLessThan(7);
  expect(game.health).toBeLessThan(100);
});

test('enemy drops grant ammo without changing the map item tally after restoring a save', () => {
  const game = new Simulation();
  const enemy = game.drones[0];
  Object.assign(enemy, { x: 4.5, y: 4.5 });
  const totalItems = game.stats.totalItems;
  advance(game, 40, fire);
  expect(enemy.health).toBe(0);
  expect(game.items).toHaveLength(totalItems + 1);
  expect(game.stats).toMatchObject({ items: 0, totalItems });

  const restored = Simulation.restore(game.snapshot());
  const drop = restored.items.at(-1)!;
  const ammo = restored.ammo.bullets;
  Object.assign(restored.camera, { x: drop.x, y: drop.y });
  restored.tick(idle);
  expect(drop.taken).toBe(true);
  expect(restored.ammo.bullets).toBe(ammo + 10);
  expect(restored.stats).toMatchObject({ items: 0, totalItems });
});

test('a raised window passes in-range hitscan and projectiles and stops the sill and lintel', () => {
  const game = new Simulation();
  const start = { x: 6, y: 3.5 };
  const target = enemyAt(game, 8.25, 3.5);
  game.drones = [target];
  Object.assign(game.camera, start);
  equip(game, 'pistol', 2);
  expect(game.trace(start, target, 0.55)).toBe(1);
  expect(game.trace(start, target, 0.41)).toBeLessThan(1);
  expect(game.trace(start, target, 0.95)).toBeLessThan(1);
  expect(game.trace(start, { x: 7, y: 3.5 }, 0.25)).toBeLessThan(1);

  game.camera.z = 0.25;
  game.tick(fire);
  expect(game.shots).toBe(1);
  expect(target.health).toBe(60);
  advance(game, 16);
  game.tick(fire);
  expect(target.health).toBe(59);
  advance(game, 32, { ...idle, forward: 1 });
  expect(game.camera.x).toBeLessThan(7);

  game.ammo.cells = 5;
  equip(game, 'plasma', 6);
  target.x = 8.65;
  Object.assign(game.camera, { ...start, z: 0.25 });
  game.tick(fire);
  expect(game.projectiles).toHaveLength(1);
  advance(game, 12);
  expect(game.projectiles).toHaveLength(0);
  expect(target.health).toBe(59);

  game.tick(fire);
  expect(game.projectiles).toHaveLength(1);
  advance(game, 4);
  expect(game.projectiles[0].x).toBeGreaterThan(7);
  advance(game, 12);
  expect(game.projectiles).toHaveLength(0);
  expect(target.health).toBe(56);
});

test('rockets damage nearby targets and the window clips a crowd of simultaneous projectiles', () => {
  const game = new Simulation();
  const direct = enemyAt(game, 6.25, 4.5);
  const nearby = enemyAt(game, 6.35, 5.55);
  const outsideBlast = enemyAt(game, 5.6, 7.5);
  game.drones = [];
  game.ammo.rockets = 2;
  equip(game, 'rocket', 5);
  game.drones = [direct, nearby, outsideBlast];
  game.tick(fire);
  advance(game, 20);
  expect(direct.health).toBeLessThan(49);
  expect(nearby.health).toBeLessThan(60);
  expect(outsideBlast.health).toBe(60);
  expect(game.sounds.some(({ kind }) => kind === 'explosion')).toBe(true);

  const crowded = new Simulation();
  crowded.drones = Array.from({ length: 12 }, (_, index) =>
    enemyAt(crowded, 8.2 + (index % 4) * 0.15, 3.12 + Math.floor(index / 4) * 0.28),
  );
  crowded.projectiles = Array.from({ length: 64 }, (_, index) => ({
    x: 6.75,
    y: 3.12 + (index % 8) * 0.09,
    z: index % 2 ? 0.55 : 0.28,
    vx: 15,
    vy: 0,
    vz: 0,
    life: 1,
    damage: 1,
    blast: 0,
    hostile: false,
    kind: 'plasma',
  }));
  crowded.tick(idle);
  expect(crowded.projectiles).toHaveLength(32);
  expect(crowded.projectiles.every(({ z }) => z === 0.55)).toBe(true);
  advance(crowded, 12);
  expect(crowded.projectiles).toHaveLength(0);
  expect(crowded.drones.some(({ health }) => health < 60)).toBe(true);
  expect(crowded.drones.every(({ x, y, health }) => Number.isFinite(x + y + health))).toBe(true);
});

test('every classic enemy changes its walking pixels and transitions through combat states', async () => {
  for (const kind of monsterTypes) {
    await test.step(kind, () => {
      const game = new Simulation();
      const enemy = { ...enemyAt(game, 6, 4.5, 2), kind, angle: 0 };
      game.drones = [enemy];
      game.health = 200;
      game.armor = 200;
      advance(game, 12);
      expect(enemy.state).toBe('idle');

      game.camera.angle = Math.PI / 2;
      game.tick(fire);
      expect(enemy.awake).toBe(true);
      expect(enemy.state).toBe('chase');
      const firstFrame = game.activeSprites()[0].art?.pixels;
      expect(firstFrame).toBeDefined();
      advance(game, 9);
      expect(enemy.x).toBeLessThan(6);
      const walking = game.activeSprites()[0].art?.pixels;
      expect(walking).not.toEqual(firstFrame);
      const heading = enemy.angle;
      enemy.angle += Math.PI / 2;
      expect(game.activeSprites()[0].art?.pixels).not.toEqual(walking);
      enemy.angle = heading;

      const melee = kind === 'pinky' || kind === 'spectre' || kind === 'lost-soul';
      const attack = melee ? 'melee' : 'ranged';
      for (let tick = 0; tick < 100 && enemy.state !== attack; tick++) game.tick(idle);
      expect(enemy.state).toBe(attack);
      advance(game, 12);
      expect(game.sounds.some(({ kind: sound }) => sound === 'enemy-attack')).toBe(true);
      if (kind === 'imp' || kind === 'cacodemon' || kind === 'baron' || kind === 'cyberdemon') {
        expect(game.projectiles.some(({ hostile }) => hostile)).toBe(true);
      } else {
        expect(game.health).toBeLessThan(200);
      }

      aimAt(game, enemy);
      game.tick(fire);
      expect(enemy.state).toBe('pain');
      expect(enemy.health).toBe(1);
      advance(game, 16);
      aimAt(game, enemy);
      game.tick(fire);
      expect(enemy.state).toBe('death');
      expect(enemy.health).toBe(0);
      advance(game, 30);
      expect(enemy.state).toBe('corpse');
      expect(game.activeSprites()[0].art?.pixels.some((pixel) => pixel !== 0)).toBe(true);
    });
  }
});

test('a killed flying enemy falls and its corpse stays on the floor', () => {
  const game = new Simulation();
  const enemy = { ...enemyAt(game, 5.6, 4.5, 1), kind: 'cacodemon' as const };
  game.drones = [enemy];
  advance(game, 12);
  const floor = game.world.sectorAt(enemy.x, enemy.y)!.floor;
  expect(game.activeSprites()[0].z).toBeGreaterThan(floor);

  aimAt(game, enemy);
  game.tick(fire);
  expect(enemy.state).toBe('death');
  const deathHeight = game.activeSprites()[0].z;
  advance(game, 15);
  expect(game.activeSprites()[0].z).toBeLessThan(deathHeight);
  advance(game, 16);
  expect(enemy.state).toBe('corpse');
  expect(game.activeSprites()[0].z).toBe(floor);
  advance(game, 60);
  expect(game.activeSprites()[0].z).toBe(floor);
});
