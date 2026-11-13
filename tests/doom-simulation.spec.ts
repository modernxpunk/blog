import { expect, test } from '@playwright/test';
import { Simulation, type Movement } from '../src/doom/simulation';

test('the relay mission is winnable with fixed-step movement, gate controls, and shooting', ({
  isMobile,
}) => {
  test.skip(isMobile, 'The simulation uses the same fixed step on every viewport');
  const game = new Simulation();
  const idle = { forward: 0, strafe: 0, turn: 0, fire: false };

  function advance(ticks: number, input: Partial<Movement> = {}) {
    for (let index = 0; index < ticks; index++) game.tick({ ...idle, ...input });
  }

  function moveTo(x: number, y: number, tolerance = 0.08) {
    const dx = x - game.camera.x;
    const dy = y - game.camera.y;
    const distance = Math.hypot(dx, dy);
    game.camera.angle = Math.atan2(dy, dx);
    const maxStride = 3.1 / 60;
    const ticks = Math.ceil(distance / maxStride);
    if (ticks) advance(ticks, { forward: distance / ticks / maxStride });
    expect(
      Math.hypot(x - game.camera.x, y - game.camera.y),
      `Reach waypoint (${x}, ${y})`,
    ).toBeLessThan(tolerance);
  }

  function fireAt(index: number) {
    const drone = game.drones[index];
    for (let ticks = 0; ticks < 80 && drone.health > 0; ticks++) {
      game.camera.angle = Math.atan2(drone.y - game.camera.y, drone.x - game.camera.x);
      advance(1, { fire: true });
    }
    expect(drone.health).toBe(0);
  }

  advance(120, { forward: 1, fire: true });
  expect(game.camera.x).toBeLessThan(7);
  expect(game.drones[0].health).toBe(2);

  game.useDoor();
  advance(30);
  expect(game.doors.get(1)).toBe(1);
  fireAt(0);
  moveTo(14.5, 4.5);
  moveTo(14.5, 9.2);
  moveTo(16.5, 9.2);
  moveTo(16.5, 12.2);

  game.useDoor();
  advance(30);
  expect(game.doors.get(2)).toBe(1);
  moveTo(16.5, 13.45);
  fireAt(1);
  moveTo(12.5, 13.45);
  moveTo(12.5, 16.5, 0.62);
  expect(game.health).toBeGreaterThan(0);
  expect(game.remaining).toBe(0);
  expect(game.outcome).toBe('won');
});
