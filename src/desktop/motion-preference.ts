const key = 'modernpunk-desktop-effects';
export const motionChanges = new EventTarget();
export let motionEnabled = false;

export function mountMotionPreference(desktop: HTMLElement) {
  const select = desktop.querySelector<HTMLSelectElement>('[data-effects-setting]')!;
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const localPreview = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);

  function read() {
    let value = null;
    try {
      value = localStorage.getItem(key);
    } catch {
      // Private browser contexts can still apply the choice to the current page.
    }
    select.value = value === 'on' || value === 'off' ? value : 'system';
  }

  function apply() {
    const explicitlyOn = select.value === 'on';
    // Browser profiles have separate storage. Carry an explicit opt-in when sharing the preview.
    if (localPreview) {
      const url = new URL(location.href);
      if (explicitlyOn !== (url.searchParams.get('motion') === 'on')) {
        if (explicitlyOn) url.searchParams.set('motion', 'on');
        else url.searchParams.delete('motion');
        history.replaceState(history.state, '', url);
      }
    }
    const enabled = explicitlyOn || (select.value === 'system' && !system.matches);
    desktop.toggleAttribute('data-motion', enabled);
    if (motionEnabled === enabled) return;
    motionEnabled = enabled;
    motionChanges.dispatchEvent(new Event('change'));
  }

  function save() {
    try {
      if (select.value === 'system') localStorage.removeItem(key);
      else localStorage.setItem(key, select.value);
    } catch {
      // Storage is optional.
    }
    apply();
  }

  read();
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
      read();
      apply();
    }
  });
}
