import { sideOf, traceBsp, type BspNode, type Camera, type Point, type World } from './engine';

export const labPalette = {
  paper: '#171416',
  ink: '#f4e9d7',
  grid: '#423638',
  inactive: '#806b65',
  muted: '#bcaca4',
  teal: '#83c8b8',
  red: '#ff7867',
  amber: '#f4ba70',
};

export function surface(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = labPalette.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = '20px monospace';
  ctx.textBaseline = 'middle';
  return ctx;
}

export function line(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

export function label(
  ctx: CanvasRenderingContext2D,
  message: string,
  x: number,
  y: number,
  color = labPalette.ink,
) {
  ctx.fillStyle = color;
  ctx.fillText(message, x, y);
}

export function point(ctx: CanvasRenderingContext2D, at: Point, color: string, radius = 4) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function mapSpace(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  origin: Point = { x: 0, y: 0 },
) {
  const scale = Math.min((canvas.width - 68) / width, (canvas.height - 68) / height);
  const x = (canvas.width - width * scale) / 2;
  const y = (canvas.height - height * scale) / 2;
  return {
    scale,
    pixel: (p: Point) => ({ x: x + (p.x - origin.x) * scale, y: y + (p.y - origin.y) * scale }),
    world: (p: Point) => ({ x: origin.x + (p.x - x) / scale, y: origin.y + (p.y - y) / scale }),
  };
}

export function mapGrid(
  ctx: CanvasRenderingContext2D,
  space: ReturnType<typeof mapSpace>,
  width: number,
  height: number,
  origin: Point = { x: 0, y: 0 },
  stride = 2,
) {
  const { pixel } = space;
  const maxX = origin.x + width;
  const maxY = origin.y + height;
  for (let x = origin.x; x <= maxX; x += stride) {
    const top = pixel({ x, y: origin.y });
    const bottom = pixel({ x, y: maxY });
    line(ctx, top, bottom, labPalette.grid);
    if (x % (2 * stride) === 0) {
      const tick = String(x);
      label(ctx, tick, bottom.x - ctx.measureText(tick).width / 2, bottom.y + 15, labPalette.muted);
    }
  }
  for (let y = origin.y; y <= maxY; y += stride) {
    const left = pixel({ x: origin.x, y });
    line(ctx, left, pixel({ x: maxX, y }), labPalette.grid);
    if (y % (2 * stride) === 0) {
      const tick = String(y);
      label(ctx, tick, left.x - ctx.measureText(tick).width - 8, left.y, labPalette.muted);
    }
  }
  const bottom = pixel({ x: maxX, y: maxY });
  label(ctx, 'X', bottom.x + 21, bottom.y + 15, labPalette.muted);
  const top = pixel(origin);
  label(ctx, 'Y', Math.max(7, top.x - 49), top.y, labPalette.muted);
}

export function cameraMarker(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  pixel: (point: Point) => Point,
  length: number,
) {
  const center = pixel(camera);
  const direction = (angle: number, reach = length) =>
    pixel({ x: camera.x + Math.cos(angle) * reach, y: camera.y + Math.sin(angle) * reach });
  const first = direction(camera.angle - camera.fov / 2);
  const last = direction(camera.angle + camera.fov / 2);
  ctx.fillStyle = `${labPalette.teal}24`;
  ctx.beginPath();
  ctx.moveTo(center.x, center.y);
  ctx.lineTo(first.x, first.y);
  ctx.lineTo(last.x, last.y);
  ctx.closePath();
  ctx.fill();
  line(ctx, center, first, labPalette.teal, 1.4);
  line(ctx, center, last, labPalette.teal, 1.4);
  const forward = direction(camera.angle);
  line(ctx, center, forward, labPalette.teal, 2.2);
  label(ctx, 'F', forward.x + 6, forward.y - 8, labPalette.teal);
  point(ctx, center, labPalette.red, 5);
  label(ctx, 'C', center.x + 8, center.y - 9, labPalette.red);
}

export function worldMap(
  canvas: HTMLCanvasElement,
  world: World,
  camera: Camera,
  colors: ReadonlyMap<number, string> = new Map(),
  split?: { node: BspNode; showChildren: boolean },
) {
  const ctx = surface(canvas);
  const space = mapSpace(canvas, world.width, world.height);
  const { pixel } = space;
  mapGrid(ctx, space, world.width, world.height);
  for (const wall of world.walls) {
    const color = colors.get(wall.id);
    line(
      ctx,
      pixel(wall.a),
      pixel(wall.b),
      color ?? (wall.front && wall.back && !wall.solid ? labPalette.inactive : labPalette.ink),
      color ? 3 : 1.5,
    );
  }
  if (split) {
    const { node, showChildren } = split;
    const partition = node.partition;
    if (showChildren) {
      for (const [branch, color] of [
        [node.front, labPalette.teal],
        [node.back, labPalette.amber],
      ] as const) {
        if (!branch) continue;
        for (const descendant of traceBsp(branch, camera)) {
          for (const piece of descendant.walls) line(ctx, pixel(piece.a), pixel(piece.b), color, 3);
        }
      }
      for (const wall of world.walls) {
        const aSide = sideOf(partition, wall.a);
        const bSide = sideOf(partition, wall.b);
        if (aSide * bSide >= -1e-8) continue;
        const t = aSide / (aSide - bSide);
        point(
          ctx,
          pixel({
            x: wall.a.x + (wall.b.x - wall.a.x) * t,
            y: wall.a.y + (wall.b.y - wall.a.y) * t,
          }),
          labPalette.red,
        );
      }
      const legend = canvas.width - 405;
      label(ctx, '● FRONT', legend, 19, labPalette.teal);
      label(ctx, '● BACK', legend + 119, 19, labPalette.amber);
      label(ctx, '● SPLIT POINT', legend + 229, 19, labPalette.red);
    }
    const a = pixel(partition.a);
    const b = pixel(partition.b);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const reach = Math.hypot(canvas.width, canvas.height) / Math.hypot(dx, dy);
    ctx.save();
    ctx.beginPath();
    ctx.rect(1, 1, canvas.width - 2, canvas.height - 2);
    ctx.clip();
    ctx.setLineDash([8, 6]);
    line(
      ctx,
      { x: a.x - dx * reach, y: a.y - dy * reach },
      { x: b.x + dx * reach, y: b.y + dy * reach },
      labPalette.red,
      2,
    );
    ctx.restore();
    line(ctx, a, b, labPalette.red, 4);
    point(ctx, a, labPalette.red);
    point(ctx, b, labPalette.red);
  }
  cameraMarker(ctx, camera, pixel, 4);
}

function branchLabel(ctx: CanvasRenderingContext2D, x: number, y: number, message: string) {
  const width = ctx.measureText(message).width;
  const left = x - width / 2;
  ctx.fillStyle = labPalette.paper;
  ctx.fillRect(left - 4, y - 10, width + 8, 20);
  label(ctx, message, left, y, labPalette.muted);
}

export function bspTree(
  canvas: HTMLCanvasElement,
  root: BspNode,
  current: BspNode,
  parent: BspNode | undefined,
  visited: ReadonlySet<number>,
  nearSide: 'front' | 'back',
) {
  const ctx = surface(canvas);
  const cx = canvas.width / 2;
  const center = { x: cx, y: 155 };
  label(ctx, `ROOT #${root.id}  /  ACTIVE NODE #${current.id}`, 25, 24, labPalette.muted);

  function node(branch: BspNode | null, at: Point, focus = false) {
    const active = focus || (branch && visited.has(branch.id));
    ctx.fillStyle = active ? labPalette.teal : labPalette.paper;
    ctx.fillRect(at.x - 42, at.y - 18, 84, 36);
    ctx.strokeStyle = active ? labPalette.teal : labPalette.muted;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(at.x - 42, at.y - 18, 84, 36);
    const message = branch ? `#${branch.id}` : '∅';
    label(
      ctx,
      message,
      at.x - ctx.measureText(message).width / 2,
      at.y,
      active ? labPalette.paper : labPalette.ink,
    );
  }

  if (parent) {
    const at = { x: cx, y: 79 };
    line(ctx, at, center, labPalette.muted, 1.5);
    node(parent, at);
    label(ctx, 'PARENT', cx + 55, at.y, labPalette.muted);
  }
  for (const [i, side] of (['front', 'back'] as const).entries()) {
    const branch = current[side];
    const child = { x: canvas.width * (i === 0 ? 0.26 : 0.74), y: 253 };
    line(
      ctx,
      center,
      child,
      side === nearSide ? labPalette.teal : labPalette.muted,
      side === nearSide ? 3 : 1.5,
    );
    branchLabel(
      ctx,
      child.x,
      child.y - 34,
      `${side.toUpperCase()}${side === nearSide ? ' · FIRST' : ''}`,
    );
    node(branch, child);
    if (!branch) continue;
    for (const [j, sub] of [branch.front, branch.back].entries()) {
      const at = { x: child.x + (j === 0 ? -54 : 54), y: 331 };
      line(ctx, child, at, labPalette.muted);
      node(sub, at);
    }
  }
  node(current, center, true);
  branchLabel(
    ctx,
    cx,
    378,
    `PARTITION WALL ${current.partition.id}  /  ${current.walls.length} COPLANAR`,
  );
}

export type FrameSample = { frameMs: number; visibilityMs: number; interval: number };

export function frameChart(canvas: HTMLCanvasElement, samples: readonly FrameSample[]) {
  const ctx = surface(canvas);
  const left = 72;
  const top = 52;
  const right = canvas.width - 24;
  const bottom = canvas.height - 55;
  const max = Math.max(16.67, ...samples.map((sample) => sample.frameMs)) * 1.15;
  const yAt = (ms: number) => bottom - (ms / max) * (bottom - top);
  const xAt = (i: number) => left + (i / Math.max(1, samples.length - 1)) * (right - left);
  for (let i = 0; i <= 4; i++) {
    const tick = (max * i) / 4;
    const y = yAt(tick);
    line(ctx, { x: left, y }, { x: right, y }, labPalette.grid);
    label(ctx, `${tick.toFixed(1)}`, 14, y, labPalette.muted);
  }
  const budget = yAt(16.67);
  ctx.setLineDash([5, 6]);
  line(ctx, { x: left, y: budget }, { x: right, y: budget }, labPalette.muted);
  ctx.setLineDash([]);
  label(ctx, '16.7 ms budget', right - 169, budget - 13, labPalette.muted);

  for (const [key, color] of [
    ['frameMs', labPalette.teal],
    ['visibilityMs', labPalette.red],
  ] as const) {
    ctx.beginPath();
    samples.forEach((sample, index) => ctx.lineTo(xAt(index), yAt(sample[key])));
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    if (key === 'visibilityMs') ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    const latest = samples.at(-1);
    if (latest) point(ctx, { x: xAt(samples.length - 1), y: yAt(latest[key]) }, color);
  }

  label(ctx, '● FRAME', left, 23, labPalette.teal);
  label(ctx, '● VISIBILITY', left + 135, 23, labPalette.red);
  label(ctx, 'older', left, bottom + 24, labPalette.muted);
  label(ctx, 'latest', right - 57, bottom + 24, labPalette.muted);
}
