import { wingMesh } from '../desktop/wing-mesh';
import { wingMotions, type WingMotion } from '../desktop/wing-motion';

const form = document.querySelector('form')!;
const input = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
const choices = [...document.querySelectorAll<HTMLSelectElement>('[data-variant]')];
const rigs = [...document.querySelectorAll<HTMLElement>('[data-guardian]')];
const status = form.querySelector<HTMLElement>('[role=status]')!;
const play = form.querySelector<HTMLButtonElement>('[data-play]')!;
const settings = ['speed', 'intensity', 'amplitude', 'duration'] as const;
const storage = 'modernpunk-guardian-study-v1';
const defaults = {
  speed: 1,
  intensity: 1,
  amplitude: 1,
  duration: wingMotions.flap.duration,
  variants: ['flap', 'power'],
  loop: true,
};
function restore(raw: unknown) {
  const v = raw as Partial<typeof defaults> | null;
  for (const k of settings) {
    const control = input(k);
    const n = v?.[k];
    control.value = String(typeof n === 'number' && Number.isFinite(n) ? n : defaults[k]);
  }
  for (const [i, select] of choices.entries()) {
    const id = v?.variants?.[i];
    select.value = id && Object.hasOwn(wingMotions, id) ? id : defaults.variants[i];
  }
  input('loop').checked = typeof v?.loop === 'boolean' ? v.loop : true;
}
function preset() {
  return {
    variants: choices.map((s) => s.value),
    loop: input('loop').checked,
    ...Object.fromEntries(settings.map((k) => [k, input(k).valueAsNumber])),
  };
}
async function init() {
  await Promise.all(
    rigs.flatMap((r) =>
      [...r.querySelectorAll('img')].map((img) => {
        img.src = img.dataset.src!;
        return img.decode();
      }),
    ),
  );
  const meshes = rigs.map(wingMesh);
  if (meshes.some((m) => !m)) {
    status.textContent = 'WebGL is unavailable. Enable graphics acceleration to inspect the rig.';
    for (const el of form.elements) (el as HTMLInputElement).disabled = true;
    return;
  }
  const library = new Map<string, unknown>();
  const saved = form.querySelector<HTMLSelectElement>('[data-presets]')!;
  function list() {
    saved.length = 1;
    for (const name of library.keys()) saved.add(new Option(name, name));
  }
  try {
    const stored = JSON.parse(localStorage.getItem(storage) ?? 'null');
    for (const pair of stored?.presets ?? [])
      if (Array.isArray(pair) && typeof pair[0] === 'string') library.set(pair[0], pair[1]);
    list();
    saved.value = stored?.active ?? '';
    input('presetName').value = saved.value;
    restore(library.get(saved.value));
  } catch {
    restore(null);
  }
  let phase = 0,
    request = 0,
    last = 0;
  const timeline = input('frame');
  const frameLabel = form.querySelector('output[data-frame]')!;
  const speed = input('speed'),
    duration = input('duration'),
    loop = input('loop');
  const intensity = input('intensity'),
    amplitude = input('amplitude');
  const frames = () => Math.round(duration.valueAsNumber * 60);
  for (const rig of rigs) rig.setAttribute('data-flapping', '');
  function paint() {
    meshes.forEach((mesh, i) => {
      const id = choices[i].value as WingMotion;
      const recoil = mesh!.paint(
        id,
        phase,
        intensity.valueAsNumber,
        amplitude.valueAsNumber,
        Boolean(request),
      );
      rigs[i].style.setProperty('--wing-force', String(recoil ?? 0));
    });
    const number = String(Math.round(phase * frames()));
    if (timeline.value !== number) timeline.value = number;
    if (frameLabel.textContent !== number) frameLabel.textContent = number;
  }
  function controls() {
    timeline.max = String(frames());
    for (const k of settings)
      input(k).parentElement!.querySelector('output')!.textContent =
        input(k).value + (k === 'duration' ? ' s' : k === 'speed' ? '×' : '');
  }
  function stop() {
    cancelAnimationFrame(request);
    request = last = 0;
    play.textContent = 'Play';
  }
  function tick(now: number) {
    if (last) phase += ((now - last) * speed.valueAsNumber) / (1000 * duration.valueAsNumber);
    last = now;
    if (phase >= 1 && !loop.checked) {
      phase = 1;
      paint();
      stop();
      return;
    }
    phase %= 1;
    paint();
    request = requestAnimationFrame(tick);
  }
  function start() {
    stop();
    if (phase >= 1) phase = 0;
    play.textContent = 'Pause';
    request = requestAnimationFrame(tick);
  }
  choices.forEach(
    (select, i) =>
      (select.onchange = () => {
        if (!i) input('duration').value = String(wingMotions[select.value as WingMotion].duration);
        controls();
        paint();
      }),
  );
  play.onclick = () => (request ? stop() : start());
  form.querySelector<HTMLButtonElement>('[data-restart]')!.onclick = () => {
    phase = 0;
    paint();
    start();
  };
  form.oninput = (e) => {
    if (e.target === timeline) {
      stop();
      phase = timeline.valueAsNumber / frames();
    }
    controls();
    paint();
  };
  for (const b of form.querySelectorAll<HTMLButtonElement>('[data-step]'))
    b.onclick = () => {
      stop();
      phase = Math.min(
        1,
        Math.max(0, (Math.round(phase * frames()) + Number(b.dataset.step)) / frames()),
      );
      paint();
    };
  form.querySelector<HTMLButtonElement>('[data-save]')!.onclick = () => {
    try {
      const name =
        input('presetName').value.trim() || wingMotions[choices[0].value as WingMotion].label;
      library.set(name, preset());
      localStorage.setItem(storage, JSON.stringify({ active: name, presets: [...library] }));
      list();
      saved.value = name;
      input('presetName').value = name;
      status.textContent = 'Preset saved on this device.';
    } catch {
      status.textContent = 'Storage unavailable. Use Export JSON.';
    }
  };
  saved.onchange = () => {
    if (!saved.value) return;
    stop();
    restore(library.get(saved.value));
    input('presetName').value = saved.value;
    phase = 0;
    controls();
    paint();
  };
  form.querySelector<HTMLButtonElement>('[data-reset]')!.onclick = () => {
    stop();
    restore(defaults);
    phase = 0;
    controls();
    paint();
    saved.value = '';
    input('presetName').value = '';
    try {
      localStorage.setItem(storage, JSON.stringify({ active: '', presets: [...library] }));
    } catch {
      /* Presets remain available for this visit. */
    }
    status.textContent = 'Default pose restored.';
  };
  form.querySelector<HTMLButtonElement>('[data-export]')!.onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(preset(), null, 2)], { type: 'application/json' }),
    );
    a.download = 'guardian-motion.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  controls();
  paint();
}
void init().catch(() => {
  status.textContent = 'The guardian artwork could not be loaded.';
});
