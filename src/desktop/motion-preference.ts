const key = 'modernpunk-desktop-effects';
export const motionChanges = new EventTarget();
export let motionEnabled = false;

export function readMotionSetting() {
  try {
    const value = localStorage.getItem(key);
    if (value === 'off' || value === 'system') return value;
  } catch {
    // Storage can be unavailable in private browser contexts.
  }
  return 'on';
}

export function allowsMotion(setting: string, system: MediaQueryList) {
  return setting === 'on' || (setting === 'system' && !system.matches);
}

export function mountMotionPreference(desktop: HTMLElement) {
  const select = desktop.querySelector<HTMLSelectElement>('[data-effects-setting]')!;
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const localPreview = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);

  function apply() {
    const on = select.value === 'on';
    // Browser profiles have separate storage. Carry the On setting when sharing the preview.
    if (localPreview) {
      const url = new URL(location.href);
      if (on !== (url.searchParams.get('motion') === 'on')) {
        if (on) url.searchParams.set('motion', 'on');
        else url.searchParams.delete('motion');
        history.replaceState(history.state, '', url);
      }
    }
    const enabled = allowsMotion(select.value, system);
    desktop.toggleAttribute('data-motion', enabled);
    if (motionEnabled === enabled) return;
    motionEnabled = enabled;
    motionChanges.dispatchEvent(new Event('change'));
  }

  function save() {
    try {
      localStorage.setItem(key, select.value);
    } catch {
      // Storage is optional.
    }
    apply();
  }

  select.value = readMotionSetting();
  if (localPreview && new URLSearchParams(location.search).get('motion') === 'on') {
    select.value = 'on';
    save();
  } else {
    apply();
  }
  select.addEventListener('change', save);
  system.addEventListener('change', apply);
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) {
      select.value = readMotionSetting();
      apply();
    }
  });
}
