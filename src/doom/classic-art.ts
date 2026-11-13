export type MonsterKind =
  | 'zombieman'
  | 'shotgun-guy'
  | 'imp'
  | 'pinky'
  | 'spectre'
  | 'lost-soul'
  | 'cacodemon'
  | 'baron'
  | 'cyberdemon'
  | 'spider-mastermind';
export type MonsterState = 'idle' | 'chase' | 'melee' | 'ranged' | 'pain' | 'death' | 'corpse';

type Bitmap = { pixels: Uint32Array; width: number; height: number };
type Point = readonly [number, number];
type Ramp = readonly number[];

// Source colors are RGB. Canvas ImageData is written through a little-endian Uint32Array.
function rgba(rgb: number) {
  return (0xff000000 | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >>> 16)) >>> 0;
}

function ramp(...colors: number[]) {
  return colors.map(rgba);
}

const iron = ramp(0x191919, 0x282a28, 0x404443, 0x62645d, 0x9b9e95);
const olive = ramp(0x181a12, 0x303023, 0x494a31, 0x626342, 0x82825d);
const brown = ramp(0x21150e, 0x38241a, 0x62412a, 0x895e3d, 0xb18d62);
const skin = ramp(0x391a16, 0x664033, 0x95604b, 0xbd896a, 0xdca98b);
const pink = ramp(0x290c16, 0x541423, 0x913448, 0xc05c70, 0xdf8f9e);
const brain = ramp(0x302021, 0x573940, 0x825e5b, 0xac8481, 0xc49a8b);
const blood = ramp(0x230609, 0x500811, 0x89121a, 0xc31f20, 0xe74b2d);
const bone = ramp(0x2b2520, 0x51473c, 0x81775f, 0xb4a689, 0xe1d2ad);
const gold = ramp(0x2b1705, 0x603311, 0xa36117, 0xe19b32, 0xffd47b);
const green = ramp(0x112318, 0x174323, 0x2d762e, 0x68a744, 0xb2e36c);
const blue = ramp(0x0e1029, 0x20275d, 0x303da0, 0x525add, 0xa1adff);
const flame = ramp(0x52090d, 0x992018, 0xe44f20, 0xff9a35, 0xffecb0);

class PixelArt implements Bitmap {
  pixels: Uint32Array;
  readonly width: number;
  readonly height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint32Array(width * height);
  }

  dot(x: number, y: number, color: number) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
      this.pixels[y * this.width + x] = color;
    }
  }

  box(x: number, y: number, w: number, h: number, paint: Ramp) {
    this.polygon(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      paint,
    );
  }

  oval(cx: number, cy: number, rx: number, ry: number, paint: Ramp) {
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
        const u = (x - cx) / rx;
        const v = (y - cy) / ry;
        const d = u * u + v * v;
        if (d > 1) continue;
        const light = 3 - 1.15 * u - 0.95 * v - 1.3 * d;
        this.dot(x, y, paint[d > 0.83 ? 0 : this.shade(light, x, y)]);
      }
    }
  }

  polygon(points: readonly Point[], paint: Ramp) {
    let left = Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    let right = -Infinity;
    for (const [x, y] of points) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    for (let y = Math.ceil(top); y < bottom; y++) {
      const scan = y + 0.5;
      const edges: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        if (ay > scan !== by > scan) edges.push(ax + ((scan - ay) * (bx - ax)) / (by - ay));
      }
      edges.sort((a, b) => a - b);
      for (let i = 0; i < edges.length; i += 2) {
        const start = Math.ceil(edges[i] - 0.5);
        const end = Math.ceil(edges[i + 1] - 0.5);
        for (let x = start; x < end; x++) {
          const tone = 3.6 - (1.7 * (x - left)) / (right - left) - (y - top) / (bottom - top);
          const edge = x === start || x === end - 1 || y === Math.ceil(top) || y + 1 >= bottom;
          this.dot(x, y, paint[edge ? 0 : this.shade(tone, x, y)]);
        }
      }
    }
  }

  limb(ax: number, ay: number, bx: number, by: number, radius: number, paint: Ramp) {
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const dx = ((by - ay) * radius) / length;
    const dy = ((ax - bx) * radius) / length;
    this.polygon(
      [
        [ax - dx, ay - dy],
        [ax + dx, ay + dy],
        [bx + dx * 0.8, by + dy * 0.8],
        [bx - dx * 0.8, by - dy * 0.8],
      ],
      paint,
    );
    this.oval(bx, by, radius * 0.8, radius * 0.8, paint);
  }

  private shade(value: number, x: number, y: number) {
    const grain = ((x * 19 + y * 13 + x * y * 3) & 7) / 8;
    return Math.max(0, Math.min(4, Math.floor(value + grain)));
  }
}

const cycle = { idle: 2, chase: 4, melee: 3, ranged: 3, pain: 2, death: 4, corpse: 1 };
const walk = [-1, 0, 1, 0];
const lifts = [0, -2, 0, -1];
const monsterCache: Partial<Record<MonsterKind, Partial<Record<MonsterState, Bitmap[]>>>> = {};

export function monsterArt(
  kind: MonsterKind,
  state: MonsterState,
  frame: number,
  rotation: number,
): Bitmap {
  const phase = Math.abs(Math.trunc(frame)) % cycle[state];
  const angle = ((Math.round(rotation) % 8) + 8) % 8;
  const states = (monsterCache[kind] ??= {});
  const frames = (states[state] ??= []);
  const index = phase * 8 + angle;
  const cached = frames[index];
  if (cached) return cached;

  const art = new PixelArt(44, 48);
  const facing = Math.min(angle, 8 - angle);
  const stride = state === 'chase' ? walk[phase] : 0;
  const bob =
    state === 'chase' ? lifts[phase] : state === 'pain' ? 1 + phase : state === 'idle' ? phase : 0;
  const attacking = state === 'ranged' || state === 'melee';
  const extended = attacking && phase > 0;

  if (state === 'corpse' || (state === 'death' && phase > 1)) {
    drawCorpse(art, kind, state === 'corpse' ? 0 : 4 - phase);
  } else {
    if (kind === 'cacodemon' || kind === 'lost-soul') {
      drawFlyer(art, kind === 'lost-soul', facing, stride, bob, attacking, phase);
    } else if (kind === 'spider-mastermind') {
      drawSpider(art, facing, stride, bob, extended);
    } else {
      drawWalker(art, kind, facing, stride, bob, attacking, extended, phase);
    }
    if (state === 'pain' || state === 'death') {
      art.oval(20 + phase * 2, 20 + phase * 2, 3, 2, blood);
      art.dot(16 + phase * 3, 16, blood[3]);
      art.dot(25 - phase * 2, 25, blood[2]);
    }
    if (state === 'death' && phase === 1) {
      const row = art.width * 17;
      art.pixels.copyWithin(row, 0, art.pixels.length - row);
      art.pixels.fill(0, 0, row);
    }
  }

  if (angle > 4) {
    for (let y = 0; y < art.height; y++) {
      const row = art.pixels.subarray(y * art.width, (y + 1) * art.width);
      row.reverse();
    }
  }
  const bitmap = kind === 'spectre' ? spectreArt(art) : art;
  frames[index] = bitmap;
  return bitmap;
}

function spectreArt(art: PixelArt) {
  for (let y = 0; y < art.height; y++) {
    for (let x = 0; x < art.width; x++) {
      const index = y * art.width + x;
      if (!art.pixels[index]) continue;
      art.pixels[index] = (x * 3 + y * 5) % 7 < 3 ? iron[(x + y) & 1] : 0;
    }
  }
  return art;
}

function drawCorpse(art: PixelArt, kind: MonsterKind, lift: number) {
  const flesh = kind === 'pinky' || kind === 'spectre' ? pink : kind === 'imp' ? brown : blood;
  if (kind === 'spider-mastermind') {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        art.limb(21 + side * 7, 41 - lift, 21 + side * (10 + i * 3), 45 - i * 2, 2, iron);
      }
    }
    art.oval(21, 43 - lift, 13, 4, brain);
    art.oval(24, 43 - lift, 8, 3, blood);
    return;
  }
  if (kind === 'lost-soul' || kind === 'cacodemon') {
    art.oval(22, 45, 15, 2, kind === 'lost-soul' ? iron : blue);
    art.oval(22, 43 - lift, 13, 4, kind === 'lost-soul' ? bone : blood);
    art.oval(24, 43 - lift, 6, 3, kind === 'lost-soul' ? iron : blue);
    art.dot(16, 41 - lift, bone[3]);
    return;
  }
  art.oval(22, 45, 18, 2, blood);
  art.limb(12, 43 - lift, 6, 44, 2.5, kind === 'zombieman' ? olive : flesh);
  art.limb(27, 42 - lift, 35, 44, 3, kind === 'cyberdemon' ? iron : flesh);
  art.oval(22, 41 - lift, 13, 5, flesh);
  art.oval(19, 41 - lift, 6, 3, blood);
  art.oval(31, 41 - lift, 5, 3, flesh);
  art.dot(23, 40 - lift, bone[3]);
  art.dot(12, 45, blood[3]);
}

function drawWalker(
  art: PixelArt,
  kind: MonsterKind,
  facing: number,
  stride: number,
  bob: number,
  attacking: boolean,
  extended: boolean,
  phase: number,
) {
  const human = kind === 'zombieman' || kind === 'shotgun-guy';
  const pinky = kind === 'pinky' || kind === 'spectre';
  const cyber = kind === 'cyberdemon';
  const baron = kind === 'baron';
  const horned = cyber || baron;
  const flesh = human ? skin : pinky ? pink : horned ? blood : brown;
  const torso = human ? (kind === 'zombieman' ? olive : iron) : flesh;
  const legs = human ? (kind === 'zombieman' ? olive : brown) : horned ? brown : flesh;
  const profile = facing === 2;
  const rear = facing >= 3;
  const shoulder = (pinky ? 12 : horned ? 11 : human ? 8 : 9) - Number(profile) * 4;
  const c = 21;
  const headX = c + (profile ? 5 : facing === 1 ? 3 : facing === 3 ? 2 : 0);
  const headY = (pinky ? 17 : cyber ? 11 : 10) + bob;
  const shoulderY = (pinky ? 16 : 20) + bob;
  const hipsY = pinky ? 32 : 31;
  const hips = (pinky ? 7 : 5) - Number(profile) * 2;
  const left = c - hips;
  const right = c + hips;
  const step = stride * (profile ? 6 : facing === 0 || facing === 4 ? 2 : 4);
  const leftFootY = 44 - Math.max(0, stride) * 5;
  const rightFootY = 44 - Math.max(0, -stride) * 5;
  art.limb(left, hipsY, left + step - 1, leftFootY, pinky ? 4.5 : 3.5, legs);
  art.limb(right, hipsY, right - step + 1, rightFootY, pinky ? 4.5 : 3.5, cyber ? iron : legs);
  art.oval(left + step - 2, leftFootY, 4, 2, horned ? iron : legs);
  art.oval(right - step + 2, rightFootY, 4, 2, horned ? iron : legs);

  if (!profile) {
    art.limb(c - shoulder, shoulderY, c - shoulder - 2 - stride, shoulderY + 11, 3.5, flesh);
  }
  art.polygon(
    [
      [c - shoulder + 1, shoulderY - 3],
      [c + shoulder - 1, shoulderY - 3],
      [c + shoulder + 1, shoulderY + 3],
      [c + hips + 2, hipsY + 3],
      [c - hips - 2, hipsY + 3],
      [c - shoulder - 1, shoulderY + 3],
    ],
    torso,
  );
  if (human) {
    art.limb(headX, headY + 3, c, shoulderY - 1, 3.5, skin);
    art.box(c - hips - 2, 29 + bob, (hips + 2) * 2, 3, iron);
    art.box(c - 4, 22 + bob, 8, 4, rear ? brown : torso);
    if (!rear) art.dot(c - 3, 23 + bob, blood[3]);
  } else {
    if (!pinky) art.limb(headX, headY + 4, c, shoulderY - 1, 4, flesh);
    art.oval(c - 4, shoulderY + 5, 4, 5, torso);
    art.oval(c + 4, shoulderY + 5, 4, 5, torso);
    if (kind === 'imp') {
      for (const side of [-1, 1]) {
        const x = c + side * (shoulder - 1);
        art.limb(x, shoulderY + 1, x + side * 4, shoulderY - 4, 2, bone);
        art.dot(x + side * 4, shoulderY - 4, bone[4]);
      }
    }
  }

  const handX = c + shoulder + (extended && !rear ? 6 : stride * 2);
  const handY = shoulderY + (attacking && !rear ? 6 : 12) + (extended ? 0 : -stride * 2);
  art.limb(c + shoulder - 1, shoulderY, handX, handY, pinky ? 4.5 : 3.5, flesh);
  if (human || cyber) {
    const muzzleX = handX + (profile || facing === 1 ? 5 : 1);
    const muzzleY = handY - (attacking ? 4 : 0);
    art.limb(
      handX - 5,
      handY + 2,
      muzzleX,
      muzzleY,
      cyber ? 4 : kind === 'shotgun-guy' ? 2.2 : 1.6,
      iron,
    );
    if (extended && phase === 1 && !rear) spark(art, muzzleX, muzzleY, 4, flame);
  } else if (extended && phase === 1 && kind === 'imp' && !rear) {
    art.oval(handX, handY, 3, 3, flame);
  } else if (extended && phase === 1 && baron && !rear) {
    art.oval(handX, handY, 3, 3, green);
  }

  if (horned) {
    for (const side of profile ? [1] : [-1, 1]) {
      const hornX = headX + side * (cyber ? 9 : 7);
      const hornY = headY - (cyber ? 10 : 8);
      art.limb(headX + side * 4, headY - 3, hornX, hornY, 2, bone);
      art.dot(hornX, hornY - 1, bone[4]);
    }
  }
  art.oval(headX, headY, pinky ? 9 : human ? 5 : 6, pinky ? 8 : 7, flesh);
  if (human) art.oval(headX - 1, headY - 4, 4, 2.5, kind === 'zombieman' ? olive : brown);
  if (rear) return;
  const jawX = headX + Number(profile) * 3;
  const jawY = headY + (pinky ? 4 : 3);
  if (pinky) {
    art.oval(jawX, jawY + 1, 6.5, 5, pink);
    art.dot(jawX - 5, jawY + 1, bone[4]);
    art.dot(jawX + 5, jawY + 1, bone[4]);
  }
  art.oval(jawX, jawY, pinky ? 5.5 : 3.5, extended ? 3 : 2, blood);
  if (!human) {
    for (const x of [-3, 0, 3]) art.dot(jawX + x, jawY, bone[3]);
  }
  const eyes = human ? blood : gold;
  art.dot(headX + (profile ? 3 : -2), headY - 1, eyes[4]);
  if (!profile) art.dot(headX + 2, headY - 1, eyes[4]);
}

function drawFlyer(
  art: PixelArt,
  skull: boolean,
  facing: number,
  stride: number,
  bob: number,
  attacking: boolean,
  phase: number,
) {
  const c = 21;
  const y = (skull ? 24 : 25) + bob;
  const profile = facing === 2;
  const faceX = c + (profile ? 8 : facing === 1 ? 4 : 0);
  if (skull) {
    art.polygon(
      [
        [9, y + 6],
        [12 + stride * 3, y - 9],
        [15, y - 5],
        [22 + stride, y - 19],
        [24, y - 10],
        [29 + stride * 3, y - 15],
        [34, y + 3],
        [30, y + 11],
        [13, y + 12],
      ],
      flame,
    );
    art.oval(c, y + 2, 10, 10, bone);
  } else {
    art.oval(c, y, profile ? 15 : 17, 16, blood);
    for (let i = 0; i < 5; i++) {
      const x = 7 + i * 6;
      const edge = Math.abs(c - x);
      art.limb(x, y - 7 - (13 - edge) * 0.6, x - 2 + stride, y - 16 + edge * 0.4, 2.2, bone);
      art.oval(x + 2, y + 6, 3, 4, blood);
    }
  }
  if (facing >= 3) return;
  art.oval(faceX, y + (skull ? 6 : 5), skull ? 5 : 9, attacking ? 6 : 4, skull ? iron : blue);
  for (let x = -4; x <= 4; x += 2) art.dot(faceX + x, y + 5, bone[3]);
  art.oval(faceX, y - 4, skull ? 6 : 5, 3, skull ? iron : green);
  art.dot(faceX + Number(profile), y - 4, skull ? flame[4] : green[4]);
  if (skull && !profile) art.dot(faceX - 3, y - 4, flame[3]);
  if (attacking && phase === 1 && !skull) spark(art, faceX, y + 6, 6, blue);
}

function drawSpider(
  art: PixelArt,
  facing: number,
  stride: number,
  bob: number,
  attacking: boolean,
) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const foot = 21 + side * (17 + (i % 2) * stride);
      const knee = 21 + side * (15 + ((i + 1) % 2) * stride);
      art.limb(21 + side * 6, 29 + i * 2, knee, 28 + i * 3, 2, iron);
      art.limb(knee, 28 + i * 3, foot, 38 + i * 3, 2, iron);
      art.dot(foot, 38 + i * 3, iron[4]);
    }
  }
  art.oval(21, 29 + bob, 12, 8, iron);
  art.oval(21, 17 + bob, 14 - Number(facing === 2) * 2, 13, brain);
  for (let i = 0; i < 6; i++) {
    const x = 11 + i * 4;
    art.oval(x, 15 + bob - (i % 2) * 3, 3, 6, brain);
  }
  if (facing >= 3) return;
  const x = facing === 2 ? 30 : 22 + facing * 2;
  art.oval(x, 23 + bob, 7, 4, brain);
  art.dot(x - 2, 22 + bob, gold[4]);
  art.dot(x + 2, 22 + bob, gold[4]);
  art.limb(x, 28 + bob, x + facing * 2, 33 + bob, 4, iron);
  if (attacking) spark(art, x + facing * 2, 34 + bob, 5, flame);
}

function spark(art: PixelArt, x: number, y: number, radius: number, color: Ramp) {
  art.polygon(
    [
      [x - radius, y],
      [x - 2, y - 2],
      [x, y - radius],
      [x + 2, y - 2],
      [x + radius, y],
      [x + 2, y + 2],
      [x, y + radius],
      [x - 2, y + 2],
    ],
    color,
  );
  art.oval(x, y, radius / 2, radius / 2, color);
  art.dot(x, y, color[4]);
}

const objects = new Map<string, Bitmap>();

export function objectArt(kind: string): Bitmap | undefined {
  const cached = objects.get(kind);
  if (cached) return cached;
  const art = new PixelArt(24, 24);
  const key = /^(key|skull)-(red|yellow|blue)$/.exec(kind);
  if (key) {
    const color = key[2] === 'red' ? blood : key[2] === 'yellow' ? gold : blue;
    if (key[1] === 'key') {
      art.box(6, 6, 12, 16, color);
      art.box(9, 9, 7, 5, iron);
      art.dot(9, 18, gold[4]);
      art.dot(9, 20, gold[4]);
    } else {
      art.oval(12, 12, 8, 7, color);
      art.box(8, 15, 8, 7, color);
      art.oval(9, 12, 2, 2, iron);
      art.oval(15, 12, 2, 2, iron);
      art.dot(12, 16, iron[1]);
      for (let x = 9; x <= 15; x += 2) art.dot(x, 20, bone[4]);
    }
  } else if (!drawObject(art, kind)) {
    return;
  }
  objects.set(kind, art);
  return art;
}

function drawObject(art: PixelArt, kind: string) {
  switch (kind) {
    case 'health':
    case 'stimpack':
    case 'medikit':
    case 'berserk':
      art.box(
        2,
        kind === 'stimpack' ? 12 : 8,
        20,
        kind === 'stimpack' ? 10 : 14,
        kind === 'berserk' ? iron : bone,
      );
      art.box(10, 12, 4, 8, blood);
      art.box(8, 14, 8, 4, blood);
      break;
    case 'health-bonus':
    case 'supercharge':
    case 'invulnerability':
    case 'invisibility':
      art.oval(
        12,
        14,
        8,
        8,
        kind === 'health-bonus' || kind === 'supercharge'
          ? blue
          : kind === 'invulnerability'
            ? green
            : blood,
      );
      art.dot(9, 11, bone[4]);
      art.dot(13, 13, bone[3]);
      break;
    case 'armor':
    case 'armor-bonus':
    case 'mega-armor':
    case 'suit':
      art.polygon(
        [
          [4, 7],
          [9, 5],
          [12, 9],
          [15, 5],
          [20, 7],
          [19, 21],
          [5, 21],
        ],
        kind === 'armor-bonus' || kind === 'mega-armor' ? blue : green,
      );
      art.box(9, 13, 6, 4, iron);
      break;
    case 'computer-map':
    case 'light-amp':
      art.box(3, 7, 18, 14, iron);
      art.box(6, 10, 12, 7, green);
      art.limb(7, 14, 16, 11, 1.5, green);
      art.dot(19, 18, gold[4]);
      break;
    case 'barrel':
      art.box(5, 4, 14, 18, olive);
      art.box(4, 8, 16, 3, iron);
      art.box(4, 16, 16, 3, iron);
      art.oval(12, 4, 7, 2, green);
      break;
    case 'switch-off':
    case 'switch-on': {
      const active = kind === 'switch-on';
      art.box(3, 3, 18, 18, iron);
      art.box(6, 6, 12, 12, brown);
      art.limb(8, 15, 16, active ? 14 : 9, 2.5, iron);
      art.dot(7, 7, active ? green[4] : blood[4]);
      art.dot(4, 4, iron[4]);
      art.dot(19, 19, iron[3]);
      break;
    }
    case 'bullets':
    case 'shells':
    case 'rockets':
    case 'cells':
    case 'bullet-box':
    case 'shell-box':
    case 'rocket-box':
    case 'cell-pack':
    case 'backpack':
      art.box(
        3,
        kind.includes('-') ? 6 : 11,
        18,
        kind.includes('-') ? 16 : 11,
        kind === 'backpack' ? brown : olive,
      );
      art.box(5, 14, 14, 3, iron);
      for (let x = 6; x < 20; x += 4) {
        art.limb(
          x,
          18,
          x,
          12,
          1.5,
          kind.startsWith('cell') ? blue : kind.startsWith('shell') ? blood : gold,
        );
      }
      break;
    case 'rocket':
      art.limb(7, 14, 17, 9, 4, iron);
      art.oval(18, 9, 3, 3, blood);
      art.oval(5, 16, 4, 3, flame);
      break;
    case 'plasma':
    case 'bfg-ball':
    case 'fireball':
    case 'explosion':
      spark(
        art,
        12,
        12,
        kind === 'explosion' ? 11 : 8,
        kind === 'plasma' ? blue : kind === 'bfg-ball' ? green : flame,
      );
      break;
    case 'blood':
    case 'puff':
      art.oval(12, 12, 6, 5, kind === 'blood' ? blood : bone);
      art.dot(5, 9, kind === 'blood' ? blood[3] : bone[3]);
      art.dot(17, 5, kind === 'blood' ? blood[2] : bone[2]);
      art.dot(18, 17, kind === 'blood' ? blood[1] : bone[1]);
      break;
    case 'fist':
    case 'chainsaw':
    case 'pistol':
    case 'shotgun':
    case 'chaingun':
    case 'rocket-launcher':
    case 'plasma-gun':
    case 'bfg':
      if (kind === 'fist') {
        art.limb(9, 21, 12, 13, 5, skin);
        art.oval(13, 11, 6, 5, skin);
        break;
      }
      art.limb(7, 20, 9, 12, 3, kind === 'shotgun' || kind === 'chainsaw' ? brown : iron);
      art.limb(4, 14, kind === 'pistol' ? 16 : 22, 10, kind === 'bfg' ? 5 : 3, iron);
      if (kind === 'bfg' || kind === 'plasma-gun') art.box(11, 10, 8, 4, green);
      if (kind === 'chainsaw') {
        for (let x = 11; x < 22; x += 2) art.dot(x, 15 - (x - 11) / 4, bone[4]);
      }
      break;
    default:
      return false;
  }
  return true;
}
