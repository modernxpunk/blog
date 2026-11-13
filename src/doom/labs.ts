import {
  clipWall,
  focalLength,
  makeWorld,
  NEAR,
  project,
  Renderer,
  sideOf,
  toCamera,
  traceBsp,
  world,
  type BspNode,
  type Camera,
  type Point,
  type RenderOptions,
  type RenderStats,
  type Sprite,
  type Wall,
  type World,
} from './engine';
import {
  bspTree,
  frameChart,
  labPalette,
  mapSpace,
  worldMap,
  type FrameSample,
} from './lab-graphics';
import { coordinates, perspectiveMap, perspectiveScreen, projectionStage } from './lab-projection';

const radians = Math.PI / 180;
const worlds = new Map([[1, world]]);
const stages = [
  'World coordinates',
  'Camera coordinates',
  'Frustum and image plane',
  'Framebuffer',
];
const openDoors = new Map(world.doors.map((wall) => [wall.door!, 1]));
const sprites: Sprite[] = world.enemies.map((enemy) => ({
  ...enemy,
  z: world.sectorAt(enemy.x, enemy.y)?.floor ?? 0,
  kind: 'enemy',
}));

function getWorld(detail: number): World {
  const cached = worlds.get(detail);
  if (cached) return cached;
  const next = makeWorld(detail);
  worlds.set(detail, next);
  return next;
}

function segmentDistance(point: Point, { a, b }: Wall) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length));
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}

function parseControls(root: HTMLElement) {
  return new Map(
    [...root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-lab-control]')].map(
      (control) => [control.dataset.labControl!, control],
    ),
  );
}

function mountLab(root: HTMLElement) {
  const chapter = Number(root.dataset.doomLab);
  const lifecycle = new AbortController();
  const listener = { signal: lifecycle.signal };
  const controls = parseControls(root);
  const sliderValues = root.querySelectorAll<HTMLElement>('[data-lab-slider]');
  const canvas = (name: string) =>
    root.querySelector<HTMLCanvasElement>(`[data-lab-view="${name}"]`)!;
  const button = (action: string) =>
    root.querySelector<HTMLButtonElement>(`[data-lab-action="${action}"]`);
  const readouts = new Map(
    [...root.querySelectorAll<HTMLElement>('[data-lab-value]')].map((node) => [
      node.dataset.labValue!,
      node,
    ]),
  );
  function readout(name: string, value: string | number) {
    const element = readouts.get(name);
    if (element && element.textContent !== String(value)) element.textContent = String(value);
  }

  const value = (id: string, fallback: string) => controls.get(id)?.value ?? fallback;
  const number = (id: string, fallback: number) => Number(value(id, String(fallback)));
  const checked = (id: string) => (controls.get(id) as HTMLInputElement | undefined)?.checked;
  const mode = () => value('mode', 'bsp') as RenderOptions['mode'];

  const frame =
    root.querySelector<HTMLCanvasElement>('[data-lab-view="frame"]') ??
    document.createElement('canvas');
  if (chapter === 4 || chapter === 5) {
    frame.width = chapter === 4 ? 160 : 320;
    frame.height = chapter === 4 ? 100 : 200;
  }
  const renderer = chapter === 2 ? null : new Renderer(frame);
  const parents = new Map<number, BspNode>();
  if (chapter === 4) {
    for (const node of traceBsp(world.bsp, world.spawn)) {
      for (const child of [node.front, node.back]) {
        if (child) parents.set(child.id, node);
      }
    }
  }

  const wallSelect = controls.get('wall') as HTMLSelectElement | undefined;
  if (wallSelect && wallSelect.options.length === 1) {
    wallSelect.replaceChildren(
      ...world.walls.map(
        (wall) =>
          new Option(
            `Wall ${wall.id} · (${wall.a.x.toFixed(1)}, ${wall.a.y.toFixed(1)})`,
            String(wall.id),
          ),
      ),
    );
    const initial: Camera = { ...world.spawn, angle: 0, fov: 75 * radians, z: 0.55 };
    const wall = world.walls.find((item) => item.door && clipWall(item, initial));
    if (wall) wallSelect.value = String(wall.id);
  }
  for (const [key, limit] of [
    ['x', world.width],
    ['y', world.height],
  ] as const) {
    const slider = controls.get(key) as HTMLInputElement | undefined;
    if (slider && chapter !== 2) slider.max = String(limit);
  }

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let step = 0;
  let stepLimit = chapter === 5 ? stages.length - 1 : 0;
  let stepTimer: number | undefined;
  let projectionAnimation = 0;
  let performanceFrame = 0;
  let performanceRunning = true;
  let inView = false;
  let lastFrame = 0;
  let lastChart = 0;
  const samples: FrameSample[] = [];

  function getCamera(map: World): Camera {
    const x = number('x', map.spawn.x);
    const y = number('y', map.spawn.y);
    const angle = number('yaw', 0) * radians;
    const fov = number('fov', 75) * radians;
    return { x, y, angle, fov, z: (map.sectorAt(x, y)?.floor ?? 0) + 0.55 };
  }

  function draw(map: World, camera: Camera, options: RenderOptions = {}) {
    return renderer!.draw(map, camera, { doors: openDoors, ...options });
  }

  function drawPerspective() {
    const camera = { ...getCamera(world), z: 1 };
    const distance = number('distance', 4);
    const height = number('height', 2);
    const wall: Wall = {
      id: 0,
      a: { x: distance, y: 1 },
      b: { x: distance, y: -1 },
      front: null,
      back: null,
      u0: 0,
      u1: 1,
    };
    const screen = canvas('projection');
    perspectiveMap(canvas('map'), camera, wall);
    perspectiveScreen(screen, camera, wall, height);
    const a = toCamera(wall.a, camera);
    readout('camera', `${number('yaw', 0)}° · eye at ${camera.z}`);
    readout(
      'coords',
      `${Math.abs(a.depth).toFixed(2)} ${a.depth < 0 ? 'behind' : 'ahead'} · ${Math.abs(a.side).toFixed(2)} ${a.side < 0 ? 'left' : 'right'}`,
    );
    readout('focal', `${focalLength(screen.width, camera.fov).toFixed(1)} px`);
    if (a.depth < NEAR) {
      readout('screen', 'Too close or behind');
      readout('screen-bottom', '—');
      readout('apparent-height', '—');
      return;
    }
    const top = project(a, height, camera, screen.width, screen.height);
    const bottom = project(a, 0, camera, screen.width, screen.height);
    for (const [id, point] of [
      ['screen', top],
      ['screen-bottom', bottom],
    ] as const) {
      const offScreen =
        point.x < 0 || point.x >= screen.width || point.y < 0 || point.y >= screen.height;
      readout(id, coordinates(point) + (offScreen ? ' (off screen)' : ''));
    }
    readout('apparent-height', `${(bottom.y - top.y).toFixed(1)} px`);
  }

  function drawTraversal(camera: Camera) {
    const stats = draw(world, camera);
    const trace = traceBsp(world.bsp, camera);
    const nodes = new Map(trace.map((node) => [node.id, node]));
    const processed = stats.traversal.map((id) => nodes.get(id)!);
    stepLimit = processed.length;
    step = Math.min(step, stepLimit);
    const current = step === 0 ? world.bsp : processed[step - 1];
    const visited = processed.slice(0, step);
    const nearSide = sideOf(current.partition, camera) >= 0 ? 'front' : 'back';
    const colors = new Map<number, string>();
    for (const node of visited) {
      for (const wall of node.walls) colors.set(wall.id, labPalette.teal);
    }
    worldMap(canvas('map'), world, camera, colors, { node: current, showChildren: step === 0 });
    bspTree(
      canvas('tree'),
      world.bsp,
      current,
      parents.get(current.id),
      new Set(visited.map((node) => node.id)),
      nearSide,
    );
    const visible = stats.visible.slice(0, stats.visibleAfterNode[step - 1] ?? 0);
    readout(
      'step',
      step === 0 ? `Root split · ${stepLimit} node visits` : `${step} / ${stepLimit}`,
    );
    readout('partition', `#${current.id} · ${nearSide} side first`);
    readout('order', step === 0 ? '—' : visible.join(' → ') || 'No wall columns yet');
  }

  function drawProjection(camera: Camera, animate: boolean) {
    const wall = world.walls.find((item) => item.id === number('wall', 0)) ?? world.walls[0];
    worldMap(canvas('map'), world, camera, new Map([[wall.id, labPalette.red]]));
    if (step === 3) draw(world, camera, { selectedWall: wall.id });
    cancelAnimationFrame(projectionAnimation);
    const projection = canvas('projection');
    if (animate) {
      const start = performance.now();
      const stage = step;
      const advanceFrame = (time: number) => {
        const progress = Math.min(1, Math.max(0, (time - start) / 360));
        projectionStage(projection, camera, wall, stage, frame, progress);
        if (progress < 1) projectionAnimation = requestAnimationFrame(advanceFrame);
      };
      projectionStage(projection, camera, wall, stage, frame, 0);
      projectionAnimation = requestAnimationFrame(advanceFrame);
    } else projectionStage(projection, camera, wall, step, frame);
    const a = toCamera(wall.a, camera);
    const b = toCamera(wall.b, camera);
    const clipped = clipWall(wall, camera);
    readout('stage', `${step + 1} / ${stages.length} · ${stages[step]}`);
    readout('world', `${coordinates(wall.a)} → ${coordinates(wall.b)}`);
    const cameraCoords = ({ side, depth }: ReturnType<typeof toCamera>) =>
      coordinates({ x: side, y: depth });
    readout('camera', `${cameraCoords(a)} → ${cameraCoords(b)}`);
    if (clipped) {
      const width = canvas('projection').width;
      const height = canvas('projection').height;
      const from = project(clipped.a, camera.z, camera, width, height);
      const to = project(clipped.b, camera.z, camera, width, height);
      readout('screen', `x = ${from.x.toFixed(1)} → ${to.x.toFixed(1)}`);
    } else {
      readout('screen', 'Outside frustum');
    }
  }

  function updatePlayback() {
    let nextFocus: HTMLButtonElement | null = null;
    for (const [action, disabled, fallback] of [
      ['play', stepTimer !== undefined || (chapter === 7 && performanceRunning), 'pause'],
      ['pause', chapter === 7 ? !performanceRunning : stepTimer === undefined, 'play'],
      ['next', step >= stepLimit, 'previous'],
      ['previous', step <= 0, 'next'],
      ['reset', step === 0 && stepTimer === undefined, 'next'],
    ] as const) {
      const control = button(action);
      if (!control) continue;
      if (disabled && control === document.activeElement) nextFocus = button(fallback);
      control.disabled = disabled;
    }
    if (nextFocus && !nextFocus.disabled) nextFocus.focus({ preventScroll: true });
  }

  function performanceReadout(stats: RenderStats) {
    const valid = samples.filter((sample) => sample.interval > 0);
    const mean = valid.reduce((sum, sample) => sum + sample.interval, 0) / valid.length;
    readout('frameMs', `${stats.frameMs.toFixed(2)} ms`);
    readout('fps', Number.isFinite(mean) ? (1000 / mean).toFixed(1) : 'Waiting for samples');
    readout('visible', stats.visible.length);
    readout('columns', stats.columns);
    readout('visibility', `${stats.visibilityMs.toFixed(2)} ms`);
    readout('tested', stats.tested);
    frameChart(canvas('chart'), samples);
    root.dataset.samples = String(samples.length);
  }

  function runPerformance(now: number) {
    performanceFrame = 0;
    if (!inView || !performanceRunning || document.hidden) {
      lastFrame = 0;
      return;
    }
    const map = getWorld(number('detail', 1));
    const stats = draw(map, getCamera(map), { mode: mode() });
    if (samples.length === 90) samples.shift();
    samples.push({
      frameMs: stats.frameMs,
      visibilityMs: stats.visibilityMs,
      interval: lastFrame ? now - lastFrame : 0,
    });
    lastFrame = now;
    if (now - lastChart >= 100) {
      performanceReadout(stats);
      lastChart = now;
    }
    performanceFrame = requestAnimationFrame(runPerformance);
  }

  function syncPerformance() {
    if (inView && performanceRunning && !document.hidden) {
      if (!performanceFrame) performanceFrame = requestAnimationFrame(runPerformance);
    } else if (performanceFrame) {
      cancelAnimationFrame(performanceFrame);
      performanceFrame = 0;
      lastFrame = 0;
    }
  }

  function refresh(animateProjection = false) {
    for (const label of sliderValues) {
      const slider = controls.get(label.dataset.labSlider!)!;
      const unit = label.dataset.unit ?? '';
      label.textContent = slider.value + unit;
      if (unit) slider.setAttribute('aria-valuetext', label.textContent);
    }
    const map = getWorld(number('detail', 1));
    const camera = getCamera(map);
    switch (chapter) {
      case 1: {
        worldMap(canvas('map'), map, camera);
        draw(map, camera);
        const sector = map.sectorAt(camera.x, camera.y);
        readout('pose', `${coordinates(camera)} · ${number('yaw', 0)}°`);
        readout('vector', coordinates({ x: Math.cos(camera.angle), y: Math.sin(camera.angle) }));
        readout(
          'sector',
          sector
            ? `#${sector.id} · floor ${sector.floor} / ceiling ${sector.ceiling}`
            : 'Outside map',
        );
        break;
      }
      case 2:
        drawPerspective();
        break;
      case 3: {
        const stats = draw(map, camera, { mode: mode() });
        const colors = new Map(map.walls.map((wall) => [wall.id, labPalette.inactive]));
        for (const id of stats.rejectedIds) colors.set(id, labPalette.red);
        for (const id of stats.projectedIds) colors.set(id, labPalette.teal);
        worldMap(canvas('map'), map, camera, colors);
        readout('tested', `${stats.tested} tests · ${map.walls.length} source`);
        readout('rejected', stats.rejected);
        readout('projected', stats.projected);
        readout('visibility', `${stats.visibilityMs.toFixed(2)} ms`);
        readout('frameMs', `${stats.frameMs.toFixed(2)} ms`);
        break;
      }
      case 4:
        drawTraversal(camera);
        break;
      case 5:
        drawProjection(camera, animateProjection);
        break;
      case 6: {
        const stats = draw(map, camera, {
          style: value('style', 'textured') as RenderOptions['style'],
          planes: checked('planes'),
          shade: checked('shade'),
          sprites: checked('sprites') ? sprites : [],
        });
        readout('columns', stats.columns);
        readout('projected', stats.projected);
        break;
      }
      case 7: {
        const resolution = number('resolution', 320);
        if (frame.width !== resolution) {
          frame.width = resolution;
          frame.height = Math.round((resolution * 5) / 8);
        }
        performanceReadout(draw(map, camera, { mode: mode() }));
        break;
      }
    }
    updatePlayback();
  }

  function pauseSteps() {
    if (stepTimer !== undefined) window.clearInterval(stepTimer);
    stepTimer = undefined;
    updatePlayback();
  }

  function advance(next: number) {
    const previous = step;
    step = Math.max(0, Math.min(next, stepLimit));
    refresh(chapter === 5 && step === previous + 1 && !reduceMotion.matches);
    if (!reduceMotion.matches && chapter === 4) {
      canvas('tree').animate([{ opacity: 0.6 }, { opacity: 1 }], {
        duration: 180,
        easing: 'ease-out',
      });
    }
  }

  function action(name: string) {
    if (chapter === 7) {
      performanceRunning = name === 'play';
      updatePlayback();
      syncPerformance();
      return;
    }
    pauseSteps();
    if (name === 'play') {
      if (step >= stepLimit) advance(0);
      stepTimer = window.setInterval(
        () => {
          advance(step + 1);
          if (step >= stepLimit) pauseSteps();
        },
        chapter === 4 ? 360 : 1100,
      );
      updatePlayback();
    } else if (name === 'next') advance(step + 1);
    else if (name === 'previous') advance(step - 1);
    else if (name === 'reset') advance(0);
  }

  root.addEventListener(
    'input',
    (event) => {
      const input = event.target as HTMLInputElement | HTMLSelectElement;
      if (!input.dataset.labControl) return;
      if (chapter === 4 || input.dataset.labControl === 'wall') {
        pauseSteps();
        step = 0;
      }
      if (chapter === 7) {
        samples.length = 0;
        lastFrame = 0;
      }
      refresh();
    },
    listener,
  );

  for (const control of root.querySelectorAll<HTMLButtonElement>('[data-lab-action]')) {
    control.addEventListener('click', () => action(control.dataset.labAction!), listener);
  }

  if (chapter === 1 || chapter === 4 || chapter === 5) {
    const map = canvas('map');
    const space = mapSpace(map, world.width, world.height);
    function onMap(event: PointerEvent) {
      const rect = map.getBoundingClientRect();
      const point = space.world({
        x: ((event.clientX - rect.left) * map.width) / rect.width,
        y: ((event.clientY - rect.top) * map.height) / rect.height,
      });
      if (chapter === 5 && wallSelect) {
        let closest = 11 / space.scale;
        let selected: Wall | undefined;
        for (const wall of world.walls) {
          const distance = segmentDistance(point, wall);
          if (distance < closest) {
            closest = distance;
            selected = wall;
          }
        }
        if (!selected) return;
        wallSelect.value = String(selected.id);
        pauseSteps();
        step = 0;
      } else {
        controls.get('x')!.value = point.x.toFixed(1);
        controls.get('y')!.value = point.y.toFixed(1);
        if (chapter === 4) {
          pauseSteps();
          step = 0;
        }
      }
      refresh();
    }
    map.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0) return;
        if (chapter !== 5) map.setPointerCapture(event.pointerId);
        onMap(event);
      },
      listener,
    );
    if (chapter !== 5) {
      map.addEventListener(
        'pointermove',
        (event) => {
          if (map.hasPointerCapture(event.pointerId)) onMap(event);
        },
        listener,
      );
    }
  }

  let observer: IntersectionObserver | undefined;
  if (chapter === 4 || chapter === 5 || chapter === 7) {
    observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (chapter === 7) syncPerformance();
      else if (!inView) pauseSteps();
    });
    observer.observe(chapter === 7 ? canvas('chart') : root);
    document.addEventListener(
      'visibilitychange',
      () => {
        if (chapter === 7) syncPerformance();
        else if (document.hidden) pauseSteps();
      },
      listener,
    );
  }

  refresh();
  root.dataset.ready = 'true';
  return () => {
    lifecycle.abort();
    observer?.disconnect();
    pauseSteps();
    cancelAnimationFrame(performanceFrame);
    cancelAnimationFrame(projectionAnimation);
  };
}

export function mountDoomLabs() {
  const roots = [...document.querySelectorAll<HTMLElement>('[data-doom-lab]')];
  let teardown = roots.map(mountLab);
  window.addEventListener('pagehide', () => {
    for (const unmount of teardown) unmount();
    teardown = [];
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) teardown = roots.map(mountLab);
  });
}
