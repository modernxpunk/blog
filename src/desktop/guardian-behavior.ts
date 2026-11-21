import sequence from '../assets/desktop/moonlit-lake/guardian-wingbeat.json';
import { guardianWing } from './guardian-wing';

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
    restEyes();
    rig.setAttribute('data-sleeping', '');
  }

  function wake() {
    if (!enabled) return;
    lastInput = performance.now();
    rig.removeAttribute('data-sleeping');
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
    cancelAnimationFrame(flapFrame);
    flapFrame = 0;
    rig.removeAttribute('data-flapping');
    rig.removeAttribute('data-wing-sequence-playing');
    rig.style.removeProperty('--wing-force');
    image.style.removeProperty('transform');
  }

  async function flap() {
    const version = generation;
    const hasFrames = await wing.prepare();
    if (version !== generation) return;
    const start = performance.now();
    let last = -1;
    rig.setAttribute('data-flapping', '');
    rig.toggleAttribute('data-wing-sequence-playing', hasFrames);
    const paint = (now: number) => {
      const frame = Math.max(0, Math.floor(((now - start) * sequence.fps) / 1000));
      if (frame >= sequence.recoil.length) {
        resetWing();
        if (--pending > 0) void flap();
        return;
      }
      if (frame !== last) {
        last = frame;
        const force = sequence.recoil[frame];
        rig.style.setProperty('--wing-force', String(force));
        if (hasFrames) wing.show(frame);
        else image.style.transform = `rotate(${-24 * force}deg) scaleX(${1 + 0.16 * force})`;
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
      if (++clicks % 5 === 1) void wing.prepare();
      if (clicks % 5 === 0 && ++pending === 1) void flap();
    },
    listen,
  );

  function setEnabled(next: boolean) {
    if (enabled === next) return;
    enabled = next;
    if (enabled) {
      wake();
      return;
    }
    clearTimeout(idleTimer);
    idleTimer = pending = 0;
    rig.removeAttribute('data-sleeping');
    restEyes();
    resetWing();
    generation++;
    wing.release();
  }
  signal.addEventListener('abort', () => setEnabled(false), { once: true });
  return setEnabled;
}
