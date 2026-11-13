import assert from 'node:assert/strict';
import { test } from '@playwright/test';
import {
  buildBsp,
  clipWall,
  makeWorld,
  NEAR,
  portalCeiling,
  portalFloor,
  project,
  Renderer,
  world,
  type Sprite,
} from '../src/doom/engine';

test.beforeEach(({ isMobile }) =>
  test.skip(isMobile, 'Geometry and raster math are independent of viewport'),
);

function frameRenderer() {
  const canvas = { width: 120, height: 75 };
  const frame = { ...canvas, data: new Uint8ClampedArray(canvas.width * canvas.height * 4) };
  const renderer = new Renderer(
    Object.assign(canvas, {
      getContext: () => ({ canvas, createImageData: () => frame, putImageData() {} }),
    }) as unknown as HTMLCanvasElement,
  );
  return { frame, renderer };
}

test('BSP partitions a crossing wall without breaking its texture coordinates', () => {
  const partition = {
    id: 0,
    a: { x: 0, y: -1 },
    b: { x: 0, y: 1 },
    front: null,
    back: null,
    u0: 0,
    u1: 1,
  };
  const crossing = {
    ...partition,
    id: 1,
    a: { x: -2, y: 0 },
    b: { x: 2, y: 0 },
  };
  const tree = buildBsp([partition, crossing], partition);
  const left = tree.front?.walls[0];
  const right = tree.back?.walls[0];
  assert.deepEqual(left?.b, { x: 0, y: 0 });
  assert.deepEqual(right?.a, { x: 0, y: 0 });
  assert.equal(left?.u1, 0.5);
  assert.equal(right?.u0, 0.5);
});

test('near and side clipping preserve in-frustum endpoints and projected depth', () => {
  const camera = { x: 0, y: 0, z: 0.5, angle: 0, fov: Math.PI / 2 };
  const segment = {
    id: 0,
    a: { x: -1, y: 0 },
    b: { x: 1, y: 0 },
    front: null,
    back: null,
    u0: 0,
    u1: 1,
  };
  const near = clipWall(segment, camera);
  assert.ok(near && Math.abs(near.a.depth - NEAR) < 1e-9);
  assert.ok(Math.abs(near.u0 - (1 + NEAR) / 2) < 1e-9);

  const side = clipWall({ ...segment, a: { x: 1, y: -2 }, b: { x: 1, y: 2 } }, camera);
  assert.ok(side);
  assert.ok(Math.abs(project(side.a, 0.5, camera, 100, 60).x) < 1e-9);
  assert.equal(project(side.b, 0.5, camera, 100, 60).x, 100);
  assert.equal(project({ side: 0, depth: 2 }, 0.5, camera, 100, 60).y, 30);
});

test('BSP occlusion reduces projections without changing a frame', () => {
  const { frame, renderer } = frameRenderer();
  const camera = { ...world.spawn, z: 0.55, angle: 0, fov: Math.PI / 2 };
  const doors = new Map([
    [1, 1],
    [2, 1],
  ]);
  const frustum = renderer.draw(world, camera, { doors, mode: 'frustum' });
  const reference = frame.data.slice();
  const bsp = renderer.draw(world, camera, { doors });
  assert.ok(bsp.projected < frustum.projected);
  assert.ok(bsp.columns > 0);
  assert.equal(bsp.visibleAfterNode.length, bsp.traversal.length);
  assert.equal(bsp.visibleAfterNode.at(-1), bsp.visible.length);
  assert.ok(
    bsp.visibleAfterNode.every((count, i) => i === 0 || count >= bsp.visibleAfterNode[i - 1]),
  );
  assert.deepEqual(frame.data, reference);

  const courtyard = { ...camera, x: 17.5, z: 0.85 };
  renderer.draw(world, courtyard, { doors, mode: 'frustum' });
  const courtyardReference = frame.data.slice();
  renderer.draw(world, courtyard, { doors });
  assert.deepEqual(frame.data, courtyardReference);

  const center = (frame.width >> 1) * 4;
  const skyPixel = courtyardReference.slice(center, center + 4);
  renderer.draw(world, courtyard, { doors, shade: false });
  assert.deepEqual(frame.data.slice(center, center + 4), skyPixel);
  assert.notDeepEqual(frame.data, courtyardReference);
  renderer.draw(world, courtyard, { doors, style: 'flat' });
  assert.notDeepEqual(frame.data.slice(center, center + 4), skyPixel);

  const splitWall = { ...camera, x: 9.5, y: 3.5, z: 0.69, angle: (3 * Math.PI) / 2 };
  renderer.draw(world, splitWall, { doors, mode: 'frustum' });
  const splitWallReference = frame.data.slice();
  renderer.draw(world, splitWall, { doors });
  assert.deepEqual(frame.data, splitWallReference);

  const variant = makeWorld(1, 13);
  const landing = { ...camera, x: 20.2, y: 7.2, z: 0.65, angle: Math.PI / 2 };
  renderer.draw(variant, landing, { doors, mode: 'frustum' });
  const landingReference = frame.data.slice();
  renderer.draw(variant, landing, { doors });
  assert.deepEqual(frame.data, landingReference);
});

test('sectors sharing a plane keep separate sky and lighting as heights change', () => {
  const { frame, renderer } = frameRenderer();
  const map = { ...makeWorld(), walls: [] };
  const camera = { x: 19, y: 7.5, z: 0.75, angle: 0, fov: Math.PI / 2 };
  const options = { mode: 'frustum' } as const;
  const pixel = (x: number, y: number) => {
    const offset = (y * frame.width + x) * 4;
    return frame.data.slice(offset, offset + 4);
  };

  renderer.draw(map, camera, options);
  const sky = pixel(30, 5);
  const ceiling = pixel(65, 5);
  const floor = pixel(70, 62);
  renderer.draw(map, camera, { ...options, shade: false });
  assert.deepEqual(pixel(30, 5), sky);
  assert.notDeepEqual(pixel(65, 5), ceiling);

  map.sectors[6].ceiling = 1.3;
  map.sectors[6].floor = map.sectors[2].floor;
  renderer.draw(map, camera, options);
  assert.deepEqual(pixel(30, 5), sky);
  assert.notDeepEqual(pixel(65, 5), ceiling);
  assert.notDeepEqual(pixel(70, 62), floor);

  map.sectors[6].ceiling = map.sectors[2].ceiling;
  renderer.draw(map, camera, options);
  assert.deepEqual(pixel(65, 5), ceiling);
});

test('a raised window shows the adjoining sector and clips sprites at its sill and lintel', () => {
  const { frame, renderer } = frameRenderer();
  const map = makeWorld();
  const window = map.walls.find((wall) => wall.opening);
  assert.ok(window);
  assert.equal(portalFloor(window), 0.42);
  assert.equal(portalCeiling(window), 0.94);
  const camera = { x: 6, y: 3.5, z: 0.67, angle: 0, fov: Math.PI / 2 };
  const pixel = (y: number) => {
    const offset = (y * frame.width + (frame.width >> 1)) * 4;
    return frame.data.slice(offset, offset + 4);
  };
  const marker = Uint8ClampedArray.of(255, 0, 255, 255);
  const sprite: Sprite = {
    x: 8,
    y: 3.5,
    z: 0.06,
    kind: 'enemy',
    width: 0.9,
    height: 1.25,
    fullbright: true,
    art: { pixels: Uint32Array.of(0xffff00ff), width: 1, height: 1 },
  };
  const stats = renderer.draw(map, camera);
  const backdrop = pixel(37);
  const lintel = pixel(20);
  const sill = pixel(54);
  assert.ok(stats.visible.includes(window.id));
  assert.ok(stats.visible.some((id) => map.walls[id].a.x === 9 && map.walls[id].b.x === 9));
  renderer.draw(map, camera, { time: 0.125 });
  assert.notDeepEqual(pixel(37), backdrop);

  const crowd = Array.from({ length: 64 }, (_, index): Sprite => ({
    ...sprite,
    x: 8.1 + (index % 4) * 0.2,
    y: 3.2 + (index % 16) * 0.04,
    width: index % 2 ? 0.5 : 0.12,
    height: index % 2 ? 0.7 : 0.12,
  }));
  const sprites = [...crowd, sprite];
  renderer.draw(map, camera, { sprites, mode: 'frustum' });
  const reference = frame.data.slice();
  renderer.draw(map, camera, { sprites });
  assert.deepEqual(frame.data, reference);
  assert.deepEqual(pixel(37), marker);
  assert.deepEqual(pixel(20), lintel);
  assert.deepEqual(pixel(54), sill);

  // Moving geometry updates the window without rebuilding the BSP.
  map.sectors[5].floor = 0.73;
  assert.equal(portalFloor(window), 0.73);
  renderer.draw(map, camera, { sprites: [sprite] });
  assert.notDeepEqual(pixel(37), marker);
  assert.deepEqual(pixel(28), marker);
});
