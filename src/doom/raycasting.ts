import { focalLength, type Point } from './engine';

export const rayColumns = 121;
export const rayRows = 80;

const grid = [
  '111111111111',
  '100000000001',
  '100000020001',
  '100000020001',
  '100000000001',
  '100020020001',
  '100020000001',
  '111111111111',
];
const origin = { x: 2.5, y: 4.5 };
const tileSize = 20;

function castRay(direction: Point, crossings?: Point[]) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  const stepX = direction.x < 0 ? -1 : 1;
  const stepY = direction.y < 0 ? -1 : 1;
  const strideX = Math.abs(1 / direction.x);
  const strideY = Math.abs(1 / direction.y);
  let nextX = (stepX < 0 ? origin.x - x : x + 1 - origin.x) * strideX;
  let nextY = (stepY < 0 ? origin.y - y : y + 1 - origin.y) * strideY;

  // The nearer grid boundary identifies the next tile without a fixed step size.
  for (;;) {
    const crossesX = nextX < nextY;
    const depth = crossesX ? nextX : nextY;
    if (crossesX) {
      x += stepX;
      nextX += strideX;
    } else {
      y += stepY;
      nextY += strideY;
    }
    crossings?.push({ x, y });
    const tile = grid[y]?.[x];
    if (tile !== '0') {
      return {
        x: origin.x + direction.x * depth,
        y: origin.y + direction.y * depth,
        tileX: x,
        tileY: y,
        material: tile === '2' ? 'bulkhead' : 'perimeter',
        crossesX,
        depth,
      } as const;
    }
  }
}

export function mountRayLab(lab: HTMLDetailsElement) {
  const map = lab.querySelector<HTMLCanvasElement>('[data-ray-map]')!;
  const frame = lab.querySelector<HTMLCanvasElement>('[data-ray-frame]')!;
  const plan = map.getContext('2d');
  const screen = frame.getContext('2d');
  if (!plan || !screen) return;

  const angle = lab.querySelector<HTMLInputElement>('[data-ray-angle]')!;
  const fov = lab.querySelector<HTMLInputElement>('[data-ray-fov]')!;
  const column = lab.querySelector<HTMLInputElement>('[data-ray-column]')!;
  const depth = lab.querySelector('[data-ray-depth]')!;
  const hitTile = lab.querySelector('[data-ray-hit]')!;
  const gridSteps = lab.querySelector('[data-ray-steps]')!;

  const readouts = [angle, fov, column].map((input) => ({
    input,
    text: input.parentElement!.querySelector('[data-ray-value]')!,
    unit: input === column ? '' : '°',
  }));

  function draw(plan: CanvasRenderingContext2D, screen: CanvasRenderingContext2D) {
    if (!lab.open) return;
    for (const { input, text, unit } of readouts) {
      text.textContent = input.value + unit;
      if (unit) input.setAttribute('aria-valuetext', `${input.value} degrees`);
    }

    const theta = (angle.valueAsNumber * Math.PI) / 180;
    const lens = (fov.valueAsNumber * Math.PI) / 180;
    const focus = focalLength(frame.width, lens);
    const forwardX = Math.cos(theta);
    const forwardY = Math.sin(theta);
    const horizon = frame.height / 2;
    const selected = column.valueAsNumber - 1;
    const crossings: Point[] = [];

    function trace(index: number, path?: Point[]) {
      const across = (index + 0.5 - frame.width / 2) / focus;
      // A unit forward component makes the ray parameter equal to camera depth.
      return castRay({ x: forwardX - forwardY * across, y: forwardY + forwardX * across }, path);
    }

    plan.fillStyle = '#4b3835';
    plan.fillRect(0, 0, map.width, map.height);
    for (const [y, row] of grid.entries()) {
      for (const [x, tile] of Array.from(row).entries()) {
        plan.fillStyle = tile === '2' ? '#74312d' : tile === '1' ? '#483735' : '#171314';
        plan.fillRect(x * tileSize + 1, y * tileSize + 1, tileSize - 1, tileSize - 1);
      }
    }
    const chosen = trace(selected, crossings);
    plan.fillStyle = '#83c8b835';
    for (const cell of crossings) {
      plan.fillRect(cell.x * tileSize + 1, cell.y * tileSize + 1, tileSize - 1, tileSize - 1);
    }

    screen.fillStyle = '#140e10';
    screen.fillRect(0, 0, frame.width, horizon);
    screen.fillStyle = '#292022';
    screen.fillRect(0, horizon, frame.width, horizon);
    for (let index = 0; index < frame.width; index++) {
      const hit = index === selected ? chosen : trace(index);
      const span = Math.ceil(focus / hit.depth);
      const top = Math.floor(horizon - span / 2);
      const light = Math.max(0.23, 1 / (1 + hit.depth * 0.2)) * (hit.crossesX ? 1 : 0.69);
      const bulkhead = hit.material === 'bulkhead';
      screen.fillStyle = bulkhead
        ? `rgb(${Math.round(216 * light)} ${Math.round(89 * light)} ${Math.round(69 * light)})`
        : `rgb(${Math.round(174 * light)} ${Math.round(147 * light)} ${Math.round(126 * light)})`;
      screen.fillRect(index, top, 1, span);
      screen.fillStyle = '#160c10';
      screen.fillRect(index, top, 1, 1);
      if (span >= 8) screen.fillRect(index, top + Math.round(span * 0.64), 1, 1);

      if (index % 10 === 0) {
        plan.strokeStyle = '#f4ba7070';
        plan.lineWidth = 1;
        plan.beginPath();
        plan.moveTo(origin.x * tileSize, origin.y * tileSize);
        plan.lineTo(hit.x * tileSize, hit.y * tileSize);
        plan.stroke();
      }
    }

    plan.strokeStyle = '#83c8b8';
    plan.lineWidth = 2;
    plan.beginPath();
    plan.moveTo(origin.x * tileSize, origin.y * tileSize);
    plan.lineTo(chosen.x * tileSize, chosen.y * tileSize);
    plan.stroke();
    plan.fillStyle = '#83c8b8';
    plan.fillRect(chosen.x * tileSize - 2, chosen.y * tileSize - 2, 4, 4);
    plan.fillStyle = '#ff7867';
    plan.fillRect(origin.x * tileSize - 3, origin.y * tileSize - 3, 6, 6);

    screen.fillStyle = '#83c8b8';
    screen.fillRect(selected - 1, 0, 3, 4);
    screen.fillRect(selected - 1, frame.height - 4, 3, 4);
    screen.fillRect(selected, Math.floor(horizon - Math.ceil(focus / chosen.depth) / 2), 1, 2);

    hitTile.textContent = `${chosen.tileX}, ${chosen.tileY}`;
    depth.textContent = `${chosen.depth.toFixed(2)} tiles`;
    gridSteps.textContent = String(crossings.length);
  }

  const render = () => draw(plan, screen);
  lab.addEventListener('toggle', render);
  lab.addEventListener('input', render);
  frame.addEventListener('click', (event) => {
    const bounds = frame.getBoundingClientRect();
    const index = Math.floor(((event.clientX - bounds.left) / bounds.width) * frame.width);
    column.valueAsNumber = Math.max(1, Math.min(frame.width, index + 1));
    render();
  });
  render();
}
