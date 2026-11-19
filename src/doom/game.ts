import {
  clipWall,
  distanceToWall,
  project,
  Renderer,
  type Camera,
  type Point,
  type RenderStats,
  type Sprite,
} from './engine';
import { ClassicAudio } from './classic-audio';
import { ammoTypes, type Weapon } from './classic-rules';
import { hudDigits } from './remaster-hud';
import { Simulation, simulationStep } from './simulation';

type Phase = 'ready' | 'playing' | 'paused' | 'won' | 'lost';
const bindings = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA'],
  right: ['KeyD'],
  turnLeft: ['ArrowLeft'],
  turnRight: ['ArrowRight'],
  fire: ['Space'],
  use: ['KeyE'],
  run: ['ShiftLeft', 'ShiftRight'],
};
type Action = keyof typeof bindings;
const actions = Object.values(bindings).flat();
const degrees = 180 / Math.PI;
const weaponSlots = ['fist', 'pistol', 'shotgun', 'chaingun', 'rocket', 'plasma', 'bfg'] as const;
const keyColors = ['blue', 'yellow', 'red'] as const;
const faceLooks = ['center', 'left', 'center', 'right'] as const;
const saveKey = 'doom-relay-save-v1';

export function mountGame(root: HTMLElement) {
  const get = <T extends HTMLElement | SVGElement = HTMLElement>(name: string) =>
    root.querySelector<T>(`[data-game-${name}]`)!;
  const windowed = root.hasAttribute('data-game-windowed');
  const embedded = windowed && window.parent !== window;
  const viewport = get('viewport');
  const canvas = get<HTMLCanvasElement>('view');
  const overlay = get('overlay');
  const prompt = get('message');
  const menuTitle = get('menu-title');
  const menuExtra = get('menu-extra');
  const menuRestart = get<HTMLButtonElement>('menu-restart');
  const mainMenu = get('main-menu');
  const setup = get<HTMLFormElement>('setup');
  const settings = get('settings');
  const intermission = get('intermission');
  const episode = get<HTMLSelectElement>('episode');
  const difficulty = get<HTMLSelectElement>('difficulty');
  const load = get<HTMLButtonElement>('load');
  const menuSave = get('menu-save');
  const menuEnd = get('menu-end');
  const sound = get<HTMLInputElement>('sound');
  const crosshair = get<HTMLInputElement>('crosshair');
  const start = get<HTMLButtonElement>('start');
  const pauseButton = get<HTMLButtonElement>('pause');
  const touchControls = get<HTMLFieldSetElement>('touch-controls');
  const runToggle = get<HTMLButtonElement>('run-toggle');
  const restart = get<HTMLButtonElement>('restart');
  const fullscreen = get<HTMLButtonElement>('fullscreen');
  const resolution = get<HTMLSelectElement>('resolution');
  const minimap = get<HTMLInputElement>('minimap');
  const inspector = get<HTMLInputElement>('inspector');
  const telemetry = get('telemetry');
  const readouts = get('readouts');
  const map = get<HTMLCanvasElement>('map');
  const wallSelect = get<HTMLSelectElement>('wall');
  const weapon = get<SVGSVGElement>('weapon');
  const weaponSelect = get<HTMLSelectElement>('weapon-select');
  const automap = get('automap');
  const automapView = get<HTMLCanvasElement>('automap-view');
  const mapToggle = get<HTMLButtonElement>('map-toggle');
  if (embedded) {
    root.dataset.gameEmbedded = '';
    viewport.append(pauseButton, mapToggle);
  }
  const setAmmo = bindCounter('ammo');
  const setHealth = bindCounter('health');
  const setArmor = bindCounter('armor');
  const setShots = bindCounter('shots');
  const arms = weaponSlots.slice(1).map((id) => ({
    id,
    cell: root.querySelector<HTMLElement>(`[data-game-arm="${id}"]`)!,
  }));
  const keyCells = keyColors.map((color) => ({
    color,
    cell: root.querySelector<HTMLElement>(`[data-game-key="${color}"]`)!,
  }));
  const reserves = ammoTypes.map((type) => {
    const row = root.querySelector<HTMLElement>(`[data-game-reserve="${type}"]`)!;
    return {
      type,
      current: row.querySelector<HTMLElement>('[data-current]')!,
      limit: row.querySelector<HTMLElement>('[data-limit]')!,
    };
  });
  const gates = Array.from(root.querySelectorAll<HTMLElement>('[data-game-gate]'), (lamp) => ({
    lamp,
    id: Number(lamp.dataset.gameGate),
  }));
  const status = get('status');
  const position = get('position');
  const cameraReadout = get('camera');
  const timing = get('timing');
  const visible = get('visible');
  const traversal = get('traversal');
  const projection = get('projection');
  const ctx = map.getContext('2d');
  const automapContext = automapView.getContext('2d');
  if (!canvas.getContext('2d') || !ctx || !automapContext) {
    prompt.textContent = 'This browser could not start Canvas 2D.';
    start.disabled = true;
    restart.disabled = true;
    return;
  }

  const renderer = new Renderer(canvas);
  const audio = new ClassicAudio();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const keyCodes = new Set<string>();
  const held = new Set<Action>();
  const queued = new Map<Action, number>();
  const discovered = new Set<number>();
  const visibleWalls = new Set<number>();
  let scale = 1;
  let left = 0;
  let top = 0;
  const mapX = (x: number) => left + x * scale;
  const mapY = (y: number) => top + y * scale;
  const mapBackground = document.createElement('canvas');
  mapBackground.width = map.width;
  mapBackground.height = map.height;
  const background = mapBackground.getContext('2d')!;
  const sectorColors = ['#21302e', '#253734', '#2d3d38', '#30453d', '#384b42'];
  let game = new Simulation();
  const camera = { ...game.camera };
  let phase: Phase = 'ready';
  let frame = 0;
  let previousTime = 0;
  let accumulator = 0;
  let lastReadout = -Infinity;
  let locked = false;
  let touchRun = false;
  let touch: { id: number; x: number } | undefined;
  let selected: number | undefined;
  let dragYaw = 0;
  let menuPage: 'main' | 'setup' | 'settings' = 'main';
  let mapZoom = 1;
  let expandedMap = false;
  let mapPanX = 0;
  let mapPanY = 0;
  let mapDrag: { id: number; x: number; y: number } | undefined;
  fullscreen.disabled = !document.fullscreenEnabled;

  function buildMap() {
    const { world } = game;
    scale = Math.min((map.width - 32) / world.width, (map.height - 32) / world.height);
    left = (map.width - scale * world.width) / 2;
    top = (map.height - scale * world.height) / 2;
    background.fillStyle = '#101918';
    background.fillRect(0, 0, map.width, map.height);
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        const sector = world.sectorAt(x, y);
        if (!sector) continue;
        background.fillStyle = sectorColors[sector.id % sectorColors.length];
        background.fillRect(mapX(x), mapY(y), scale + 0.2, scale + 0.2);
      }
    }
    selected = undefined;
    wallSelect.length = 1;
    for (const wall of world.walls) {
      wallSelect.add(
        new Option(`Wall ${wall.id}${wall.door ? ' · Gate ' + wall.door : ''}`, String(wall.id)),
      );
    }
  }

  function text(element: HTMLElement, value: string | number) {
    const next = String(value);
    if (element.textContent !== next) element.textContent = next;
  }

  function bindCounter(name: 'health' | 'shots' | 'ammo' | 'armor') {
    const value = get(name);
    const svg = root.querySelector<SVGSVGElement>(`[data-hud-digits="${name}"]`)!;
    const shape = svg.querySelector('path')!;
    return (next: number | null) => {
      if (next === null) {
        svg.setAttribute('hidden', '');
        text(value, '—');
        return;
      }
      svg.removeAttribute('hidden');
      if (value.textContent === String(next)) return;
      const { path, viewBox } = hudDigits(next, name === 'health' || name === 'armor');
      text(value, next);
      svg.setAttribute('viewBox', viewBox);
      shape.setAttribute('d', path);
    };
  }

  function drawMap(
    context: CanvasRenderingContext2D,
    stats: RenderStats,
    sprites: Sprite[],
    camera: Camera,
  ) {
    visibleWalls.clear();
    for (const id of stats.visible) visibleWalls.add(id);
    context.drawImage(mapBackground, 0, 0);
    context.fillStyle = 'rgb(131 200 184 / 22%)';
    context.beginPath();
    context.moveTo(mapX(camera.x), mapY(camera.y));
    for (const side of [-1, 1]) {
      const bearing = camera.angle + (camera.fov / 2) * side;
      context.lineTo(
        mapX(camera.x + Math.cos(bearing) * 3.8),
        mapY(camera.y + Math.sin(bearing) * 3.8),
      );
    }
    context.closePath();
    context.fill();
    for (const wall of game.world.walls) {
      context.strokeStyle = '#748a81';
      context.lineWidth = 1;
      if (visibleWalls.has(wall.id)) context.strokeStyle = '#83c8b8';
      if (wall.door !== undefined) {
        context.strokeStyle = (game.doors.get(wall.door) ?? 0) >= 0.82 ? '#a9bd8a' : '#ff7867';
      }
      if (inspector.checked && selected === wall.id) {
        context.strokeStyle = '#ffdd70';
        context.lineWidth = 3.5;
      }
      context.beginPath();
      context.moveTo(mapX(wall.a.x), mapY(wall.a.y));
      context.lineTo(mapX(wall.b.x), mapY(wall.b.y));
      context.stroke();
    }
    for (const sprite of sprites) {
      context.fillStyle = sprite.kind === 'enemy' ? '#f16d58' : '#94ddaf';
      context.fillRect(mapX(sprite.x) - 2, mapY(sprite.y) - 2, 4, 4);
    }
    context.fillStyle = '#f4ba70';
    context.beginPath();
    context.arc(mapX(camera.x), mapY(camera.y), 3.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawAutomap(context: CanvasRenderingContext2D) {
    const { width, height } = automapView;
    const { world, camera: player } = game;
    const unit = Math.min(width / world.width, height / world.height) * 0.87 * mapZoom;
    const playerX = width / 2 + mapPanX;
    const playerY = height / 2 + mapPanY;
    const offsetX = playerX - player.x * unit;
    const offsetY = playerY - player.y * unit;
    context.fillStyle = '#100b0a';
    context.fillRect(0, 0, width, height);
    for (const wall of world.walls) {
      if (!discovered.has(wall.id)) continue;
      context.strokeStyle = wall.door ? '#bcb065' : wall.front && wall.back ? '#917454' : '#d64b37';
      context.beginPath();
      context.moveTo(offsetX + wall.a.x * unit, offsetY + wall.a.y * unit);
      context.lineTo(offsetX + wall.b.x * unit, offsetY + wall.b.y * unit);
      context.stroke();
    }
    context.save();
    context.translate(playerX, playerY);
    context.rotate(player.angle);
    context.strokeStyle = '#fff0ba';
    context.beginPath();
    context.moveTo(-5, -4);
    context.lineTo(6, 0);
    context.lineTo(-5, 4);
    context.lineTo(-2, 0);
    context.closePath();
    context.stroke();
    context.restore();
  }

  function setAutomap(open: boolean) {
    automap.hidden = !open;
    mapToggle.setAttribute('aria-pressed', String(open));
    mapDrag = undefined;
    keyCodes.clear();
    held.clear();
    queued.clear();
    dragYaw = 0;
    if (open && document.pointerLockElement === canvas) document.exitPointerLock();
    if (open) drawAutomap(automapContext!);
  }

  function adjustMap(zoom: number, dx = 0, dy = 0) {
    mapZoom = Math.max(0.5, Math.min(6, mapZoom * zoom));
    const extent = automapView.width * mapZoom;
    mapPanX = Math.max(-extent, Math.min(extent, mapPanX + dx));
    mapPanY = Math.max(-extent, Math.min(extent, mapPanY + dy));
    drawAutomap(automapContext!);
  }

  function resetMap() {
    mapZoom = 1;
    mapPanX = 0;
    mapPanY = 0;
    if (!automap.hidden) drawAutomap(automapContext!);
  }

  function replaceGame(next: Simulation) {
    game = next;
    discovered.clear();
    expandedMap = false;
    resetMap();
    buildMap();
  }

  function setWeaponPosition(name: string, offset: number) {
    const value = `${Math.round(offset * 100)}%`;
    if (weapon.style.getPropertyValue(name) !== value) weapon.style.setProperty(name, value);
  }

  function render(now = performance.now(), refresh = false) {
    const sprites = game.activeSprites();
    const { world } = game;
    Object.assign(camera, game.camera);
    if (!reduceMotion.matches) camera.z += game.viewBob;
    camera.fov =
      2 * Math.atan((Math.tan(game.camera.fov / 2) * canvas.width) / (canvas.height * 1.6));
    const stats = renderer.draw(world, camera, {
      sprites,
      doors: game.doors,
      time: game.elapsed,
      shade: !game.fullLight,
      selectedWall: inspector.checked ? selected : undefined,
    });
    if (phase === 'playing') {
      for (const id of stats.visible) discovered.add(id);
      if (game.mapRevealed && !expandedMap) {
        for (const wall of world.walls) {
          if (wall.front?.id !== 9 && wall.back?.id !== 9) discovered.add(wall.id);
        }
        expandedMap = true;
      }
    }
    if (!automap.hidden) drawAutomap(automapContext!);
    setAmmo(game.currentAmmo);
    setHealth(game.health);
    setArmor(game.armor);
    setShots(game.shots);
    for (const { cell, id } of arms) {
      const owned = game.weapons.has(id);
      if (cell.hasAttribute('data-owned') === owned) continue;
      cell.toggleAttribute('data-owned', owned);
    }
    for (const { cell, color } of keyCells) {
      const owned = game.keys.has(color);
      if (cell.hasAttribute('data-owned') === owned) continue;
      cell.toggleAttribute('data-owned', owned);
      cell.setAttribute('aria-label', `${color} key ${owned ? 'held' : 'missing'}`);
    }
    for (const { current, limit, type } of reserves) {
      text(current, game.ammo[type]);
      text(limit, game.ammoLimits[type]);
    }
    for (const option of weaponSelect.options) {
      option.disabled = !game.weapons.has(option.value as Weapon);
    }
    if (root.dataset.weapon !== game.weapon) {
      root.dataset.weapon = game.weapon;
      weaponSelect.value = game.weapon;
    }
    setWeaponPosition('--weapon-x', game.weaponBobX);
    setWeaponPosition('--weapon-y', game.weaponBobY);
    setWeaponPosition('--weapon-drop', game.weaponOffset);
    setWeaponPosition('--weapon-recoil', game.weaponRecoil * 0.08);
    const face = faceLooks[Math.floor(game.elapsed * 1.1) % faceLooks.length];
    if (root.dataset.faceLook !== face) root.dataset.faceLook = face;
    for (const { lamp, id } of gates) {
      const open = (game.doors.get(id) ?? 0) >= 0.82;
      if (lamp.hasAttribute('data-open') === open) continue;
      lamp.toggleAttribute('data-open', open);
      lamp.setAttribute('aria-label', `Gate ${id} ${open ? 'open' : 'closed'}`);
    }
    text(status, phase === 'ready' ? 'Station offline' : game.message);
    root.toggleAttribute('data-firing', game.fireFlash > 0 && phase === 'playing');
    root.toggleAttribute('data-recoiling', game.weaponRecoil > 0.55 && phase === 'playing');
    root.toggleAttribute('data-damage', game.damageFlash > 0 && phase === 'playing');
    root.toggleAttribute('data-low-health', game.health <= 36);
    if (telemetry.hidden) return;
    drawMap(ctx!, stats, sprites, camera);
    if (!inspector.checked || (!refresh && now - lastReadout < 100)) return;
    lastReadout = now;
    text(position, `(${camera.x.toFixed(2)}, ${camera.y.toFixed(2)}, ${camera.z.toFixed(2)})`);
    text(
      cameraReadout,
      `${Math.round((camera.angle * degrees + 360) % 360)}° / ${Math.round(camera.fov * degrees)}°`,
    );
    text(timing, `${stats.frameMs.toFixed(2)} ms · visibility ${stats.visibilityMs.toFixed(2)} ms`);
    text(visible, `${visibleWalls.size} / ${world.walls.length} · ${stats.columns} columns`);
    const nodes = stats.traversal.slice(0, 8).join(' › ');
    text(
      traversal,
      `${nodes}${stats.traversal.length > 8 ? ' …' : ''} (${stats.traversal.length} nodes)`,
    );
    const wall = selected === undefined ? undefined : world.walls[selected];
    if (!wall) {
      text(projection, 'Choose a wall');
      return;
    }
    const clipped = clipWall(wall, camera);
    if (!clipped) {
      text(projection, `Wall ${wall.id} outside frustum`);
      return;
    }
    const xA = project(clipped.a, camera.z, camera, canvas.width, canvas.height).x;
    const xB = project(clipped.b, camera.z, camera, canvas.width, canvas.height).x;
    text(
      projection,
      `Wall ${wall.id} · x ${Math.floor(Math.min(xA, xB))}–${Math.ceil(Math.max(xA, xB))} · z ${Math.min(clipped.a.depth, clipped.b.depth).toFixed(2)}`,
    );
  }

  function changePhase(next: Phase) {
    phase = next;
    root.dataset.gameState = next;
    overlay.hidden = next === 'playing';
    menuExtra.hidden = next !== 'paused';
    menuSave.hidden = next !== 'paused';
    menuEnd.hidden = next === 'ready';
    touchControls.disabled = next !== 'playing';
    mapToggle.disabled = next !== 'playing';
    pauseButton.disabled = next !== 'playing' && next !== 'paused';
    audio.setMusic(next === 'playing');
    text(pauseButton, next === 'paused' ? 'Resume' : 'Pause');
    text(
      start,
      next === 'paused'
        ? 'Resume mission'
        : next === 'won'
          ? 'Continue'
          : next === 'lost'
            ? 'Try again'
            : 'Start mission',
    );
    showMenu('main');
    root.removeAttribute('data-moving');
    if (next === 'playing') return;
    setAutomap(false);
    touch = undefined;
    cancelAnimationFrame(frame);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function showMenu(page: typeof menuPage) {
    menuPage = page;
    mainMenu.hidden = page !== 'main';
    setup.hidden = page !== 'setup';
    settings.hidden = page !== 'settings';
    intermission.hidden = phase !== 'won' || page !== 'main';
    const level = `E${game.episode}M${game.map}`;
    const messages = {
      ready: 'Clear the station, then find the exit.',
      playing: '',
      paused: `${level} · Mission paused`,
      won: game.secretExit ? 'Secret exit found' : 'Level complete',
      lost: 'Restart to try again.',
    };
    const titles = {
      ready: 'Relay Station 04',
      playing: '',
      paused: 'Paused',
      won: `${level} finished`,
      lost: 'You died',
    };
    text(
      menuTitle,
      page === 'setup' ? 'New game' : page === 'settings' ? 'Options' : titles[phase],
    );
    text(prompt, page === 'main' ? messages[phase] : '');
    if (!intermission.hidden) {
      const { kills, totalKills, items, totalItems, secrets, totalSecrets, time } = game.stats;
      text(get('kills'), `${kills} / ${totalKills}`);
      text(get('items'), `${items} / ${totalItems}`);
      text(get('secrets'), `${secrets} / ${totalSecrets}`);
      text(get('time'), `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`);
    }
  }

  function active(action: Action) {
    return (
      held.has(action) || queued.has(action) || bindings[action].some((code) => keyCodes.has(code))
    );
  }

  function tick(now: number) {
    if (phase !== 'playing') return;
    accumulator += Math.min(0.1, (now - previousTime) / 1000);
    previousTime = now;
    while (accumulator >= simulationStep) {
      accumulator -= simulationStep;
      game.rotate(dragYaw);
      dragYaw = 0;
      const { x, y } = game.camera;
      game.tick({
        forward: Number(active('forward')) - Number(active('back')),
        strafe: Number(active('right')) - Number(active('left')),
        turn: Number(active('turnRight')) - Number(active('turnLeft')),
        fire: active('fire'),
        run: touchRun || active('run'),
      });
      for (const { kind, at } of game.sounds) audio.play(kind, game.camera, at);
      game.sounds.length = 0;
      root.toggleAttribute('data-moving', x !== game.camera.x || y !== game.camera.y);
      for (const [action, ticks] of queued) {
        if (action === 'fire' && game.weaponOffset > 0) continue;
        if (ticks <= 1) queued.delete(action);
        else queued.set(action, ticks - 1);
      }
      if (game.outcome) {
        changePhase(game.outcome);
        start.focus({ preventScroll: true });
        render(now, true);
        return;
      }
    }
    render(now);
    frame = requestAnimationFrame(tick);
  }

  function play(reset = false) {
    cancelAnimationFrame(frame);
    if (reset || phase === 'lost') {
      replaceGame(
        new Simulation({ episode: game.episode, map: game.map, difficulty: game.difficulty }),
      );
    }
    keyCodes.clear();
    held.clear();
    queued.clear();
    audio.resume();
    changePhase('playing');
    previousTime = performance.now();
    accumulator = 0;
    if (windowed) window.scrollTo({ top: 0, behavior: 'instant' });
    else viewport.scrollIntoView({ block: 'start', behavior: 'instant' });
    canvas.focus({ preventScroll: true });
    render(previousTime, true);
    frame = requestAnimationFrame(tick);
  }

  function pause(focusPrompt = false) {
    if (phase !== 'playing') return;
    changePhase('paused');
    if (focusPrompt) start.focus({ preventScroll: true });
    render(performance.now(), true);
  }

  start.addEventListener(
    'click',
    () => {
      if (phase === 'won') {
        const next = game.nextLevel();
        if (!next) {
          endGame();
          return;
        }
        replaceGame(next);
      }
      play();
    },
    options,
  );
  restart.addEventListener('click', () => play(true), options);
  menuRestart.addEventListener('click', () => play(true), options);
  get('new-game').addEventListener(
    'click',
    () => {
      showMenu('setup');
      episode.focus();
    },
    options,
  );
  get('options').addEventListener(
    'click',
    () => {
      showMenu('settings');
      sound.focus();
    },
    options,
  );
  for (const back of root.querySelectorAll<HTMLButtonElement>('[data-game-menu-back]')) {
    back.addEventListener(
      'click',
      () => {
        showMenu('main');
        start.focus();
      },
      options,
    );
  }
  setup.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      replaceGame(
        new Simulation({ episode: Number(episode.value), difficulty: Number(difficulty.value) }),
      );
      play();
    },
    options,
  );
  sound.addEventListener(
    'change',
    () => {
      audio.setMuted(!sound.checked);
      if (sound.checked) audio.resume();
    },
    options,
  );
  crosshair.addEventListener(
    'change',
    () => {
      root.toggleAttribute('data-crosshair', crosshair.checked);
    },
    options,
  );
  get('save').addEventListener(
    'click',
    () => {
      try {
        localStorage.setItem(
          saveKey,
          JSON.stringify({ level: game.snapshot(), walls: [...discovered] }),
        );
        text(prompt, 'Game saved in this browser.');
      } catch {
        text(prompt, 'Save failed. Check whether this browser allows local storage.');
      }
    },
    options,
  );
  load.addEventListener(
    'click',
    () => {
      try {
        const data = localStorage.getItem(saveKey);
        if (!data) {
          text(prompt, 'No saved game in this browser.');
          return;
        }
        const saved = JSON.parse(data) as { level?: unknown; walls?: unknown } | null;
        const restored = Simulation.restore(saved?.level);
        if (!Array.isArray(saved?.walls) || saved.walls.length > restored.world.walls.length) {
          throw new Error('Invalid automap');
        }
        for (const id of saved.walls) {
          if (!Number.isInteger(id) || restored.world.walls[id]?.id !== id) {
            throw new Error('Invalid automap wall');
          }
        }
        replaceGame(restored);
        for (const id of saved.walls) discovered.add(id);
        changePhase('paused');
        play();
      } catch {
        text(prompt, 'This saved game could not be loaded.');
      }
    },
    options,
  );
  function endGame() {
    replaceGame(new Simulation());
    changePhase('ready');
    start.focus({ preventScroll: true });
    render(performance.now(), true);
  }
  get('end').addEventListener('click', endGame, options);
  runToggle.addEventListener(
    'click',
    () => {
      touchRun = !touchRun;
      runToggle.setAttribute('aria-pressed', String(touchRun));
    },
    options,
  );
  weaponSelect.addEventListener(
    'change',
    () => {
      if (phase === 'playing') game.selectWeapon(weaponSelect.value as Weapon);
    },
    options,
  );
  mapToggle.addEventListener(
    'click',
    () => {
      if (phase !== 'playing') return;
      setAutomap(automap.hasAttribute('hidden'));
      canvas.focus({ preventScroll: true });
    },
    options,
  );
  get('map-out').addEventListener('click', () => adjustMap(0.8), options);
  get('map-in').addEventListener('click', () => adjustMap(1.25), options);
  get('map-center').addEventListener('click', resetMap, options);
  get('map-close').addEventListener(
    'click',
    () => {
      setAutomap(false);
      canvas.focus({ preventScroll: true });
    },
    options,
  );
  automapView.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return;
      mapDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      automapView.setPointerCapture(event.pointerId);
    },
    options,
  );
  automapView.addEventListener(
    'pointermove',
    (event) => {
      if (!mapDrag || mapDrag.id !== event.pointerId) return;
      const factor = automapView.width / automapView.clientWidth;
      adjustMap(1, (event.clientX - mapDrag.x) * factor, (event.clientY - mapDrag.y) * factor);
      mapDrag.x = event.clientX;
      mapDrag.y = event.clientY;
    },
    options,
  );
  automapView.addEventListener('lostpointercapture', () => (mapDrag = undefined), options);
  pauseButton.addEventListener(
    'click',
    () => (phase === 'playing' ? pause(true) : play()),
    options,
  );
  fullscreen.addEventListener(
    'click',
    async () => {
      try {
        if (document.fullscreenElement === root) await document.exitFullscreen();
        else await root.requestFullscreen();
      } catch {
        game.message = 'Fullscreen unavailable';
        text(status, game.message);
      }
    },
    options,
  );
  document.addEventListener(
    'fullscreenchange',
    () => {
      const entered = document.fullscreenElement === root;
      text(fullscreen, entered ? 'Exit fullscreen' : 'Fullscreen');
      if (entered && phase === 'playing') canvas.focus({ preventScroll: true });
    },
    options,
  );
  resolution.addEventListener(
    'change',
    () => {
      canvas.width = Number(resolution.value);
      canvas.height = Math.round((canvas.width * 15) / 32);
      render(performance.now(), true);
    },
    options,
  );

  function toggleTelemetry() {
    readouts.hidden = !inspector.checked;
    telemetry.hidden = !minimap.checked && !inspector.checked;
    render(performance.now(), true);
  }

  minimap.addEventListener('change', toggleTelemetry, options);
  inspector.addEventListener('change', toggleTelemetry, options);
  wallSelect.addEventListener(
    'change',
    () => {
      selected = wallSelect.value ? Number(wallSelect.value) : undefined;
      render(performance.now(), true);
    },
    options,
  );
  map.addEventListener(
    'click',
    (event) => {
      if (!inspector.checked) return;
      const rect = map.getBoundingClientRect();
      const point: Point = {
        x: ((event.clientX - rect.left) * (map.width / rect.width) - left) / scale,
        y: ((event.clientY - rect.top) * (map.height / rect.height) - top) / scale,
      };
      let closest = 8 / scale;
      let picked: number | undefined;
      for (const wall of game.world.walls) {
        const distance = distanceToWall(point, wall);
        if (distance >= closest) continue;
        closest = distance;
        picked = wall.id;
      }
      selected = picked;
      wallSelect.value = picked === undefined ? '' : String(picked);
      render(performance.now(), true);
    },
    options,
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (phase !== 'playing') {
        if (
          event.code === 'Escape' &&
          menuPage !== 'main' &&
          root.contains(document.activeElement)
        ) {
          event.preventDefault();
          showMenu('main');
          start.focus({ preventScroll: true });
        }
        return;
      }
      if (event.code === 'Escape' && (locked || root.contains(document.activeElement))) {
        if (automap.hidden) pause(true);
        else {
          setAutomap(false);
          canvas.focus({ preventScroll: true });
        }
        return;
      }
      if (!locked && document.activeElement !== canvas) return;
      if (event.code === 'KeyM' && !event.altKey && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        if (!event.repeat) setAutomap(automap.hasAttribute('hidden'));
        return;
      }
      if (!automap.hidden) {
        if (event.code === 'Equal' || event.code === 'NumpadAdd') adjustMap(1.25);
        else if (event.code === 'Minus' || event.code === 'NumpadSubtract') adjustMap(0.8);
        else if (event.code === 'ArrowLeft') adjustMap(1, 8);
        else if (event.code === 'ArrowRight') adjustMap(1, -8);
        else if (event.code === 'ArrowUp') adjustMap(1, 0, 8);
        else if (event.code === 'ArrowDown') adjustMap(1, 0, -8);
        else return;
        event.preventDefault();
        return;
      }
      if (/^Digit[1-7]$/.test(event.code) && !event.altKey && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        if (!event.repeat) game.selectWeapon(Number(event.code.at(-1)));
        return;
      }
      if (!actions.includes(event.code)) return;
      event.preventDefault();
      if (event.code === 'KeyE' && !event.repeat) game.useDoor();
      else if (event.code !== 'KeyE') {
        if (event.code === 'Space' && !event.repeat) queued.set('fire', 2);
        keyCodes.add(event.code);
      }
    },
    options,
  );
  document.addEventListener('keyup', (event) => keyCodes.delete(event.code), options);
  canvas.addEventListener(
    'blur',
    () => {
      keyCodes.clear();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    },
    options,
  );
  root.addEventListener(
    'focusout',
    (event) => {
      if (event.relatedTarget instanceof Node && !root.contains(event.relatedTarget)) pause();
    },
    options,
  );
  document.addEventListener(
    'pointerlockchange',
    () => {
      const wasLocked = locked;
      locked = document.pointerLockElement === canvas;
      if (wasLocked && !locked && automap.hidden && document.activeElement === canvas) pause(true);
    },
    options,
  );
  document.addEventListener(
    'pointerlockerror',
    () => {
      if (document.activeElement === canvas) pointerLockUnavailable();
    },
    options,
  );
  document.addEventListener(
    'mousemove',
    (event) => {
      if (locked && phase === 'playing') dragYaw += event.movementX * 0.0026;
    },
    options,
  );
  function pointerLockUnavailable() {
    if (phase === 'playing') game.message = 'Turn with the arrow keys';
  }

  canvas.addEventListener(
    'pointerdown',
    async (event) => {
      if (phase !== 'playing' || event.button !== 0) return;
      if (locked) {
        queued.set('fire', 2);
        return;
      }
      if (event.pointerType !== 'mouse') {
        touch = { id: event.pointerId, x: event.clientX };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (!canvas.requestPointerLock) {
        pointerLockUnavailable();
        return;
      }
      try {
        await canvas.requestPointerLock();
      } catch {
        pointerLockUnavailable();
      }
    },
    options,
  );
  canvas.addEventListener(
    'pointermove',
    (event) => {
      if (!touch || touch.id !== event.pointerId) return;
      dragYaw += (event.clientX - touch.x) * 0.008;
      touch.x = event.clientX;
    },
    options,
  );
  canvas.addEventListener('lostpointercapture', () => (touch = undefined), options);

  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-game-action]')) {
    const action = button.dataset.gameAction as Action;
    const trigger = () => {
      if (phase !== 'playing') return;
      if (action === 'use') game.useDoor();
      else queued.set(action, 5);
    };
    button.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0) return;
        button.setPointerCapture(event.pointerId);
        if (action !== 'use') held.add(action);
        trigger();
      },
      options,
    );
    button.addEventListener('lostpointercapture', () => held.delete(action), options);
    button.addEventListener(
      'click',
      (event) => {
        if (event.detail === 0) trigger();
      },
      options,
    );
  }

  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && !locked && !document.fullscreenElement) pause();
  });
  observer.observe(viewport);
  document.addEventListener('visibilitychange', () => document.hidden && pause(), options);
  if (embedded) {
    window.addEventListener(
      'message',
      (event) => {
        if (
          event.source === window.parent &&
          event.origin === location.origin &&
          event.data === 'doom:pause'
        )
          pause();
      },
      options,
    );
  }
  window.addEventListener('blur', () => keyCodes.clear(), options);
  window.addEventListener(
    'pagehide',
    (event) => {
      pause();
      if (!event.persisted) {
        observer.disconnect();
        controller.abort();
        audio.dispose();
      }
    },
    options,
  );
  buildMap();
  render();
}
