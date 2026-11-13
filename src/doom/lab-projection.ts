import { clipWall, project, toCamera, type Camera, type Point, type Wall } from './engine';
import {
  cameraMarker,
  label,
  labPalette,
  line,
  mapGrid,
  mapSpace,
  point,
  surface,
} from './lab-graphics';

const fixed = (value: number) => value.toFixed(2);
export const coordinates = ({ x, y }: Point) => `(${fixed(x)}, ${fixed(y)})`;

export function perspectiveMap(canvas: HTMLCanvasElement, camera: Camera, wall: Wall) {
  const ctx = surface(canvas);
  const origin = { x: -4, y: -7 };
  const space = mapSpace(canvas, 17, 14, origin);
  const { pixel } = space;
  ctx.font = '26px monospace';
  mapGrid(ctx, space, 17, 14, origin, 1);
  const a = pixel(wall.a);
  const b = pixel(wall.b);
  cameraMarker(ctx, camera, pixel, 2.55);
  ctx.setLineDash([6, 6]);
  line(ctx, pixel(camera), a, labPalette.amber, 2);
  ctx.setLineDash([]);
  line(ctx, a, b, labPalette.teal, 5);
  point(ctx, a, labPalette.red, 7);
  point(ctx, b, labPalette.teal, 5);
  label(ctx, 'A', a.x + 12, a.y + 8, labPalette.red);
  label(ctx, 'B', b.x + 12, b.y - 8, labPalette.teal);
}

function screenGuides(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const center = { x: width / 2, y: height / 2 };
  ctx.setLineDash([6, 6]);
  line(ctx, { x: 0, y: center.y }, { x: width, y: center.y }, labPalette.muted);
  line(ctx, { x: center.x, y: 0 }, { x: center.x, y: height }, labPalette.muted);
  ctx.setLineDash([]);
  point(ctx, center, labPalette.amber, 4);
  line(ctx, { x: 0, y: 0 }, { x: 25, y: 0 }, labPalette.amber, 5);
  line(ctx, { x: 0, y: 0 }, { x: 0, y: 25 }, labPalette.amber, 5);
  label(ctx, '(0, 0)', 17, 23, labPalette.amber);
  label(ctx, 'Eye level', 17, center.y - 20, labPalette.ink);
  label(ctx, `Center (${center.x}, ${center.y})`, 17, height - 21, labPalette.amber);
}

export function perspectiveScreen(
  canvas: HTMLCanvasElement,
  camera: Camera,
  wall: Wall,
  height: number,
) {
  const { width, height: screenHeight } = canvas;
  const ctx = surface(canvas);
  ctx.font = '28px monospace';
  const clipped = clipWall(wall, camera);
  if (!clipped) {
    screenGuides(ctx, width, screenHeight);
    label(ctx, 'Wall outside view', 17, screenHeight / 2 + 26, labPalette.red);
    return;
  }

  const [a, b, c, d] = [
    project(clipped.a, height, camera, width, screenHeight),
    project(clipped.b, height, camera, width, screenHeight),
    project(clipped.b, 0, camera, width, screenHeight),
    project(clipped.a, 0, camera, width, screenHeight),
  ];
  ctx.fillStyle = `${labPalette.teal}38`;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  for (const endpoint of [b, c, d]) ctx.lineTo(endpoint.x, endpoint.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = labPalette.teal;
  ctx.lineWidth = 2;
  ctx.stroke();
  screenGuides(ctx, width, screenHeight);

  if (clipped.u0 === wall.u0) {
    line(ctx, a, d, labPalette.red, 4);
    point(ctx, a, labPalette.red, 7);
    point(ctx, d, labPalette.red, 7);
    label(ctx, 'A', a.x > width - 35 ? a.x - 26 : a.x + 12, Math.max(20, a.y - 14), labPalette.red);
  }
}

export function projectionStage(
  canvas: HTMLCanvasElement,
  camera: Camera,
  wall: Wall,
  stage: number,
  frame: HTMLCanvasElement,
  progress = 1,
) {
  const ctx = surface(canvas);
  if (stage === 3) {
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width * progress, canvas.height);
    ctx.clip();
    ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
    ctx.restore();
    if (progress < 1) {
      line(
        ctx,
        { x: canvas.width * progress, y: 0 },
        { x: canvas.width * progress, y: canvas.height },
        labPalette.teal,
        2,
      );
      return;
    }
    const clipped = clipWall(wall, camera);
    if (!clipped) {
      ctx.fillStyle = labPalette.paper;
      ctx.fillRect(11, 11, 240, 28);
      label(ctx, 'WALL OUTSIDE VIEW', 20, 25, labPalette.ink);
      return;
    }
    const a = project(clipped.a, camera.z, camera, canvas.width, canvas.height);
    const b = project(clipped.b, camera.z, camera, canvas.width, canvas.height);
    const left = Math.round(Math.min(a.x, b.x));
    const right = Math.round(Math.max(a.x, b.x));
    for (const x of [left, right]) {
      line(ctx, { x, y: 37 }, { x, y: canvas.height - 37 }, labPalette.teal, 2);
    }
    ctx.fillStyle = labPalette.paper;
    ctx.fillRect(11, 11, 274, 28);
    label(ctx, `PROJECTED X ${left} → ${right}`, 20, 25, labPalette.ink);
    return;
  }

  if (stage === 0) {
    const origin = { x: -1, y: -1 };
    const space = mapSpace(canvas, 26, 22, origin);
    mapGrid(ctx, space, 26, 22, origin);
    const a = space.pixel(wall.a);
    const b = space.pixel(wall.b);
    cameraMarker(ctx, camera, space.pixel, 4);
    line(ctx, a, b, labPalette.teal, 5);
    point(ctx, a, labPalette.red);
    label(ctx, 'A', a.x + 8, a.y - 9, labPalette.red);
    point(ctx, b, labPalette.ink);
    label(ctx, 'B', b.x + 8, b.y - 9);
    label(ctx, 'P IN MAP COORDINATES', 21, 22, labPalette.muted);
    return;
  }

  const a = toCamera(wall.a, camera);
  const b = toCamera(wall.b, camera);
  const clipped = clipWall(wall, camera);
  const minDepth = Math.min(0, a.depth, b.depth);
  const maxDepth = Math.max(3, a.depth, b.depth);
  const sideLimit = Math.max(3, Math.abs(a.side), Math.abs(b.side));
  const scale = Math.min(
    (canvas.height - 110) / (maxDepth - minDepth),
    (canvas.width - 84) / (2 * sideLimit),
  );
  const center = { x: canvas.width / 2, y: canvas.height - 46 + minDepth * scale };
  const pixel = (p: { side: number; depth: number }) => ({
    x: center.x + p.side * scale,
    y: center.y - p.depth * scale,
  });
  const mix = (from: Point, to: Point) => ({
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
  });
  line(ctx, { x: center.x, y: 42 }, { x: center.x, y: canvas.height - 22 }, labPalette.grid, 2);
  line(ctx, { x: 28, y: center.y }, { x: canvas.width - 28, y: center.y }, labPalette.grid, 2);
  label(ctx, '+ DEPTH', center.x + 9, 48, labPalette.muted);
  label(ctx, '+ SIDE', canvas.width - 89, center.y + 18, labPalette.muted);

  const tan = Math.tan(camera.fov / 2);
  const depth = Math.min(maxDepth, (canvas.width / 2 - 24) / (scale * tan));
  const edgeA = pixel({ depth, side: -depth * tan });
  const edgeB = pixel({ depth, side: depth * tan });
  ctx.setLineDash([6, 5]);
  line(ctx, center, edgeA, labPalette.teal, 2);
  line(ctx, center, edgeB, labPalette.teal, 2);
  ctx.setLineDash([]);
  line(ctx, pixel(a), pixel(b), labPalette.muted, 2);
  if (stage === 1) {
    const from = mapSpace(canvas, 26, 22, { x: -1, y: -1 }).pixel;
    const aOnScreen = mix(from(wall.a), pixel(a));
    const bOnScreen = mix(from(wall.b), pixel(b));
    line(ctx, aOnScreen, bOnScreen, labPalette.red, 4);
    for (const [at, name] of [
      [aOnScreen, 'A'],
      [bOnScreen, 'B'],
    ] as const) {
      if (at.y < canvas.height - 20) {
        point(ctx, at, labPalette.red);
        label(ctx, name, at.x + 7, at.y - 9, labPalette.red);
      }
    }
    label(ctx, 'P − C, THEN DOT WITH R AND F', 21, 22, labPalette.muted);
  } else {
    const planeDepth = depth * 0.62;
    const planeA = pixel({ depth: planeDepth, side: -planeDepth * tan });
    const planeB = pixel({ depth: planeDepth, side: planeDepth * tan });
    line(ctx, planeA, planeB, labPalette.amber, 3);
    label(ctx, 'IMAGE PLANE', planeA.x + 4, planeA.y - 12, labPalette.amber);
    if (clipped) {
      line(
        ctx,
        mix(pixel(a), pixel(clipped.a)),
        mix(pixel(b), pixel(clipped.b)),
        labPalette.red,
        4,
      );
      for (const endpoint of [clipped.a, clipped.b]) {
        const hit = pixel({
          depth: planeDepth,
          side: (planeDepth * endpoint.side) / endpoint.depth,
        });
        line(ctx, center, pixel(endpoint), labPalette.red);
        point(ctx, hit, labPalette.amber, 5);
      }
    }
    label(
      ctx,
      clipped ? 'CLIP, THEN DIVIDE SIDE BY DEPTH' : 'WALL OUTSIDE FRUSTUM',
      21,
      22,
      labPalette.muted,
    );
  }
  point(ctx, center, labPalette.ink, 5);
  label(ctx, 'C', center.x - 16, center.y + 14);
}
