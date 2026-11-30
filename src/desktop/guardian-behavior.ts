import sequence from '../assets/desktop/moonlit-lake/guardian-wingbeat.json';
import { guardianWing } from './guardian-wing';

import { wingMesh } from './wing-mesh';
import { wingMotions, wingPose, type WingMotion } from './wing-motion';

const dozeAfter = 18_000;
export function guardianBehavior(rig: HTMLElement, signal: AbortSignal) {
  const sail = rig.querySelector<HTMLElement>('[data-limb="wing"] .articulation')!;
  const image = sail.querySelector('img')!;
  const wing = guardianWing(sail.querySelector<HTMLElement>('[data-wing-sequence]')!);
  const listen = { passive: true, capture: true, signal };
  let enabled = false;
  let lastInput = 0,
    idleTimer = 0,
    gazeFrame = 0;
  let x = 0,
    y = 0,
    clicks = 0;
  let flapFrame = 0,
    pending = 0;
  let generation = 0;
  let mesh: ReturnType<typeof wingMesh>;
  let triedMesh = false;
  let idleWing = 0;
  const responses: WingMotion[] = ['flap', 'power', 'stretch'];
  let response = 0;
  function getMesh() {
    if (mesh && !mesh.available) {
      mesh.dispose();
      mesh = undefined;
    }
    if (!triedMesh && image.naturalWidth) {
      mesh = wingMesh(rig);
      triedMesh = true;
    }
    return mesh;
  }
  function scheduleIdle() {
    clearTimeout(idleWing);
    if (enabled && !rig.hasAttribute('data-sleeping'))
      idleWing = window.setTimeout(() => {
        if (!pending) void flap('idle');
      }, 6800);
  }

  function restEyes() {
    cancelAnimationFrame(gazeFrame);
    gazeFrame = 0;
    for (const prop of ['--iris-x', '--iris-y', '--gaze-yaw', '--gaze-tilt'])
      rig.style.removeProperty(prop);
  }

  function checkIdle() {
    const remaining = dozeAfter - (performance.now() - lastInput);
    if (remaining > 0) {
      idleTimer = window.setTimeout(checkIdle, remaining);
      return;
    }
    idleTimer = 0;
    clearTimeout(idleWing);
    if (!pending) resetWing();
    restEyes();
    rig.setAttribute('data-sleeping', '');
  }

  function wake() {
    if (!enabled) return;
    lastInput = performance.now();
    const asleep = rig.hasAttribute('data-sleeping');
    rig.removeAttribute('data-sleeping');
    if (asleep && !pending) void flap('awaken');
    if (!idleTimer) idleTimer = window.setTimeout(checkIdle, dozeAfter);
  }

  function look(event: PointerEvent) {
    if (!enabled || !event.isPrimary) return;
    wake();
    x = event.clientX;
    y = event.clientY;
    if (gazeFrame) return;
    gazeFrame = requestAnimationFrame(() => {
      gazeFrame = 0;
      const rect = rig.getBoundingClientRect();
      // Visible eye in the registered 1254px square, including the transparent margins.
      const dx = x - (rect.left + rect.width * 0.187);
      const dy = y - (rect.top + rect.height * 0.256);
      const horizontal = dx / Math.hypot(dx, dy * 0.25, rect.width * 0.65);
      const vertical = dy / Math.hypot(dy, dx * 0.22, rect.height * 0.65);
      rig.style.setProperty('--iris-x', horizontal * 8 + 'px');
      rig.style.setProperty('--iris-y', vertical * 5 + 'px');
      rig.style.setProperty('--gaze-yaw', horizontal * 13 + 'deg');
      rig.style.setProperty('--gaze-tilt', vertical * -8 + 'deg');
    });
  }

  function resetWing() {
    generation++;
    mesh?.rest();
    cancelAnimationFrame(flapFrame);
    flapFrame = 0;
    rig.removeAttribute('data-flapping');
    rig.removeAttribute('data-wing-sequence-playing');
    rig.style.removeProperty('--wing-force');
    image.style.removeProperty('transform');
  }

  async function flap(id: WingMotion = responses[response++ % responses.length]) {
    resetWing();
    clearTimeout(idleWing);
    const reactive = id !== 'idle' && id !== 'awaken';
    const skin = getMesh();
    const version = generation;
    const hasFrames = !skin && (await wing.prepare(id));
    if (version !== generation) return;
    const start = performance.now();
    let last = -1;
    rig.toggleAttribute('data-flapping', reactive);
    rig.toggleAttribute('data-wing-sequence-playing', hasFrames);
    const paint = (now: number) => {
      const phase = (now - start) / (1000 * wingMotions[id].duration);
      const count = sequence.frames[id as keyof typeof sequence.frames] ?? 1;
      const frame = Math.max(0, Math.min(count - 1, Math.floor(phase * count)));
      if (phase >= 1) {
        resetWing();
        if (reactive && --pending > 0) void flap();
        else scheduleIdle();
        return;
      }
      if (skin) {
        const recoil = skin.paint(id, phase, 1, 1, true);
        if (reactive) rig.style.setProperty('--wing-force', String(recoil ?? 0));
      } else if (frame !== last) {
        last = frame;
        const force = wingPose(id, phase).recoil;
        rig.style.setProperty('--wing-force', String(force));
        if (hasFrames) wing.show(frame);
      }
      flapFrame = requestAnimationFrame(paint);
    };
    paint(start);
  }

  document.addEventListener('pointermove', look, listen);
  document.addEventListener('pointerdown', look, listen);
  document.addEventListener('keydown', wake, listen);
  document.addEventListener('scroll', wake, listen);
  document.addEventListener(
    'click',
    (event) => {
      if (!enabled || event.button !== 0) return;
      wake();
      if (++clicks % 5 === 1 && !pending && !flapFrame && !getMesh())
        void wing.prepare(responses[response % responses.length]);
      if (clicks % 5 === 0 && ++pending === 1) void flap();
    },
    listen,
  );

  function setEnabled(next: boolean) {
    if (enabled === next) return;
    enabled = next;
    if (enabled) {
      wake();
      scheduleIdle();
      return;
    }
    clearTimeout(idleWing);
    clearTimeout(idleTimer);
    idleTimer = pending = 0;
    rig.removeAttribute('data-sleeping');
    restEyes();
    resetWing();
    wing.release();
    mesh?.dispose();
    mesh = undefined;
    triedMesh = false;
  }
  signal.addEventListener('abort', () => setEnabled(false), { once: true });
  return setEnabled;
}
