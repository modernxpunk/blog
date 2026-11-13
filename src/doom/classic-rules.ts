import type { MonsterKind } from './classic-art';

export type Ammo = 'bullets' | 'shells' | 'rockets' | 'cells';
export type Key = 'blue' | 'yellow' | 'red';
export type Weapon =
  | 'fist'
  | 'chainsaw'
  | 'pistol'
  | 'shotgun'
  | 'chaingun'
  | 'rocket'
  | 'plasma'
  | 'bfg';

type WeaponRule = {
  slot: number;
  delay: number;
  damage: number;
  ammo?: Ammo;
  cost?: number;
  range?: number;
  pellets?: number;
  speed?: number;
  blast?: number;
};

export const weaponRules: Record<Weapon, WeaponRule> = {
  fist: { slot: 1, delay: 0.46, range: 0.85, damage: 2 },
  chainsaw: { slot: 1, delay: 0.13, range: 0.9, damage: 2 },
  pistol: { slot: 2, delay: 0.26, ammo: 'bullets', damage: 1 },
  shotgun: { slot: 3, delay: 0.85, ammo: 'shells', damage: 1, pellets: 7 },
  chaingun: { slot: 4, delay: 0.13, ammo: 'bullets', damage: 1 },
  rocket: { slot: 5, delay: 0.56, ammo: 'rockets', damage: 11, speed: 11, blast: 2.1 },
  plasma: { slot: 6, delay: 0.11, ammo: 'cells', damage: 3, speed: 15 },
  bfg: { slot: 7, delay: 1.25, ammo: 'cells', cost: 40, damage: 40, speed: 9 },
};

export const initialAmmo = { bullets: 50, shells: 0, rockets: 0, cells: 0 };
export const baseAmmoLimits = { bullets: 200, shells: 50, rockets: 50, cells: 300 };
export const ammoTypes = Object.keys(initialAmmo) as Ammo[];
export const weaponTypes = Object.keys(weaponRules) as Weapon[];

type MonsterRule = {
  health: number;
  speed: number;
  height: number;
  width: number;
  damage: number;
  attack: 'melee' | 'hitscan' | 'projectile';
  flying?: boolean;
};

export const monsterRules: Record<MonsterKind, MonsterRule> = {
  zombieman: { health: 2, speed: 1.25, height: 0.79, width: 0.47, damage: 6, attack: 'hitscan' },
  'shotgun-guy': {
    health: 3,
    speed: 1.15,
    height: 0.79,
    width: 0.49,
    damage: 14,
    attack: 'hitscan',
  },
  imp: { health: 6, speed: 1.35, height: 0.83, width: 0.55, damage: 11, attack: 'projectile' },
  pinky: { health: 15, speed: 2.25, height: 0.75, width: 0.69, damage: 16, attack: 'melee' },
  spectre: { health: 15, speed: 2.25, height: 0.75, width: 0.69, damage: 16, attack: 'melee' },
  'lost-soul': {
    health: 10,
    speed: 2.55,
    height: 0.55,
    width: 0.47,
    damage: 14,
    attack: 'melee',
    flying: true,
  },
  cacodemon: {
    health: 40,
    speed: 1.05,
    height: 0.92,
    width: 0.8,
    damage: 17,
    attack: 'projectile',
    flying: true,
  },
  baron: { health: 100, speed: 1.3, height: 1.02, width: 0.72, damage: 24, attack: 'projectile' },
  cyberdemon: {
    health: 400,
    speed: 1.15,
    height: 1.37,
    width: 0.93,
    damage: 32,
    attack: 'projectile',
  },
  'spider-mastermind': {
    health: 300,
    speed: 1.1,
    height: 1.22,
    width: 1.17,
    damage: 26,
    attack: 'hitscan',
  },
};

export const monsterTypes = Object.keys(monsterRules) as MonsterKind[];
export const episodes = [
  'Knee-Deep in the Dead',
  'The Shores of Hell',
  'Inferno',
  'Thy Flesh Consumed',
];

const secretEntrances = [3, 5, 6, 2];

export function hasSecretExit(episode: number, map: number) {
  return map === secretEntrances[episode - 1];
}

export function nextMap(episode: number, map: number, secret: boolean) {
  if (map === 9) return secretEntrances[episode - 1] + 1;
  if (secret && hasSecretExit(episode, map)) return 9;
  return map < 8 ? map + 1 : null;
}
