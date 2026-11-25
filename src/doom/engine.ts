import {
  ceilingMaterials,
  courtyardSector,
  distanceLight,
  doorMaterials,
  episodeSkies,
  floorMaterials,
  skyHeight,
  skyWidth,
  tileSize,
  wallMaterials,
} from './remaster-materials';
import { remasterBillboards } from './remaster-sprites';

export type Point = { x: number; y: number };
export type Camera = Point & { angle: number; fov: number; z: number };
export type CameraPoint = { side: number; depth: number };
export type Sector = {
  id: number;
  floor: number;
  ceiling: number;
  material?: number;
  light?: number;
  flicker?: number;
};
export type Wall = {
  id: number;
  a: Point;
  b: Point;
  front: Sector | null;
  back: Sector | null;
  door?: number;
  solid?: boolean;
  opening?: { floor: number; ceiling: number };
  u0: number;
  u1: number;
};
export type BspNode = {
  id: number;
  partition: Wall;
  walls: Wall[];
  front: BspNode | null;
  back: BspNode | null;
};
export type World = {
  walls: Wall[];
  bsp: BspNode;
  width: number;
  height: number;
  sectors: Sector[];
  sectorAt: (x: number, y: number) => Sector | null;
  spawn: Point;
  enemies: Point[];
  exit: Point;
  doors: Wall[];
  sky?: number;
};
export type Sprite = Point & {
  z: number;
  kind: 'enemy' | 'exit' | 'pickup';
  width?: number;
  height?: number;
  fullbright?: boolean;
  art?: { pixels: Uint32Array; width: number; height: number };
};
export type RenderOptions = {
  mode?: 'naive' | 'backface' | 'frustum' | 'bsp';
  style?: 'wireframe' | 'flat' | 'textured';
  shade?: boolean;
  affineWalls?: boolean;
  planes?: boolean;
  sprites?: Sprite[];
  doors?: ReadonlyMap<number, number>;
  time?: number;
  selectedWall?: number;
};
export type RenderStats = {
  tested: number;
  rejected: number;
  projected: number;
  columns: number;
  visibilityMs: number;
  frameMs: number;
  visible: number[];
  traversal: number[];
  visibleAfterNode: number[];
  testedIds: number[];
  rejectedIds: number[];
  projectedIds: number[];
};

const EPSILON = 1e-6;
// Clipped and BSP-split walls can round the same coordinate to either side of a texel boundary.
const TEXEL_EPSILON = 1e-9;
export const NEAR = 0.04;

export function distanceToWall(point: Point, wall: Wall, x = point.x, y = point.y) {
  const dx = wall.b.x - wall.a.x;
  const dy = wall.b.y - wall.a.y;
  const fraction = Math.max(
    0,
    Math.min(1, ((x - wall.a.x) * dx + (y - wall.a.y) * dy) / (dx * dx + dy * dy)),
  );
  return Math.hypot(x - (wall.a.x + dx * fraction), y - (wall.a.y + dy * fraction));
}

export function portalFloor(wall: Wall) {
  return Math.max(
    wall.front?.floor ?? -Infinity,
    wall.back?.floor ?? -Infinity,
    wall.opening?.floor ?? -Infinity,
  );
}

export function portalCeiling(wall: Wall, progress = 1) {
  const floor = portalFloor(wall);
  if (wall.solid || !wall.front || !wall.back) return floor;
  const ceiling = Math.min(
    wall.front.ceiling,
    wall.back.ceiling,
    wall.opening?.ceiling ?? Infinity,
  );
  return floor + Math.max(0, ceiling - floor) * progress;
}

export function sideOf(wall: Wall, point: Point) {
  return (
    (wall.b.x - wall.a.x) * (point.y - wall.a.y) - (wall.b.y - wall.a.y) * (point.x - wall.a.x)
  );
}

export function buildBsp(walls: Wall[], preferredRoot?: Wall): BspNode {
  let nextId = 0;

  function partitionWalls(segments: Wall[], preferred?: Wall): BspNode {
    let partition = preferred ?? segments[0];
    if (!preferred) {
      let bestScore = Infinity;
      const stride = Math.max(1, Math.floor(segments.length / 9));
      for (let index = 0; index < segments.length; index += stride) {
        const candidate = segments[index];
        let front = 0;
        let back = 0;
        let split = 0;
        for (const segment of segments) {
          const a = sideOf(candidate, segment.a);
          const b = sideOf(candidate, segment.b);
          const ahead = Math.max(a, b) > EPSILON;
          const behind = Math.min(a, b) < -EPSILON;
          front += Number(ahead);
          back += Number(behind);
          split += Number(ahead && behind);
        }
        const score = Math.abs(front - back) + 4 * split;
        if (score < bestScore) {
          bestScore = score;
          partition = candidate;
        }
      }
    }

    const id = nextId++;
    const front: Wall[] = [];
    const back: Wall[] = [];
    const coplanar: Wall[] = [];
    for (const segment of segments) {
      const a = sideOf(partition, segment.a);
      const b = sideOf(partition, segment.b);
      const ahead = Math.max(a, b) > EPSILON;
      const behind = Math.min(a, b) < -EPSILON;
      if (ahead && behind) {
        const t = a / (a - b);
        const point = {
          x: segment.a.x + (segment.b.x - segment.a.x) * t,
          y: segment.a.y + (segment.b.y - segment.a.y) * t,
        };
        const u = segment.u0 + (segment.u1 - segment.u0) * t;
        const first = { ...segment, b: point, u1: u };
        const second = { ...segment, a: point, u0: u };
        front.push(a > 0 ? first : second);
        back.push(a > 0 ? second : first);
      } else if (ahead) front.push(segment);
      else if (behind) back.push(segment);
      else coplanar.push(segment);
    }

    return {
      id,
      partition,
      walls: coplanar,
      front: front.length ? partitionWalls(front) : null,
      back: back.length ? partitionWalls(back) : null,
    };
  }

  if (walls.length === 0) throw new Error('A BSP tree needs at least one segment');
  return partitionWalls(walls, preferredRoot);
}

function visitBsp(node: BspNode | null, point: Point, visit: (node: BspNode) => boolean): boolean {
  if (!node) return true;
  const front = sideOf(node.partition, point) >= 0;
  const near = front ? node.front : node.back;
  const far = front ? node.back : node.front;
  return visitBsp(near, point, visit) && visit(node) && visitBsp(far, point, visit);
}

export function traceBsp(root: BspNode, point: Point): BspNode[] {
  const traversal: BspNode[] = [];
  visitBsp(root, point, (node) => {
    traversal.push(node);
    return true;
  });
  return traversal;
}

export function toCamera(point: Point, camera: Camera): CameraPoint {
  const dx = point.x - camera.x;
  const dy = point.y - camera.y;
  const cos = Math.cos(camera.angle);
  const sin = Math.sin(camera.angle);
  return { side: -dx * sin + dy * cos, depth: dx * cos + dy * sin };
}

type ClippedWall = { a: CameraPoint; b: CameraPoint; u0: number; u1: number };

export function clipWall(wall: Wall, camera: Camera, frustum = true): ClippedWall | null {
  const a = toCamera(wall.a, camera);
  const b = toCamera(wall.b, camera);
  let from = 0;
  let to = 1;
  function clip(start: number, end: number) {
    if (start < 0 && end < 0) return false;
    if (start < 0) from = Math.max(from, start / (start - end));
    if (end < 0) to = Math.min(to, start / (start - end));
    return from < to;
  }

  if (!clip(a.depth - NEAR, b.depth - NEAR)) return null;
  if (frustum) {
    const tangent = Math.tan(camera.fov / 2);
    if (!clip(a.depth * tangent + a.side, b.depth * tangent + b.side)) return null;
    if (!clip(a.depth * tangent - a.side, b.depth * tangent - b.side)) return null;
  }
  return {
    a: { side: a.side + (b.side - a.side) * from, depth: a.depth + (b.depth - a.depth) * from },
    b: { side: a.side + (b.side - a.side) * to, depth: a.depth + (b.depth - a.depth) * to },
    u0: wall.u0 + (wall.u1 - wall.u0) * from,
    u1: wall.u0 + (wall.u1 - wall.u0) * to,
  };
}

export function focalLength(width: number, fov: number) {
  return width / (2 * Math.tan(fov / 2));
}

export function project(
  point: CameraPoint,
  z: number,
  camera: Camera,
  width: number,
  height: number,
): Point {
  const scale = focalLength(width, camera.fov) / point.depth;
  return { x: width / 2 + point.side * scale, y: height / 2 - (z - camera.z) * scale };
}

export function makeWorld(detail = 1, variant = 0): World {
  const width = 24;
  const height = 20;
  const sectors: Sector[] = [
    { id: 0, floor: 0, ceiling: 1.62 },
    { id: 1, floor: 0.14, ceiling: 1.28 },
    { id: 2, floor: 0.3, ceiling: 2.1 },
    { id: 3, floor: 0.16, ceiling: 1.38 },
    { id: 4, floor: 0, ceiling: 1.79 },
    { id: 5, floor: 0.14, ceiling: 1.38, material: 3, light: 11, flicker: 4 },
    { id: 6, floor: 0.1, ceiling: 2.1, material: 3, light: 8 },
    { id: 7, floor: 0.56, ceiling: 1.79, material: 1, light: 12 },
    { id: 8, floor: 0, ceiling: 1.79, material: 3, light: 10, flicker: 5 },
    { id: 9, floor: 0.21, ceiling: 1.79, material: 4, light: 8 },
  ];
  const cells = new Int8Array(width * height).fill(-1);
  function room(left: number, top: number, right: number, bottom: number, sector: number) {
    for (let y = top; y < bottom; y++) cells.fill(sector, y * width + left, y * width + right);
  }
  room(1, 2, 7, 8, 0);
  room(2, 1, 5, 2, 0);
  room(7, 4, 13, 5, 1);
  room(9, 3, 12, 4, 1);
  room(13, 2, 22, 10, 2);
  room(19, 1, 21, 2, 2);
  room(16, 10, 17, 13, 3);
  room(11, 13, 22, 18, 4);
  room(15, 14, 16, 16, -1);
  room(19, 6, 20, 7, -1);
  room(7, 2, 9, 4, 5);
  room(20, 7, 22, 9, 6);
  room(20, 15, 21, 16, 7);
  room(21, 15, 23, 17, 9);

  if (variant) {
    // Vary the relay layout by episode and map while retaining connected objective rooms.
    const episode = Math.floor(variant / 9);
    const map = variant % 9;
    room(2 + episode, 8, 4 + episode, 9 + (map % 2), 0);
    room(13 + (map % 3), 2, 14 + (map % 3), 3, -1);
    room(20, 10, 22, 11 + (map % 3), 2);
    room(11, 17 - (map % 3), 12, 18 - (map % 3), -1);
    if (map >= 6) room(1, 1, 2, 2, 0);
    sectors[2].light = 14 - episode * 2;
    sectors[0].material = episode < 2 ? 0 : 4;
  }
  const crusher = { x: 11, y: 15 };
  const newCrusherWall = cells[crusher.y * width + crusher.x] === -1;
  room(crusher.x, crusher.y, crusher.x + 1, crusher.y + 1, 8);

  function sectorAt(x: number, y: number): Sector | null {
    const column = Math.floor(x);
    const row = Math.floor(y);
    if (column < 0 || row < 0 || column >= width || row >= height) return null;
    return sectors[cells[row * width + column]] ?? null;
  }

  const walls: Wall[] = [];
  const doors: Wall[] = [];
  const subdivisions = Math.max(1, Math.min(8, Math.floor(detail)));
  type Boundary = Pick<Wall, 'door' | 'solid' | 'opening'>;
  const west: Record<number, Boundary> = {
    [2 * width + 7]: { solid: true },
    [3 * width + 7]: { opening: { floor: 0.42, ceiling: 0.94 } },
    [3 * width + 9]: { solid: true },
    [4 * width + 7]: { door: 1 },
  };
  const north: Record<number, Boundary> = {
    [4 * width + 7]: { solid: true },
    [13 * width + 16]: { door: 2 },
  };
  function addWall(
    a: Point,
    b: Point,
    front: Sector | null,
    back: Sector | null,
    geometry?: Boundary,
  ) {
    if (front === back) return;
    const count = geometry?.door ? 1 : subdivisions;
    for (let index = 0; index < count; index++) {
      const u0 = index / count;
      const u1 = (index + 1) / count;
      const wall = {
        id: walls.length,
        a: { x: a.x + (b.x - a.x) * u0, y: a.y + (b.y - a.y) * u0 },
        b: { x: a.x + (b.x - a.x) * u1, y: a.y + (b.y - a.y) * u1 },
        front,
        back,
        ...geometry,
        u0,
        u1,
      };
      walls.push(wall);
      if (wall.door) doors.push(wall);
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const here = sectorAt(x, y);
      const index = y * width + x;
      if (!newCrusherWall || x !== crusher.x || y !== crusher.y)
        addWall({ x, y }, { x, y: y + 1 }, sectorAt(x - 1, y), here, west[index]);
      addWall({ x, y }, { x: x + 1, y }, here, sectorAt(x, y - 1), north[index]);
    }
  }
  const divider: Wall = {
    id: walls.length,
    a: { x: 16.4, y: 7.2 },
    b: { x: 18.7, y: 8.7 },
    front: sectors[2],
    back: sectors[2],
    solid: true,
    u0: 0,
    u1: 2.75,
  };
  walls.push(divider);
  // Append the new boundary so saved automap wall IDs still point to the same positions.
  if (newCrusherWall) addWall(crusher, { x: crusher.x, y: crusher.y + 1 }, null, sectors[8]);
  return {
    walls,
    bsp: buildBsp(walls, divider),
    width,
    height,
    sectors,
    sectorAt,
    spawn: { x: 3.5, y: 4.5 },
    enemies: [
      { x: 17.5, y: 4.5 },
      { x: 18.5, y: 15.5 },
    ],
    exit: { x: 12.5, y: 16.5 },
    doors,
    sky: Math.floor(variant / 9),
  };
}

export const world = makeWorld();

type RGB = readonly [number, number, number];

function color([red, green, blue]: RGB, light = 15): number {
  const factor = 0.24 + (light / 15) * 0.76;
  return 0xff000000 | ((blue * factor) << 16) | ((green * factor) << 8) | (red * factor);
}

function lightAt(depth: number, shade: boolean, sector: Sector | null, time: number) {
  if (!shade) return 15;
  const base = sector?.light;
  const phase = Math.floor(time * 8) & 7;
  const dim = 0b10110010 & (1 << phase) ? (sector?.flicker ?? 0) : 0;
  const material = sector?.material ?? sector?.id ?? 0;
  const light =
    base === undefined
      ? distanceLight(depth, true, wallMaterials[material] ? material : 0)
      : base - Math.floor(depth * 0.87);
  return Math.max(2, Math.min(15, light - dim));
}

const accent = color([255, 106, 67]);
const wire = color([193, 235, 211]);
export class Renderer {
  private context: CanvasRenderingContext2D;
  private frame?: ImageData;
  private pixels = new Uint32Array(0);
  private depth = new Float32Array(0);
  private closed = new Uint8Array(0);
  private skyColumns = new Uint16Array(0);
  private floorHeights: number[] = [];
  private ceilingHeights: number[] = [];

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D is unavailable');
    this.context = context;
  }

  draw(map: World, camera: Camera, options: RenderOptions = {}): RenderStats {
    const started = performance.now();
    const { width, height } = this.context.canvas;
    if (!this.frame || this.frame.width !== width || this.frame.height !== height) {
      this.frame = this.context.createImageData(width, height);
      this.pixels = new Uint32Array(this.frame.data.buffer);
      this.depth = new Float32Array(width * height);
      this.closed = new Uint8Array(width);
      this.skyColumns = new Uint16Array(width);
    }
    const pixels = this.pixels;
    const depthBuffer = this.depth;
    const closed = this.closed;
    const mode = options.mode ?? 'bsp';
    const style = options.style ?? 'textured';
    const shade = options.shade ?? true;
    const time = options.time ?? 0;
    const skyPixels = episodeSkies[map.sky ?? 0];
    const planes = options.planes ?? true;
    const focal = focalLength(width, camera.fov);
    const centerX = width / 2;
    const horizon = height / 2;
    const sin = Math.sin(camera.angle);
    const cos = Math.cos(camera.angle);
    const stats: RenderStats = {
      tested: 0,
      rejected: 0,
      projected: 0,
      columns: 0,
      visibilityMs: 0,
      frameMs: 0,
      visible: [],
      traversal: [],
      visibleAfterNode: [],
      testedIds: [],
      rejectedIds: [],
      projectedIds: [],
    };

    pixels.fill(color([17, 20, 24]));
    depthBuffer.fill(Infinity);
    closed.fill(0);
    if (planes) {
      const { floorHeights, ceilingHeights } = this;
      floorHeights.length = 0;
      ceilingHeights.length = 0;
      for (const sector of map.sectors) {
        if (!floorHeights.includes(sector.floor)) floorHeights.push(sector.floor);
        if (!ceilingHeights.includes(sector.ceiling)) ceilingHeights.push(sector.ceiling);
      }
      if (style === 'textured') {
        for (let x = 0; x < width; x++) {
          const angle = camera.angle + Math.atan((x + 0.5 - centerX) / focal);
          this.skyColumns[x] = Math.floor((angle * skyWidth) / (2 * Math.PI)) & (skyWidth - 1);
        }
      }
      for (let y = 0; y < height; y++) {
        const upper = y + 0.5 < horizon;
        const elevation = (horizon - y - 0.5) / focal;
        const materials = upper ? ceilingMaterials : floorMaterials;
        const skyRow = Math.floor((y * skyHeight) / horizon) * skyWidth;
        for (const planeHeight of upper ? ceilingHeights : floorHeights) {
          const depth = (planeHeight - camera.z) / elevation;
          if (depth < NEAR || depth > 48) continue;
          const step = depth / focal;
          const offset = (0.5 - centerX) * step;
          let worldX = camera.x + cos * depth - sin * offset;
          let worldY = camera.y + sin * depth + cos * offset;
          const dx = -sin * step;
          const dy = cos * step;
          let previousSector: Sector | null = null;
          let surface = materials[0];
          let light = 15;
          let lightOffset = 0;
          for (let x = 0, i = y * width; x < width; x++, i++, worldX += dx, worldY += dy) {
            if (depth >= depthBuffer[i]) continue;
            const sector = map.sectorAt(worldX, worldY);
            if (!sector || (upper ? sector.ceiling : sector.floor) !== planeHeight) continue;
            depthBuffer[i] = depth;
            if (sector !== previousSector) {
              previousSector = sector;
              surface = materials[sector.material ?? sector.id] ?? materials[0];
              light = lightAt(depth, shade, sector, time);
              lightOffset = light * tileSize * tileSize;
            }
            if (style === 'textured') {
              if (upper && sector.id === courtyardSector)
                pixels[i] = skyPixels[skyRow + this.skyColumns[x]];
              else {
                const tileX = Math.floor(worldX * tileSize) & (tileSize - 1);
                const tileY = Math.floor(worldY * tileSize) & (tileSize - 1);
                pixels[i] = surface.texture[lightOffset + tileY * tileSize + tileX];
              }
            } else pixels[i] = surface.flat[light];
          }
        }
      }
    }

    let closedColumns = 0;
    function drawWall(wall: Wall) {
      const visibilityStart = performance.now();
      stats.tested++;
      stats.testedIds.push(wall.id);
      const front = sideOf(wall, camera) >= 0;
      const near = front ? wall.front : wall.back;
      const far = front ? wall.back : wall.front;
      const sector = near ?? far;
      const segment =
        sector && (near || mode === 'naive')
          ? clipWall(wall, camera, mode === 'frustum' || mode === 'bsp')
          : null;
      if (!segment || !sector) {
        stats.rejected++;
        stats.rejectedIds.push(wall.id);
        stats.visibilityMs += performance.now() - visibilityStart;
        return;
      }

      let left = segment.a;
      let right = segment.b;
      let u0 = segment.u0;
      let u1 = segment.u1;
      let x0 = centerX + (left.side * focal) / left.depth;
      let x1 = centerX + (right.side * focal) / right.depth;
      if (x1 < x0) {
        [left, right] = [right, left];
        [u0, u1] = [u1, u0];
        [x0, x1] = [x1, x0];
      }
      const start = Math.max(0, Math.ceil(x0 - 0.5));
      const end = Math.min(width, Math.ceil(x1 - 0.5));
      if (mode === 'bsp') {
        let open = start;
        while (open < end && closed[open]) open++;
        if (open >= end) {
          stats.rejected++;
          stats.rejectedIds.push(wall.id);
          stats.visibilityMs += performance.now() - visibilityStart;
          return;
        }
      }
      stats.projected++;
      stats.projectedIds.push(wall.id);
      stats.visibilityMs += performance.now() - visibilityStart;
      if (start >= end || x1 - x0 < EPSILON) return;

      const neighbor = near ? far : null;
      const openness = wall.door ? (options.doors?.get(wall.door) ?? 0) : 1;
      const openingFloor = portalFloor(wall);
      const openingCeiling = portalCeiling(wall);
      const doorBottom = portalCeiling(wall, openness);
      const solid = !neighbor || openingCeiling <= openingFloor;
      const closedWall = solid || doorBottom <= openingFloor;
      const surface = wallMaterials[sector.material ?? sector.id] ?? wallMaterials[0];
      const d0 = 1 / left.depth;
      const d1 = 1 / right.depth;
      const widthInverse = 1 / (x1 - x0);
      const selected = wall.id === options.selectedWall;
      let wrote = false;

      for (let x = start; x < end; x++) {
        if (mode === 'bsp' && closed[x]) continue;
        const t = (x + 0.5 - x0) * widthInverse;
        const inverseDepth = d0 + (d1 - d0) * t;
        const depth = 1 / inverseDepth;
        const u = options.affineWalls
          ? u0 + t * (u1 - u0)
          : ((1 - t) * u0 * d0 + t * u1 * d1) * depth;
        const scale = focal * inverseDepth;
        const textureX = Math.floor(u * tileSize + TEXEL_EPSILON) & (tileSize - 1);
        const light = lightAt(depth, shade, sector, time);
        const lightOffset = light * tileSize * tileSize;
        let drewColumn = false;

        for (let band = 0; band < 3; band++) {
          if (solid && band !== 0) break;
          if (band === 2 && openness >= 1) break;
          const bottom =
            solid || band === 0 ? sector.floor : band === 1 ? openingCeiling : doorBottom;
          const top =
            solid || band === 1 ? sector.ceiling : band === 0 ? openingFloor : openingCeiling;
          if (top <= bottom) continue;
          const material = band === 2 ? doorMaterials[wall.door === 2 ? 1 : 0] : surface;
          const y0 = horizon - (top - camera.z) * scale;
          const y1 = horizon - (bottom - camera.z) * scale;
          const low = Math.max(0, Math.ceil(y0 - 0.5));
          const high = Math.min(height, Math.ceil(y1 - 0.5));
          let v = camera.z - (low + 0.5 - horizon) / scale - bottom;
          for (let y = low, i = low * width + x; y < high; y++, i += width, v -= 1 / scale) {
            if (depth >= depthBuffer[i]) continue;
            depthBuffer[i] = depth;
            drewColumn = true;
            const edge = x + 1 >= x1 || x - 1 <= x0 || y + 1 >= y1 || y - 1 <= y0;
            if (selected && edge) pixels[i] = accent;
            else if (style === 'wireframe') {
              if (edge) pixels[i] = wire;
            } else if (style === 'flat') pixels[i] = material.flat[light];
            else {
              const textureY =
                (-Math.floor(v * tileSize + TEXEL_EPSILON) & (tileSize - 1)) * tileSize;
              pixels[i] = material.texture[lightOffset + textureY + textureX];
            }
          }
        }
        if (drewColumn) {
          wrote = true;
          stats.columns++;
        }
        if (mode === 'bsp' && planes && closedWall) {
          closed[x] = 1;
          closedColumns++;
        }
      }
      if (wrote) stats.visible.push(wall.id);
    }

    if (mode === 'bsp') {
      visitBsp(map.bsp, camera, (node) => {
        stats.traversal.push(node.id);
        for (const wall of node.walls) drawWall(wall);
        stats.visibleAfterNode.push(stats.visible.length);
        return closedColumns < width;
      });
    } else {
      for (const wall of map.walls) drawWall(wall);
    }

    for (const sprite of options.sprites ?? []) {
      const dx = sprite.x - camera.x;
      const dy = sprite.y - camera.y;
      const depth = dx * cos + dy * sin;
      if (depth < NEAR) continue;
      const side = -dx * sin + dy * cos;
      const scale = focal / depth;
      const w = sprite.width ?? (sprite.kind === 'enemy' ? 0.56 : 0.49);
      const h = sprite.height ?? (sprite.kind === 'enemy' ? 0.86 : 0.76);
      const left = centerX + (side - w / 2) * scale;
      const right = left + w * scale;
      const bottom = horizon - (sprite.z - camera.z) * scale;
      const top = bottom - h * scale;
      const light =
        sprite.fullbright || sprite.kind === 'exit'
          ? 15
          : lightAt(depth, shade, map.sectorAt(sprite.x, sprite.y), time);
      const gain = 0.19 + (light / 15) * 0.81;
      const texture = sprite.art?.pixels ?? remasterBillboards[sprite.kind];
      const textureWidth = sprite.art?.width ?? 32;
      const textureHeight = sprite.art?.height ?? 48;
      for (
        let y = Math.max(0, Math.ceil(top - 0.5));
        y < Math.min(height, Math.ceil(bottom - 0.5));
        y++
      ) {
        const ty = Math.floor(((y + 0.5 - top) / (bottom - top)) * textureHeight) * textureWidth;
        for (
          let x = Math.max(0, Math.ceil(left - 0.5));
          x < Math.min(width, Math.ceil(right - 0.5));
          x++
        ) {
          const i = y * width + x;
          if (depth >= depthBuffer[i]) continue;
          const pixel =
            texture[ty + Math.floor(((x + 0.5 - left) / (right - left)) * textureWidth)];
          if (pixel) {
            pixels[i] =
              light === 15
                ? pixel
                : 0xff000000 |
                  ((((pixel >>> 16) & 255) * gain) << 16) |
                  ((((pixel >>> 8) & 255) * gain) << 8) |
                  ((pixel & 255) * gain);
            depthBuffer[i] = depth;
          }
        }
      }
    }

    this.context.putImageData(this.frame, 0, 0);
    stats.frameMs = performance.now() - started;
    return stats;
  }
}
