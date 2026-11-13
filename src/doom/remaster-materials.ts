// Original 64×64 tiles and discrete light maps. No source game art is loaded.
export const tileSize = 64;
const tileArea = tileSize * tileSize;
const lightLevels = 16;
type RGB = readonly [number, number, number];
type Texel = RGB | { color: RGB; minimumLight: number };
type Sample = (x: number, y: number) => Texel;
type Material = { flat: Uint32Array; texture: Uint32Array };

const steel = [154, 147, 129] as const;
const bronze = [131, 97, 66] as const;
const stone = [137, 123, 106] as const;
const iron = [105, 113, 118] as const;
const clinker = [128, 83, 65] as const;
const shale = [88, 77, 73] as const;
const amber = [234, 151, 50] as const;
const rust = [139, 61, 35] as const;
const shadow = [37, 29, 28] as const;
const lightTeal = [108, 174, 151] as const;
const lampGlass = [211, 200, 158] as const;

function noise(x: number, y: number) {
  const mixed = Math.imul(x + 13, 0x9e3779b1) ^ Math.imul(y + 19, 0x85ebca77);
  return Math.imul(mixed ^ (mixed >>> 16), 0x27d4eb2d) >>> 23;
}

function tint(base: RGB, amount: number): RGB {
  const channel = (value: number) => Math.max(0, Math.min(255, value + amount));
  return [channel(base[0]), channel(base[1]), channel(base[2])];
}

function shade(rgb: RGB, level: number) {
  const gain = 0.19 + (level / (lightLevels - 1)) * 0.81;
  return 0xff000000 | ((rgb[2] * gain) << 16) | ((rgb[1] * gain) << 8) | (rgb[0] * gain);
}

function lit(color: RGB, minimumLight: number): Texel {
  return { color, minimumLight };
}

function material(base: RGB, sample: Sample): Material {
  const flat = Uint32Array.from({ length: lightLevels }, (_, level) => shade(base, level));
  const texture = new Uint32Array(lightLevels * tileArea);
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const texel = sample(x, y);
      const color = 'minimumLight' in texel ? texel.color : texel;
      const minimumLight = 'minimumLight' in texel ? texel.minimumLight : 0;
      for (let level = 0; level < lightLevels; level++) {
        texture[level * tileArea + y * tileSize + x] = shade(color, Math.max(level, minimumLight));
      }
    }
  }
  return { flat, texture };
}

function masonry(base: RGB, x: number, y: number): RGB {
  const course = y >> 4;
  const shifted = (x + ((course & 1) << 4)) & 63;
  const jointX = shifted & 31;
  const jointY = y & 15;
  const grain = (noise(x, y) & 15) - 8;
  const brickTone = ((noise(shifted >> 5, course) & 3) - 1) * 11;
  if (jointY === 0 || jointX === 0) return tint(base, -63 + grain);
  if (jointY === 1 || jointX === 1) return tint(base, 18 + brickTone + grain);
  if (jointY >= 14 || jointX >= 30) return tint(base, -34 + grain);
  return tint(base, brickTone + grain + (noise(x >> 2, y >> 1) & 15) - 9);
}

function panel(base: RGB, x: number, y: number, vents = false): RGB {
  const grain = (noise(x, y) & 15) - 8;
  const rail = x < 5 || x >= 59;
  const end = y < 6 || y >= 58;
  if (x === 0 || x === 63 || y === 0 || y === 63) return shadow;
  if ((x === 2 || x === 61) && ((y & 15) === 3 || (y & 15) === 4)) return tint(base, 46);
  if (rail || end) return tint(base, (x === 1 || y === 1 ? 20 : -31) + grain);
  if (x === 6 || y === 7) return tint(base, 26 + grain);
  if (x === 57 || y === 56) return tint(base, -42 + grain);
  if (vents && x >= 16 && x <= 46 && y >= 19 && y <= 43) {
    if (y === 19 || x === 16) return tint(base, -16 + grain);
    if ((y & 3) < 2) return tint(shadow, grain);
    return tint(base, (y & 3) === 2 ? 19 + grain : -24 + grain);
  }
  const scuff = (noise(x >> 1, y >> 3) & 15) - 8;
  const stain = (noise(x >> 2, y >> 4) & 31) - 16;
  const drip = x > 43 && x < 52 && y > 38 ? -20 : 0;
  return tint(base, scuff + stain + grain + drip);
}

function door(base: RGB, signal: RGB) {
  return material(base, (x, y) => {
    if (y < 9 || y >= 55) {
      if (y === 1 || y === 56) return tint(base, 39);
      return ((x + y) & 15) < 6 ? tint(amber, -53) : shadow;
    }
    if (x < 8 || x >= 56) {
      if (x === 2 || x === 61) return tint(base, 28);
      if (y >= 16 && y < 46 && (x === 5 || x === 58)) return lit(signal, 9);
      return tint(base, -35 + (noise(x, y) & 7));
    }
    if (x > 43 && x < 51 && y >= 29 && y < 40) {
      if (x === 46 || y === 30) return lit(signal, 12);
      return shadow;
    }
    if (y >= 13 && y <= 20 && x > 14 && x < 41) {
      return (x & 3) === 0 ? tint(base, 9) : tint(base, -46);
    }
    return panel(base, x, y);
  });
}

function stoneFloor(base: RGB, x: number, y: number) {
  const grain = (noise(x, y) & 15) - 7;
  const aggregate = (noise(x >> 2, y >> 1) & 15) - 9;
  if (x === 0 || y === 0 || x === 32 || y === 32) return tint(base, -23 + grain);
  if (x === 1 || y === 1 || x === 33 || y === 33) return tint(base, 11 + grain);
  return tint(base, aggregate + grain + (x < 32 === y < 32 ? 3 : -5));
}

function grate(base: RGB, x: number, y: number, embers = false): Texel {
  const grain = (noise(x, y) & 7) - 3;
  if (x === 0 || y === 0 || x === 63 || y === 63) return tint(base, -22 + grain);
  if (x < 4 || y < 4 || x >= 60 || y >= 60) return tint(base, 12 + grain);
  if ((x & 7) === 1 || (y & 15) === 2) return tint(base, 23 + grain);
  if ((x & 7) > 3 && (y & 15) > 4) {
    if (embers && y % 6 < 3) return lit(tint(rust, grain + (noise(x, y) & 31)), 7);
    return tint(shadow, grain);
  }
  return tint(base, grain);
}

function ceilPanel(base: RGB, x: number, y: number, lamp = false): Texel {
  if (lamp && x >= 24 && x <= 39 && y >= 28 && y <= 35) {
    if (x === 24 || x === 39 || y === 28 || y === 35) return shadow;
    return lit(tint(lampGlass, (x & 3) === 0 ? -37 : 20), 11);
  }
  if (x < 6 || x >= 58 || y < 4 || y >= 60) return tint(base, -24);
  if (x === 6 || y === 4) return tint(base, 15);
  return tint(base, (noise(x, y) & 11) - 6);
}

export const wallMaterials = [
  material(steel, (x, y) => panel(steel, x, y, true)),
  material(bronze, (x, y) => panel(bronze, x, y, true)),
  material(stone, (x, y) => masonry(stone, x, y)),
  material(iron, (x, y) => {
    if (x >= 10 && x <= 14 && y >= 19 && y <= 43) return lit(lightTeal, 8);
    return panel(iron, x, y, true);
  }),
  material(clinker, (x, y) => masonry(clinker, x, y)),
];
export const doorMaterials = [door([127, 106, 82], [219, 60, 36]), door([106, 104, 91], lightTeal)];

const floors: RGB[] = [[70, 73, 77], [91, 77, 58], [79, 71, 59], [67, 80, 79], shale];
const ceilings: RGB[] = [
  [84, 79, 69],
  [71, 62, 48],
  [77, 69, 60],
  [70, 80, 82],
  [71, 54, 48],
];
export const floorMaterials = floors.map((base, sector) =>
  material(base, (x, y) =>
    sector === 1 || sector >= 3 ? grate(base, x, y, sector === 4) : stoneFloor(base, x, y),
  ),
);
export const ceilingMaterials = ceilings.map((base, sector) =>
  material(base, (x, y) => ceilPanel(base, x, y, sector !== 4)),
);

export const courtyardSector = 2;
export const skyWidth = 256;
export const skyHeight = 96;

function horizon(x: number, period: number, seed: number) {
  const cell = Math.floor(x / period);
  const blend = (x % period) / period;
  const wrap = skyWidth / period - 1;
  const left = noise(cell & wrap, seed) & 31;
  const right = noise((cell + 1) & wrap, seed) & 31;
  return left + (right - left) * blend;
}

const cloud: RGB = [155, 150, 142];
const ridge: RGB = [90, 83, 79];
const crag: RGB = [49, 43, 42];
function panorama(cloud: RGB, ridge: RGB, crag: RGB) {
  return Uint32Array.from({ length: skyWidth * skyHeight }, (_, index) => {
    const x = index & (skyWidth - 1);
    const y = Math.floor(index / skyWidth);
    const grain = (noise(x, y) & 11) - 6;
    const cloudBank = 21 * Math.sin(y / 11 + Math.sin((x * Math.PI) / 64) * 2);
    const far = 25 + horizon(x, 32, 3) * 0.5 - horizon(x, 16, 4) * 0.45;
    const near = 36 + horizon(x, 64, 7) * 0.54 - horizon(x, 16, 8) * 0.65;
    if (y > near) return shade(tint(crag, (noise(x >> 1, y >> 3) & 19) + grain), 15);
    if (y > far) return shade(tint(ridge, grain - (noise(x >> 2, y >> 2) & 19)), 15);
    return shade(tint(cloud, cloudBank + grain - (noise(x >> 3, y >> 2) & 15)), 15);
  });
}

export const episodeSkies = [
  panorama(cloud, ridge, crag),
  panorama([132, 83, 58], [79, 52, 43], [49, 27, 24]),
  panorama([191, 27, 13], [100, 13, 10], [40, 8, 7]),
  panorama([172, 86, 42], [82, 49, 28], [36, 23, 18]),
];

const sectorBrightness = [15, 13, 14, 11, 13];

export function distanceLight(depth: number, shade: boolean, sector: number) {
  return shade ? Math.max(2, sectorBrightness[sector] - Math.floor(depth * 0.87)) : lightLevels - 1;
}
