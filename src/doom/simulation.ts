import { monsterArt, objectArt, type MonsterKind, type MonsterState } from './classic-art';
import type { SoundKind } from './classic-audio';
import {
  ammoTypes,
  baseAmmoLimits,
  hasSecretExit,
  initialAmmo,
  monsterRules,
  monsterTypes,
  nextMap,
  weaponRules,
  weaponTypes,
  type Ammo,
  type Key,
  type Weapon,
} from './classic-rules';
import {
  distanceToWall,
  makeWorld,
  portalCeiling,
  portalFloor,
  sideOf,
  type Camera,
  type Point,
  type Sprite,
  type Wall,
} from './engine';

export const simulationStep = 1 / 60;
const dt = simulationStep;
const playerRadius = 0.18;
const playerHeight = 0.76;
const eyeHeight = 0.55;
const stepHeight = 0.32;
const pickupHeight = 0.34;
const deathDuration = 0.48;
const turn = Math.PI * 2;
const keyColors = ['blue', 'yellow', 'red'] as const;
const liftSwitch = { x: 19.65, y: 15.55 };
const crusherSwitch = { x: 12.35, y: 15.5 };
const secretMarker = { x: 22.5, y: 16.5 };
const supplies: Partial<Record<string, [Ammo, number]>> = {
  bullets: ['bullets', 10],
  shells: ['shells', 4],
  rockets: ['rockets', 3],
  cells: ['cells', 40],
  'bullet-box': ['bullets', 50],
  'shell-box': ['shells', 20],
  'rocket-box': ['rockets', 5],
  'cell-pack': ['cells', 100],
};

export type Movement = {
  forward: number;
  strafe: number;
  turn: number;
  fire: boolean;
  run?: boolean;
};
type GameOptions = { episode?: number; map?: number; difficulty?: number };
type Enemy = Point & {
  kind: MonsterKind;
  health: number;
  state: MonsterState;
  phase: number;
  cooldown: number;
  angle: number;
  awake: boolean;
};
type Body = Point & { z: number };
type Projectile = Body & {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
  blast: number;
  hostile: boolean;
  kind: string;
};
type Effect = Body & { kind: string; life: number };
type Item = Point & { kind: string; taken: boolean };
type Barrel = Point & { health: number };
type Mechanism = {
  sector: number;
  plane: 'floor' | 'ceiling';
  target: number;
  rest: number;
  hold: number;
  active: boolean;
};

function intersectionFraction(start: Point, end: Point, wall: Wall) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const wx = wall.b.x - wall.a.x;
  const wy = wall.b.y - wall.a.y;
  const determinant = dx * wy - dy * wx;
  if (Math.abs(determinant) < 1e-8) return;
  const ax = wall.a.x - start.x;
  const ay = wall.a.y - start.y;
  const rayFraction = (ax * wy - ay * wx) / determinant;
  const wallFraction = (ax * dy - ay * dx) / determinant;
  if (rayFraction > 0 && rayFraction <= 1 && wallFraction >= 0 && wallFraction <= 1)
    return rayFraction;
}

function approach(value: number, target: number, speed: number) {
  return value < target ? Math.min(target, value + speed) : Math.max(target, value - speed);
}

function option(value: number | undefined, max: number, fallback: number) {
  return Number.isInteger(value) && value! >= 1 && value! <= max ? value! : fallback;
}

const itemLayout: [string, number, number][] = [
  ['shotgun', 3.3, 6.4],
  ['shells', 4.25, 6.4],
  ['stimpack', 5.2, 6.4],
  ['chainsaw', 7.65, 2.55],
  ['bullets', 8.45, 3.55],
  ['health-bonus', 8.5, 2.55],
  ['chaingun', 10.1, 3.55],
  ['armor', 11.2, 3.55],
  ['backpack', 12.3, 4.5],
  ['key-blue', 15.4, 7.5],
  ['rocket-launcher', 20.5, 5.2],
  ['rockets', 21.3, 5.2],
  ['suit', 21.2, 6.45],
  ['plasma-gun', 21.35, 8.6],
  ['cells', 20.4, 8.45],
  ['key-yellow', 14.4, 14.8],
  ['medikit', 13.25, 15.35],
  ['berserk', 11.6, 16.6],
  ['bfg', 20.55, 15.55],
  ['cells', 20.55, 16.55],
  ['armor-bonus', 18.4, 16.4],
  ['skull-red', 22.45, 16.55],
  ['invulnerability', 22.45, 15.55],
  ['invisibility', 19.4, 1.55],
  ['bullet-box', 5.5, 2.6],
  ['shell-box', 6.3, 6.9],
  ['rocket-box', 21.35, 3.25],
  ['cell-pack', 17.2, 17.35],
  ['supercharge', 13.6, 17.6],
  ['mega-armor', 21.55, 16.25],
  ['computer-map', 10.8, 3.55],
  ['light-amp', 7.5, 3.05],
  ['skull-blue', 21.55, 15.45],
  ['skull-yellow', 21.55, 16.65],
  ['key-red', 22.55, 15.55],
];

const alternatePositions: [number, number][] = [
  [8.5, 3.45],
  [18.6, 3.2],
  [17.75, 6.2],
  [20.6, 6.5],
  [14.8, 8],
  [17.3, 15.2],
  [19.4, 16.7],
  [13.5, 17.4],
];

export class Simulation {
  readonly episode: number;
  readonly map: number;
  readonly difficulty: number;
  readonly world;
  readonly camera: Camera;
  doors: Map<number, number>;
  drones: Enemy[];
  health = 100;
  armor = 0;
  armorClass = 1;
  shots = 0;
  fireFlash = 0;
  damageFlash = 0;
  elapsed = 0;
  message = 'Clear the station';
  outcome: 'won' | 'lost' | null = null;
  secretExit = false;
  mapRevealed = false;
  keys = new Set<Key>();
  weapons = new Set<Weapon>(['fist', 'pistol']);
  ammo = { ...initialAmmo };
  ammoLimits = { ...baseAmmoLimits };
  weapon: Weapon = 'pistol';
  weaponOffset = 1;
  weaponRecoil = 0;
  viewBob = 0;
  weaponBobX = 0;
  weaponBobY = 0;
  sounds: { kind: SoundKind; at?: Point }[] = [];
  projectiles: Projectile[] = [];
  items: Item[];
  barrels: Barrel[] = [
    { x: 20.8, y: 3.3, health: 3 },
    { x: 13.2, y: 16.1, health: 3 },
  ];
  secrets = new Set<number>();
  private readonly totalItems: number;
  private mechanisms: Mechanism[];
  private openDoors = new Set<number>();
  private shotCooldown = 0;
  private pendingWeapon: Weapon | null = null;
  private feet: number;
  private verticalSpeed = 0;
  private gait = 0;
  private hazardCooldown = 0;
  private power = { berserk: 0, suit: 0, invulnerability: 0, invisibility: 0, lightAmp: 0 };
  private effects: Effect[] = [];
  private sprites: Sprite[] = [];
  private spritePool: Sprite[] = [];
  private destination: Body = { x: 0, y: 0, z: 0 };
  private aimPoint: Point = { x: 0, y: 0 };
  private path: (Wall | null | undefined)[] = [];
  private queue: number[] = [];

  constructor(options: GameOptions = {}) {
    this.episode = option(options.episode, 4, 1);
    this.map = option(options.map, 9, 1);
    this.difficulty = option(options.difficulty, 5, 3);
    this.world = makeWorld(1, (this.episode - 1) * 9 + this.map - 1);
    this.feet = this.floorAt(this.world.spawn);
    this.camera = {
      ...this.world.spawn,
      angle: 0,
      fov: (Math.PI * 75) / 180,
      z: this.feet + eyeHeight,
    };
    this.doors = new Map(this.world.doors.map((wall) => [wall.door!, 0]));
    this.drones = this.world.enemies.map((point) => this.enemy(point, 'zombieman'));
    if (!this.intro || this.difficulty >= 4) {
      const count = Math.min(alternatePositions.length, this.map + this.episode + this.difficulty);
      for (let index = 0; index < count; index++) {
        const [x, y] = alternatePositions[index];
        const roster = (index + this.episode * 2 + this.map - 2) % monsterTypes.length;
        this.drones.push(this.enemy({ x, y }, monsterTypes[roster]));
      }
    }
    this.items = itemLayout
      .filter(([, x, y]) => this.world.sectorAt(x, y))
      .map(([kind, x, y]) => ({ kind, x, y, taken: false }));
    this.totalItems = this.items.length;
    if (!this.intro && this.doorKey !== 'blue') {
      const key = this.items.find(
        (item) => item.kind === (this.doorKey === 'red' ? 'skull-red' : 'key-yellow'),
      )!;
      key.x = 15.4;
      key.y = 7.5;
      const blue = this.items.find((item) => item.kind === 'key-blue')!;
      blue.x = 17.6;
      blue.y = 6.2;
    }
    this.mechanisms = [
      {
        sector: 7,
        plane: 'floor',
        target: 0,
        rest: this.world.sectors[7]?.floor ?? 0,
        hold: 0,
        active: false,
      },
      {
        sector: 8,
        plane: 'ceiling',
        target: 0.42,
        rest: this.world.sectors[8]?.ceiling ?? 1.79,
        hold: 0,
        active: false,
      },
    ].filter((mechanism) => this.world.sectors[mechanism.sector]) as Mechanism[];
    if (!this.intro) this.message = 'Find the exit';
  }

  private get intro() {
    return this.episode === 1 && this.map === 1;
  }

  private get doorKey() {
    return keyColors[(this.episode + this.map) % keyColors.length];
  }

  private enemy(point: Point, kind: MonsterKind): Enemy {
    const health = Math.ceil(
      monsterRules[kind].health * (this.difficulty === 1 ? 0.75 : this.difficulty === 5 ? 1.25 : 1),
    );
    return {
      ...point,
      kind,
      health,
      state: 'idle',
      phase: 0,
      cooldown: 0.45,
      angle: Math.PI,
      awake: false,
    };
  }

  get remaining() {
    let alive = 0;
    for (const enemy of this.drones) alive += Number(enemy.health > 0);
    return alive;
  }

  get currentAmmo() {
    const type = weaponRules[this.weapon].ammo;
    return type ? this.ammo[type] : null;
  }

  get fullLight() {
    return this.power.lightAmp > 0;
  }

  get stats() {
    return {
      kills: this.drones.length - this.remaining,
      totalKills: this.drones.length,
      // Saves keep map pickups first and append enemy drops as they occur.
      items: this.items.slice(0, this.totalItems).filter((item) => item.taken).length,
      totalItems: this.totalItems,
      secrets: this.secrets.size,
      totalSecrets: this.world.sectors[9] ? 1 : 0,
      time: Math.floor(this.elapsed),
    };
  }

  private sound(kind: SoundKind, at?: Point) {
    if (this.sounds.length < 64) this.sounds.push({ kind, at: at && { x: at.x, y: at.y } });
  }

  rotate(angle: number) {
    this.camera.angle = (this.camera.angle + angle) % turn;
  }

  selectWeapon(slot: number | Weapon) {
    const selected = weaponTypes.find(
      (weapon) =>
        (weaponRules[weapon].slot === slot || weapon === slot) &&
        this.weapons.has(weapon) &&
        weapon !== this.weapon,
    );
    if (selected) this.pendingWeapon = selected;
    else if (slot === this.weapon || slot === weaponRules[this.weapon].slot)
      this.pendingWeapon = null;
  }

  useDoor() {
    if (this.outcome) return;
    if (Math.hypot(this.camera.x - this.world.exit.x, this.camera.y - this.world.exit.y) < 0.95) {
      this.exit(false);
      return;
    }
    if (
      hasSecretExit(this.episode, this.map) &&
      Math.hypot(this.camera.x - secretMarker.x, this.camera.y - secretMarker.y) < 0.65
    ) {
      this.exit(true);
      return;
    }
    const mechanism = this.mechanisms.find(({ sector }) => {
      const at = sector === 7 ? liftSwitch : crusherSwitch;
      return Math.hypot(this.camera.x - at.x, this.camera.y - at.y) < 0.8;
    });
    if (mechanism) {
      mechanism.active = true;
      mechanism.hold = 0;
      this.message = mechanism.plane === 'floor' ? 'Lift activated' : 'Crusher activated';
      this.sound(mechanism.plane === 'floor' ? 'lift' : 'switch', this.camera);
      return;
    }
    let distance = 1.3;
    let nearest: Wall | undefined;
    for (const wall of this.world.doors) {
      const candidate = distanceToWall(this.camera, wall);
      if (candidate < distance) {
        distance = candidate;
        nearest = wall;
      }
    }
    if (!nearest) {
      this.message = 'Nothing to use here';
      return;
    }
    const door = nearest.door!;
    const key = !this.intro && door === 2 ? this.doorKey : null;
    if (key && !this.keys.has(key)) {
      this.message = `You need the ${key} key`;
      return;
    }
    if (this.openDoors.has(door)) return;
    this.openDoors.add(door);
    this.message = 'Gate opening';
    this.sound('door', nearest.a);
  }

  private exit(secret: boolean) {
    if (this.intro && !secret && this.remaining > 0) {
      this.message = 'Eliminate the remaining enemies';
      return;
    }
    this.secretExit = secret;
    this.outcome = 'won';
    this.message = secret ? 'Secret exit' : 'Level complete';
    this.sound('exit');
  }

  nextLevel() {
    if (this.outcome !== 'won') return null;
    const map = nextMap(this.episode, this.map, this.secretExit);
    if (map === null) return null;
    const next = new Simulation({ episode: this.episode, map, difficulty: this.difficulty });
    next.health = this.health;
    next.armor = this.armor;
    next.armorClass = this.armorClass;
    next.weapons = new Set(this.weapons);
    next.weapon = this.weapon;
    next.ammo = { ...this.ammo };
    next.ammoLimits = { ...this.ammoLimits };
    return next;
  }

  tick(movement: Movement) {
    if (this.outcome) return;
    this.elapsed += dt;
    this.rotate(movement.turn * 2.25 * dt);
    this.shotCooldown = Math.max(0, this.shotCooldown - dt);
    this.fireFlash = Math.max(0, this.fireFlash - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt);
    this.power.suit = Math.max(0, this.power.suit - dt);
    this.power.invulnerability = Math.max(0, this.power.invulnerability - dt);
    this.power.invisibility = Math.max(0, this.power.invisibility - dt);
    this.power.lightAmp = Math.max(0, this.power.lightAmp - dt);
    this.tickGeometry();
    this.movePlayer(movement);
    this.tickWeapon(movement.fire);
    for (const enemy of this.drones) this.tickEnemy(enemy);
    this.tickProjectiles();
    for (let index = this.effects.length - 1; index >= 0; index--) {
      this.effects[index].life -= dt;
      if (this.effects[index].life <= 0) this.effects.splice(index, 1);
    }
    if (this.health <= 0) {
      this.outcome = 'lost';
      this.message = 'You died';
      this.sound('player-death');
      return;
    }
    this.collectItems();
    if (
      this.intro &&
      Math.hypot(this.camera.x - this.world.exit.x, this.camera.y - this.world.exit.y) < 0.62
    )
      this.exit(false);
  }

  private tickGeometry() {
    for (const door of this.openDoors) {
      const next = Math.min(1, (this.doors.get(door) ?? 0) + 2.5 * dt);
      this.doors.set(door, next);
      if (next === 1 && this.message === 'Gate opening') this.message = 'Gate open';
    }
    for (const mechanism of this.mechanisms) {
      if (!mechanism.active) continue;
      const sector = this.world.sectors[mechanism.sector];
      const target = mechanism.hold < 2.5 ? mechanism.target : mechanism.rest;
      sector[mechanism.plane] = approach(sector[mechanism.plane], target, 0.7 * dt);
      if (sector[mechanism.plane] === mechanism.target || mechanism.hold >= 2.5)
        mechanism.hold += dt;
      if (mechanism.hold >= 2.5 && sector[mechanism.plane] === mechanism.rest)
        mechanism.active = false;
    }
  }

  private movePlayer(movement: Movement) {
    const x = this.camera.x;
    const y = this.camera.y;
    const dx = Math.cos(this.camera.angle);
    const dy = Math.sin(this.camera.angle);
    const length = Math.max(1, Math.hypot(movement.forward, movement.strafe));
    const stride = ((movement.run ? 4.9 : 3.1) * dt) / length;
    this.move(
      this.camera,
      (dx * movement.forward - dy * movement.strafe) * stride,
      (dy * movement.forward + dx * movement.strafe) * stride,
      playerRadius,
      this.feet,
      playerHeight,
    );
    const sector = this.world.sectorAt(this.camera.x, this.camera.y)!;
    this.verticalSpeed -= 5.8 * dt;
    this.feet = Math.max(
      sector.floor,
      Math.min(this.feet + this.verticalSpeed * dt, sector.ceiling - playerHeight),
    );
    if (this.feet === sector.floor) this.verticalSpeed = 0;
    this.camera.z += (this.feet + eyeHeight - this.camera.z) * 0.26;
    const distance = Math.hypot(this.camera.x - x, this.camera.y - y);
    this.gait = (this.gait + distance * 8) % turn;
    const strength =
      distance > 0.0001 && this.feet === sector.floor ? (movement.run ? 1.25 : 1) : 0;
    this.viewBob = approach(this.viewBob, Math.sin(this.gait * 2) * 0.023 * strength, 0.008);
    this.weaponBobX = approach(this.weaponBobX, Math.sin(this.gait) * 0.14 * strength, 0.035);
    this.weaponBobY = approach(
      this.weaponBobY,
      Math.abs(Math.cos(this.gait)) * 0.085 * strength,
      0.025,
    );
    this.hazardCooldown = Math.max(0, this.hazardCooldown - dt);
    if (
      this.hazardCooldown === 0 &&
      this.feet === sector.floor &&
      ((sector.id === 6 && this.power.suit === 0) || sector.ceiling - sector.floor < playerHeight)
    ) {
      this.hazardCooldown = 0.65;
      this.hurtPlayer(sector.id === 6 ? 5 : 10);
    }
    if (sector.id === 9 && !this.secrets.has(9)) {
      this.secrets.add(9);
      this.message = 'A secret is revealed!';
      this.sound('pickup');
    }
  }

  private floorAt(point: Point) {
    return this.world.sectorAt(point.x, point.y)?.floor ?? 0;
  }

  private move(actor: Point, dx: number, dy: number, radius: number, feet: number, height: number) {
    if (dx && this.canStand(actor, actor.x + dx, actor.y, radius, feet, height)) actor.x += dx;
    if (dy && this.canStand(actor, actor.x, actor.y + dy, radius, feet, height)) actor.y += dy;
  }

  private canStand(
    actor: Point,
    x: number,
    y: number,
    radius: number,
    feet: number,
    height: number,
  ) {
    const sector = this.world.sectorAt(x, y);
    if (
      !sector ||
      sector.floor - feet > stepHeight ||
      sector.ceiling - Math.max(sector.floor, feet) < height
    )
      return false;
    for (const wall of this.world.walls) {
      if (distanceToWall(actor, wall, x, y) >= radius) continue;
      if (!this.canCross(wall, feet, height)) {
        if (distanceToWall(actor, wall, x, y) <= distanceToWall(actor, wall)) return false;
      }
    }
    for (const barrel of this.barrels) {
      if (barrel.health > 0 && Math.hypot(barrel.x - x, barrel.y - y) < radius + 0.2) return false;
    }
    for (const enemy of this.drones) {
      if (actor === enemy || enemy.health <= 0) continue;
      const rule = monsterRules[enemy.kind];
      const separation = Math.hypot(enemy.x - x, enemy.y - y);
      if (
        separation >= radius + rule.width / 2 ||
        separation > Math.hypot(enemy.x - actor.x, enemy.y - actor.y)
      )
        continue;
      const bottom = this.enemyFeet(enemy);
      if (feet < bottom + rule.height && feet + height > bottom) return false;
    }
    if (actor !== this.camera) {
      const separation = Math.hypot(this.camera.x - x, this.camera.y - y);
      if (
        separation < radius + playerRadius &&
        separation <= Math.hypot(this.camera.x - actor.x, this.camera.y - actor.y) &&
        feet < this.feet + playerHeight &&
        feet + height > this.feet
      )
        return false;
    }
    return true;
  }

  private doorProgress(wall: Wall) {
    return wall.door === undefined ? 1 : (this.doors.get(wall.door) ?? 0);
  }

  private canCross(wall: Wall, feet: number, height: number) {
    const floor = portalFloor(wall);
    return (
      !wall.opening &&
      floor - feet <= stepHeight &&
      portalCeiling(wall, this.doorProgress(wall)) - Math.max(feet, floor) >= height
    );
  }

  private canWalkToPlayer(enemy: Enemy, height: number) {
    for (const wall of this.world.walls) {
      if (intersectionFraction(enemy, this.camera, wall) === undefined) continue;
      const from = sideOf(wall, enemy) >= 0 ? wall.front : wall.back;
      if (!from || !this.canCross(wall, from.floor, height)) return false;
    }
    return true;
  }

  trace(start: Point, end: Point, startZ: number, endZ = startZ, radius = 0) {
    let hit = 1;
    for (const wall of this.world.walls) {
      const fraction = intersectionFraction(start, end, wall);
      if (fraction === undefined || fraction > hit) continue;
      const z = startZ + (endZ - startZ) * fraction;
      const floor = portalFloor(wall) + radius;
      const ceiling = portalCeiling(wall, this.doorProgress(wall)) - radius;
      if (ceiling <= floor || z < floor || z > ceiling)
        hit = Math.min(fraction, 1 - Number.EPSILON);
    }
    return hit;
  }

  private tickWeapon(firing: boolean) {
    this.weaponRecoil = Math.max(0, this.weaponRecoil - dt * 7);
    if (this.pendingWeapon) {
      this.weaponOffset = Math.min(1, this.weaponOffset + 5.5 * dt);
      if (this.weaponOffset === 1) {
        this.weapon = this.pendingWeapon;
        this.pendingWeapon = null;
      }
      return;
    }
    this.weaponOffset = Math.max(0, this.weaponOffset - 5.5 * dt);
    if (!firing || this.weaponOffset > 0 || this.shotCooldown > 0) return;
    const rule = weaponRules[this.weapon];
    const cost = rule.cost ?? 1;
    this.shotCooldown = rule.delay;
    if (rule.ammo) {
      if (this.ammo[rule.ammo] < cost) {
        this.message = 'Out of ammo';
        const alternative = weaponTypes.findLast((weapon) => {
          const candidate = weaponRules[weapon];
          return (
            this.weapons.has(weapon) &&
            (!candidate.ammo || this.ammo[candidate.ammo] >= (candidate.cost ?? 1))
          );
        });
        this.pendingWeapon = alternative ?? 'fist';
        return;
      }
      this.ammo[rule.ammo] -= cost;
      this.fireFlash = 0.075;
    }
    this.shots++;
    this.weaponRecoil = 1;
    this.sound(this.weapon, this.camera);
    if (rule.ammo || this.weapon === 'chainsaw') {
      for (const enemy of this.drones) {
        if (enemy.health > 0 && Math.hypot(enemy.x - this.camera.x, enemy.y - this.camera.y) < 8)
          this.wake(enemy);
      }
    }
    if (rule.speed) {
      const target = this.aim(this.camera.angle, 14);
      const kind = this.weapon === 'bfg' ? 'bfg-ball' : this.weapon;
      this.launch(
        this.camera,
        this.camera.z,
        this.camera.angle,
        rule.speed,
        rule.damage,
        rule.blast ?? 0,
        kind,
        false,
        target?.slope ?? 0,
      );
      return;
    }
    const pellets = rule.pellets ?? 1;
    const damage = rule.damage * (this.weapon === 'fist' && this.power.berserk ? 10 : 1);
    for (let pellet = 0; pellet < pellets; pellet++) {
      const angle = this.camera.angle + (pellet - (pellets - 1) / 2) * 0.034;
      const range = rule.range ?? 14;
      const target = this.aim(angle, range);
      if (target) {
        const z = this.camera.z + target.depth * target.slope;
        if ('state' in target.body) this.hurtEnemy(target.body, damage, z);
        else this.hurtBarrel(target.body, damage);
      } else {
        this.destination.x = this.camera.x + Math.cos(angle) * range;
        this.destination.y = this.camera.y + Math.sin(angle) * range;
        const hit = this.trace(this.camera, this.destination, this.camera.z);
        if (hit < 1)
          this.effect(
            'puff',
            this.camera.x + (this.destination.x - this.camera.x) * Math.max(0, hit - 0.003),
            this.camera.y + (this.destination.y - this.camera.y) * Math.max(0, hit - 0.003),
            this.camera.z,
          );
      }
    }
  }

  private aim(angle: number, range: number) {
    const vx = Math.cos(angle);
    const vy = Math.sin(angle);
    let closest = range;
    let result: { body: Enemy | Barrel; depth: number; slope: number } | undefined;
    const scan = (body: Enemy | Barrel, width: number, bottom: number, height: number) => {
      if (body.health <= 0) return;
      const x = body.x - this.camera.x;
      const y = body.y - this.camera.y;
      const depth = x * vx + y * vy;
      if (depth <= 0 || depth >= closest || Math.abs(x * vy - y * vx) > width / 2) return;
      const low = bottom + 0.08;
      const high = bottom + height - 0.08;
      const z = Math.max(low, Math.min(high, this.camera.z));
      const slope = (z - this.camera.z) / depth;
      this.aimPoint.x = this.camera.x + vx * depth;
      this.aimPoint.y = this.camera.y + vy * depth;
      if (Math.abs(slope) > 0.5 || this.trace(this.camera, this.aimPoint, this.camera.z, z) < 1)
        return;
      closest = depth;
      result = { body, depth, slope };
    };
    for (const enemy of this.drones) {
      const rule = monsterRules[enemy.kind];
      scan(enemy, rule.width, this.enemyFeet(enemy), rule.height);
    }
    for (const barrel of this.barrels) scan(barrel, 0.43, this.floorAt(barrel), 0.53);
    return result;
  }

  private enemyFeet(enemy: Enemy) {
    const rule = monsterRules[enemy.kind];
    const sector = this.world.sectorAt(enemy.x, enemy.y);
    if (!sector) return 0;
    if (!rule.flying || enemy.state === 'corpse') return sector.floor;
    const dying = enemy.state === 'death';
    const time = dying ? this.elapsed - enemy.phase : this.elapsed;
    const hover = 0.3 + Math.sin(time * 4 + enemy.x) * 0.07;
    const height = Math.max(0, Math.min(hover, sector.ceiling - sector.floor - rule.height));
    const fall = dying ? Math.max(0, 1 - enemy.phase / deathDuration) : 1;
    return sector.floor + height * fall;
  }

  private wake(enemy: Enemy) {
    if (enemy.awake) return;
    enemy.awake = true;
    this.sound('wake', enemy);
  }

  private route(enemy: Enemy, height: number) {
    const start = this.world.sectorAt(enemy.x, enemy.y);
    const end = this.world.sectorAt(this.camera.x, this.camera.y);
    if (!start || !end || start === end) return;
    this.path.length = this.world.sectors.length;
    this.path.fill(undefined);
    this.path[start.id] = null;
    this.queue.length = 0;
    this.queue.push(start.id);
    for (let index = 0; index < this.queue.length; index++) {
      const id = this.queue[index];
      for (const wall of this.world.walls) {
        const other = wall.front?.id === id ? wall.back : wall.back?.id === id ? wall.front : null;
        if (
          !other ||
          this.path[other.id] !== undefined ||
          !this.canCross(wall, this.world.sectors[id].floor, height)
        )
          continue;
        const first = this.path[id] ?? wall;
        if (other === end) return first;
        this.path[other.id] = first;
        this.queue.push(other.id);
      }
    }
  }

  private tickEnemy(enemy: Enemy) {
    const rule = monsterRules[enemy.kind];
    enemy.phase += dt;
    if (enemy.health <= 0) {
      if (enemy.phase >= deathDuration) enemy.state = 'corpse';
      return;
    }
    const sector = this.world.sectorAt(enemy.x, enemy.y);
    if (
      sector?.id === 8 &&
      sector.ceiling - sector.floor < rule.height &&
      Math.round(this.elapsed / dt) % 12 === 0
    ) {
      this.hurtEnemy(enemy, 4, sector.floor + 0.35);
      return;
    }
    enemy.cooldown = Math.max(0, enemy.cooldown - dt);
    if (enemy.state === 'pain' && enemy.phase < 0.22) return;
    const x = this.camera.x - enemy.x;
    const y = this.camera.y - enemy.y;
    const distance = Math.hypot(x, y);
    const bearing = Math.atan2(y, x);
    const feet = this.enemyFeet(enemy);
    const eye = feet + rule.height * 0.72;
    const sees =
      distance < (this.power.invisibility > 0 ? 3 : 9) &&
      this.trace(enemy, this.camera, eye, this.camera.z) === 1;
    if (!enemy.awake) {
      if (!sees || (distance > 2 && Math.cos(bearing - enemy.angle) < 0)) return;
      this.wake(enemy);
    }
    const directPath = sees && this.canWalkToPlayer(enemy, rule.height);
    if (enemy.state === 'melee' || enemy.state === 'ranged') {
      if (enemy.phase < 0.38) {
        if (enemy.phase >= 0.18 && enemy.phase < 0.18 + dt && sees) {
          this.sound('enemy-attack', enemy);
          if (enemy.state === 'melee') {
            if (directPath && distance < 0.96) this.hurtPlayer(rule.damage);
          } else if (rule.attack === 'hitscan') {
            this.hurtPlayer(rule.damage);
          } else {
            const kind = enemy.kind === 'cyberdemon' ? 'rocket' : 'fireball';
            this.launch(
              enemy,
              eye,
              bearing,
              4.5,
              rule.damage,
              kind === 'rocket' ? 1.8 : 0,
              kind,
              true,
              (this.camera.z - eye) / Math.max(0.15, distance),
            );
          }
        }
        return;
      }
    }
    enemy.angle = bearing;
    const inMeleeRange = directPath && distance < 0.82;
    if (
      sees &&
      enemy.cooldown === 0 &&
      (inMeleeRange || (rule.attack !== 'melee' && distance < 2.65))
    ) {
      enemy.state = inMeleeRange && rule.attack !== 'hitscan' ? 'melee' : 'ranged';
      enemy.phase = 0;
      const easierOpeningMap = this.intro && this.difficulty <= 2;
      enemy.cooldown = this.difficulty >= 4 ? 0.7 : easierOpeningMap ? 1.3 : 1.05;
      return;
    }
    if (enemy.state !== 'chase') enemy.phase = 0;
    enemy.state = 'chase';
    if (directPath && distance <= 0.55) return;
    const portal = directPath ? undefined : this.route(enemy, rule.height);
    if (portal) {
      enemy.angle = Math.atan2(
        (portal.a.y + portal.b.y) / 2 - enemy.y,
        (portal.a.x + portal.b.x) / 2 - enemy.x,
      );
    }
    const stride = rule.speed * (this.difficulty === 5 ? 1.4 : 1) * dt;
    const oldX = enemy.x;
    const oldY = enemy.y;
    const radius = rule.width / 2;
    this.move(
      enemy,
      Math.cos(enemy.angle) * stride,
      Math.sin(enemy.angle) * stride,
      radius,
      feet,
      rule.height,
    );
    if (enemy.x === oldX && enemy.y === oldY) {
      const side = Math.floor(this.elapsed / 1.5 + enemy.x) % 2 ? 1 : -1;
      enemy.angle += (side * Math.PI) / 2;
      this.move(
        enemy,
        Math.cos(enemy.angle) * stride,
        Math.sin(enemy.angle) * stride,
        radius,
        feet,
        rule.height,
      );
    }
  }

  private hurtPlayer(damage: number) {
    if (this.power.invulnerability > 0 || this.health === 0) return;
    const absorbed = Math.min(this.armor, Math.floor(damage / (this.armorClass === 2 ? 2 : 3)));
    this.armor -= absorbed;
    this.health = Math.max(0, this.health - damage + absorbed);
    this.damageFlash = 0.18;
    this.message = 'Taking damage';
    this.sound('player-pain', this.camera);
  }

  private hurtEnemy(enemy: Enemy, damage: number, z: number) {
    if (enemy.health <= 0) return;
    this.wake(enemy);
    enemy.health = Math.max(0, enemy.health - damage);
    enemy.state = enemy.health ? 'pain' : 'death';
    enemy.phase = 0;
    this.effect('blood', enemy.x, enemy.y, z);
    this.sound(enemy.health ? 'enemy-pain' : 'enemy-death', enemy);
    if (enemy.health === 0) {
      this.message = this.remaining ? 'Enemy down' : 'Find the exit beacon';
      const drop =
        enemy.kind === 'zombieman' ? 'bullets' : enemy.kind === 'shotgun-guy' ? 'shotgun' : null;
      if (drop) this.items.push({ x: enemy.x, y: enemy.y, kind: drop, taken: false });
    }
  }

  private launch(
    at: Point,
    z: number,
    angle: number,
    speed: number,
    damage: number,
    blast: number,
    kind: string,
    hostile: boolean,
    slope: number,
  ) {
    this.projectiles.push({
      x: at.x,
      y: at.y,
      z,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      vz: speed * slope,
      damage,
      blast,
      kind,
      hostile,
      life: 3,
    });
  }

  private effect(kind: string, x: number, y: number, z: number) {
    if (this.effects.length < 96)
      this.effects.push({ kind, x, y, z, life: kind === 'explosion' ? 0.38 : 0.24 });
  }

  private hurtBarrel(barrel: Barrel, damage: number) {
    if (barrel.health <= 0) return;
    barrel.health = Math.max(0, barrel.health - damage);
    if (barrel.health === 0) this.explode(barrel.x, barrel.y, this.floorAt(barrel) + 0.31, 2.1, 15);
  }

  private explode(x: number, y: number, z: number, radius: number, damage: number) {
    this.effect('explosion', x, y, z);
    const at = { x, y };
    this.sound('explosion', at);
    const amount = (target: Point, targetZ: number) => {
      const falloff = 1 - Math.hypot(target.x - x, target.y - y) / radius;
      return falloff > 0 && this.trace(at, target, z, targetZ) === 1
        ? Math.ceil(damage * falloff)
        : 0;
    };
    for (const enemy of this.drones) {
      if (enemy.health <= 0) continue;
      const center = this.enemyFeet(enemy) + monsterRules[enemy.kind].height * 0.5;
      const hit = amount(enemy, center);
      if (hit) this.hurtEnemy(enemy, hit, center);
    }
    for (const barrel of this.barrels) {
      if (barrel.health <= 0) continue;
      const hit = amount(barrel, this.floorAt(barrel) + 0.3);
      if (hit) this.hurtBarrel(barrel, hit);
    }
    const selfHit = amount(this.camera, this.camera.z);
    if (selfHit) this.hurtPlayer(selfHit * 3);
  }

  private tickProjectiles() {
    const end = this.destination;
    for (let index = this.projectiles.length - 1; index >= 0; index--) {
      const shot = this.projectiles[index];
      end.x = shot.x + shot.vx * dt;
      end.y = shot.y + shot.vy * dt;
      end.z = shot.z + shot.vz * dt;
      const boundary = this.trace(shot, end, shot.z, end.z, 0.055);
      let fraction = boundary;
      let target: Enemy | Barrel | undefined;
      let hitPlayer = false;
      const dx = end.x - shot.x;
      const dy = end.y - shot.y;
      const length = dx * dx + dy * dy;
      const contact = (body: Point, radius: number, bottom: number, height: number) => {
        const along = Math.max(
          0,
          Math.min(1, ((body.x - shot.x) * dx + (body.y - shot.y) * dy) / length),
        );
        const z = shot.z + (end.z - shot.z) * along;
        return along <= fraction &&
          z >= bottom &&
          z <= bottom + height &&
          Math.hypot(shot.x + dx * along - body.x, shot.y + dy * along - body.y) < radius + 0.055
          ? along
          : Infinity;
      };
      if (shot.hostile) {
        const at = contact(this.camera, playerRadius, this.feet, playerHeight);
        if (at < Infinity) {
          fraction = at;
          hitPlayer = true;
        }
      } else {
        for (const enemy of this.drones) {
          if (enemy.health <= 0) continue;
          const rule = monsterRules[enemy.kind];
          const at = contact(enemy, rule.width / 2, this.enemyFeet(enemy), rule.height);
          if (at < Infinity) {
            fraction = at;
            target = enemy;
          }
        }
      }
      for (const barrel of this.barrels) {
        if (barrel.health <= 0) continue;
        const at = contact(barrel, 0.21, this.floorAt(barrel), 0.53);
        if (at < Infinity) {
          fraction = at;
          target = barrel;
          hitPlayer = false;
        }
      }
      const sector = this.world.sectorAt(end.x, end.y);
      const hitPlane = sector && (end.z <= sector.floor || end.z >= sector.ceiling);
      shot.life -= dt;
      if (boundary === 1 && !target && !hitPlayer && !hitPlane && shot.life > 0) {
        shot.x = end.x;
        shot.y = end.y;
        shot.z = end.z;
        continue;
      }
      this.projectiles.splice(index, 1);
      if (shot.life <= 0) continue;
      const z = shot.z + (end.z - shot.z) * fraction;
      const impact = Math.max(0, fraction - 0.03);
      const x = shot.x + dx * impact;
      const y = shot.y + dy * impact;
      if (target) {
        if ('state' in target) this.hurtEnemy(target, shot.damage, z);
        else this.hurtBarrel(target, shot.damage);
      }
      if (hitPlayer) this.hurtPlayer(shot.damage);
      if (shot.kind === 'bfg-ball') {
        const bearing = Math.atan2(shot.vy, shot.vx);
        this.sound('explosion', shot);
        for (let ray = 0; ray < 40; ray++) {
          const impact = this.aim(bearing + ((ray - 20) * Math.PI) / 80, 14);
          if (impact && 'state' in impact.body) {
            this.hurtEnemy(impact.body, 8, this.camera.z + impact.slope * impact.depth);
          }
        }
        this.effect('explosion', x, y, z);
      } else if (shot.blast) this.explode(x, y, z, shot.blast, shot.damage);
      else this.effect('explosion', x, y, z);
    }
  }

  private collectItems() {
    for (const item of this.items) {
      if (item.taken || Math.hypot(item.x - this.camera.x, item.y - this.camera.y) > 0.46) continue;
      const floor = this.floorAt(item);
      if (Math.abs(floor - this.feet) > 0.27) continue;
      const reachHeight = Math.max(floor, this.feet) + pickupHeight / 2;
      if (this.trace(this.camera, item, reachHeight) < 1) continue;
      if (!this.pickup(item.kind)) continue;
      item.taken = true;
      this.message = `Picked up ${item.kind.replaceAll('-', ' ')}`;
      this.sound('pickup');
    }
  }

  private pickup(kind: string): boolean {
    const supply = supplies[kind];
    if (supply) {
      const [type, amount] = supply;
      if (this.ammo[type] >= this.ammoLimits[type]) return false;
      this.ammo[type] = Math.min(
        this.ammoLimits[type],
        this.ammo[type] + amount * (this.difficulty === 1 || this.difficulty === 5 ? 2 : 1),
      );
    } else if (kind === 'backpack') {
      for (const type of ammoTypes) this.ammoLimits[type] = baseAmmoLimits[type] * 2;
      this.pickup('bullets');
      this.pickup('shells');
      this.pickup('rockets');
      this.pickup('cells');
    } else if (kind === 'stimpack' || kind === 'medikit' || kind === 'health-bonus') {
      const max = kind === 'health-bonus' ? 200 : 100;
      if (this.health >= max) return false;
      this.health = Math.min(
        max,
        this.health + (kind === 'medikit' ? 25 : kind === 'stimpack' ? 10 : 1),
      );
    } else if (kind === 'supercharge') {
      if (this.health >= 200) return false;
      this.health = Math.min(200, this.health + 100);
    } else if (kind === 'armor' || kind === 'armor-bonus' || kind === 'mega-armor') {
      const max = kind === 'armor' ? 100 : 200;
      if (this.armor >= max) return false;
      this.armor = kind === 'armor-bonus' ? this.armor + 1 : max;
      if (kind !== 'armor-bonus') this.armorClass = kind === 'mega-armor' ? 2 : 1;
    } else if (kind === 'computer-map') {
      if (this.mapRevealed) return false;
      this.mapRevealed = true;
    } else if (kind === 'light-amp') {
      this.power.lightAmp = 120;
    } else if (kind === 'berserk') {
      this.health = Math.max(100, this.health);
      this.power.berserk = 1;
      if (this.weapon !== 'fist') this.pendingWeapon = 'fist';
    } else if (kind === 'suit' || kind === 'invulnerability' || kind === 'invisibility') {
      this.power[kind] = kind === 'invulnerability' ? 30 : 60;
    } else if (kind.startsWith('key-') || kind.startsWith('skull-')) {
      this.keys.add(kind.split('-')[1] as Key);
    } else {
      const weapon = (
        kind === 'rocket-launcher' ? 'rocket' : kind === 'plasma-gun' ? 'plasma' : kind
      ) as Weapon;
      const rule = weaponRules[weapon];
      if (!rule) return false;
      if (!this.weapons.has(weapon)) {
        this.weapons.add(weapon);
        if (weapon !== this.weapon) this.pendingWeapon = weapon;
        if (rule.ammo) this.pickup(rule.ammo);
      } else if (rule.ammo) return this.pickup(rule.ammo);
      else return false;
    }
    return true;
  }

  activeSprites() {
    let index = 0;
    const put = (
      at: Point,
      z: number,
      kind: Sprite['kind'],
      width: number,
      height: number,
      art: Sprite['art'],
      fullbright = false,
    ) => {
      const sprite =
        this.spritePool[index] ?? (this.spritePool[index] = { x: 0, y: 0, z: 0, kind });
      sprite.x = at.x;
      sprite.y = at.y;
      sprite.z = z;
      sprite.kind = kind;
      sprite.width = width;
      sprite.height = height;
      sprite.art = art;
      sprite.fullbright = fullbright;
      this.sprites[index++] = sprite;
    };
    for (const enemy of this.drones) {
      const rule = monsterRules[enemy.kind];
      const bearing = Math.atan2(this.camera.y - enemy.y, this.camera.x - enemy.x) - enemy.angle;
      const rotation = ((Math.round(bearing / (turn / 8)) % 8) + 8) % 8;
      const frame = Math.floor(enemy.phase * (enemy.state === 'chase' ? 9 : 8));
      const width =
        enemy.kind === 'zombieman' || enemy.kind === 'shotgun-guy' || enemy.kind === 'imp'
          ? rule.width * 1.32
          : rule.width;
      put(
        enemy,
        this.enemyFeet(enemy),
        'enemy',
        width,
        rule.height,
        monsterArt(enemy.kind, enemy.state, frame, rotation),
      );
    }
    for (const item of this.items) {
      if (!item.taken)
        put(item, this.floorAt(item), 'pickup', 0.35, pickupHeight, objectArt(item.kind));
    }
    for (const barrel of this.barrels) {
      if (barrel.health > 0)
        put(barrel, this.floorAt(barrel), 'pickup', 0.44, 0.53, objectArt('barrel'));
    }
    for (const shot of this.projectiles)
      put(shot, shot.z - 0.11, 'pickup', 0.24, 0.24, objectArt(shot.kind), true);
    for (const effect of this.effects) {
      const size = effect.kind === 'explosion' ? 0.46 + (0.38 - effect.life) * 1.4 : 0.21;
      put(
        effect,
        effect.z - size / 2,
        'pickup',
        size,
        size,
        objectArt(effect.kind),
        effect.kind === 'explosion',
      );
    }
    put(this.world.exit, this.floorAt(this.world.exit), 'exit', 0.42, 0.72, undefined);
    if (hasSecretExit(this.episode, this.map)) {
      put(secretMarker, this.floorAt(secretMarker), 'exit', 0.33, 0.58, undefined);
    }
    for (const mechanism of this.mechanisms) {
      const at = mechanism.sector === 7 ? liftSwitch : crusherSwitch;
      put(
        at,
        this.floorAt(at) + 0.48,
        'pickup',
        0.25,
        0.28,
        objectArt(mechanism.active ? 'switch-on' : 'switch-off'),
      );
    }
    this.sprites.length = index;
    return this.sprites;
  }

  snapshot() {
    return structuredClone({
      version: 1,
      episode: this.episode,
      map: this.map,
      difficulty: this.difficulty,
      camera: this.camera,
      doors: [...this.doors],
      openDoors: [...this.openDoors],
      drones: this.drones,
      items: this.items,
      barrels: this.barrels,
      projectiles: this.projectiles,
      effects: this.effects,
      mechanisms: this.mechanisms,
      sectors: this.world.sectors.map(({ floor, ceiling }) => ({ floor, ceiling })),
      secrets: [...this.secrets],
      health: this.health,
      armor: this.armor,
      armorClass: this.armorClass,
      shots: this.shots,
      fireFlash: this.fireFlash,
      damageFlash: this.damageFlash,
      elapsed: this.elapsed,
      message: this.message,
      outcome: this.outcome,
      secretExit: this.secretExit,
      mapRevealed: this.mapRevealed,
      keys: [...this.keys],
      weapons: [...this.weapons],
      ammo: this.ammo,
      ammoLimits: this.ammoLimits,
      weapon: this.weapon,
      pendingWeapon: this.pendingWeapon,
      weaponOffset: this.weaponOffset,
      weaponRecoil: this.weaponRecoil,
      viewBob: this.viewBob,
      weaponBobX: this.weaponBobX,
      weaponBobY: this.weaponBobY,
      shotCooldown: this.shotCooldown,
      feet: this.feet,
      verticalSpeed: this.verticalSpeed,
      gait: this.gait,
      hazardCooldown: this.hazardCooldown,
      power: this.power,
    });
  }

  static restore(data: unknown) {
    if (!data || typeof data !== 'object') throw new Error('Invalid DOOM save');
    const saved = data as ReturnType<Simulation['snapshot']>;
    const next = new Simulation(saved);
    const initial = next.snapshot();
    const states = ['idle', 'chase', 'melee', 'ranged', 'pain', 'death', 'corpse'];
    const array = (value: unknown, check: (entry: unknown) => boolean, max = 256): boolean =>
      Array.isArray(value) && value.length <= max && value.every(check);
    const point = (value: unknown) => shape(value, { x: 0, y: 0 });
    const door = (value: unknown) => typeof value === 'number' && next.doors.has(value);
    const special = {
      openDoors: array(saved.openDoors, door),
      doors:
        array(
          saved.doors,
          (value) =>
            Array.isArray(value) &&
            value.length === 2 &&
            door(value[0]) &&
            typeof value[1] === 'number' &&
            value[1] >= 0 &&
            value[1] <= 1,
        ) &&
        saved.doors.length === initial.doors.length &&
        new Set(saved.doors.map(([id]) => id)).size === saved.doors.length,
      drones:
        array(saved.drones, (value) => {
          const enemy = value as Enemy;
          return (
            shape(enemy, initial.drones[0]) &&
            monsterTypes.includes(enemy.kind) &&
            states.includes(enemy.state) &&
            Boolean(next.world.sectorAt(enemy.x, enemy.y))
          );
        }) && saved.drones.length === initial.drones.length,
      items:
        array(saved.items, (value) => shape(value, initial.items[0])) &&
        saved.items.length >= initial.items.length &&
        saved.items.every((item, index) => {
          const placed = initial.items[index];
          if (placed)
            return item.kind === placed.kind && item.x === placed.x && item.y === placed.y;
          return (
            (item.kind === 'bullets' || item.kind === 'shotgun') &&
            Boolean(next.world.sectorAt(item.x, item.y))
          );
        }),
      barrels:
        array(saved.barrels, (value) => shape(value, initial.barrels[0]) && point(value)) &&
        saved.barrels.length === initial.barrels.length,
      effects: array(saved.effects, (value) =>
        shape(value, { x: 0, y: 0, z: 0, kind: '', life: 0 }),
      ),
      projectiles: array(saved.projectiles, (value) =>
        shape(value, {
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 0,
          damage: 0,
          blast: 0,
          hostile: false,
          kind: '',
        }),
      ),
      mechanisms:
        array(saved.mechanisms, (value) => shape(value, initial.mechanisms[0])) &&
        saved.mechanisms.length === initial.mechanisms.length &&
        saved.mechanisms.every(
          (entry, index) =>
            entry.sector === initial.mechanisms[index].sector &&
            entry.plane === initial.mechanisms[index].plane,
        ),
      secrets: array(saved.secrets, (value) => value === 9, 1),
      keys: array(saved.keys, (value) => keyColors.includes(value as Key), 3),
      weapons: array(saved.weapons, (value) => weaponTypes.includes(value as Weapon), 8),
      pendingWeapon: saved.pendingWeapon === null || weaponTypes.includes(saved.pendingWeapon),
      outcome: saved.outcome === null || saved.outcome === 'won' || saved.outcome === 'lost',
    };
    if (
      saved.version !== 1 ||
      saved.episode !== next.episode ||
      saved.map !== next.map ||
      saved.difficulty !== next.difficulty ||
      !Object.values(special).every(Boolean) ||
      !Object.entries(initial).every(
        ([key, value]) => key in special || shape(saved[key as keyof typeof saved], value),
      ) ||
      !saved.weapons.includes(saved.weapon) ||
      !saved.weapons.includes('fist') ||
      (saved.pendingWeapon !== null && !saved.weapons.includes(saved.pendingWeapon)) ||
      !next.world.sectorAt(saved.camera.x, saved.camera.y) ||
      saved.health < 0 ||
      saved.health > 200 ||
      saved.armor < 0 ||
      saved.armor > 200 ||
      saved.elapsed < 0 ||
      !ammoTypes.every(
        (type) =>
          saved.ammo[type] >= 0 &&
          saved.ammo[type] <= saved.ammoLimits[type] &&
          [baseAmmoLimits[type], baseAmmoLimits[type] * 2].includes(saved.ammoLimits[type]),
      )
    ) {
      throw new Error('Invalid DOOM save');
    }
    const copy = structuredClone(saved);
    // Assign only the keys generated by snapshot, so imported JSON cannot change the instance API.
    for (const key of Object.keys(initial) as (keyof typeof initial)[]) {
      if (
        key === 'version' ||
        key === 'sectors' ||
        key === 'doors' ||
        key === 'openDoors' ||
        key === 'secrets' ||
        key === 'keys' ||
        key === 'weapons'
      )
        continue;
      Object.assign(next, { [key]: copy[key] });
    }
    next.doors = new Map(copy.doors);
    next.openDoors = new Set(copy.openDoors);
    next.secrets = new Set(copy.secrets);
    next.keys = new Set(copy.keys);
    next.weapons = new Set(copy.weapons);
    for (const [index, sector] of next.world.sectors.entries()) {
      sector.floor = copy.sectors[index].floor;
      sector.ceiling = copy.sectors[index].ceiling;
    }
    return next;
  }
}

function shape(value: unknown, example: unknown): boolean {
  if (typeof example === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (example === null || typeof example !== 'object') return typeof value === typeof example;
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(example) && (!Array.isArray(value) || value.length !== example.length))
    return false;
  return Object.entries(example).every(([key, entry]) =>
    shape((value as Record<string, unknown>)[key], entry),
  );
}
