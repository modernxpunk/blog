type Mount = (root: HTMLElement) => void | (() => void);

export function mountNear(root: HTMLElement, load: () => Promise<Mount>) {
  let disposed = false;
  let started = false;
  let unmount: ReturnType<Mount>;
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) start();
    },
    { rootMargin: '350px 0px' },
  );
  function stopWatching() {
    observer.disconnect();
    root.removeEventListener('focusin', start);
    root.removeEventListener('pointerdown', start, true);
  }
  async function start() {
    if (started || disposed) return;
    started = true;
    stopWatching();
    const mount = await load();
    if (!disposed) unmount = mount(root);
  }
  // A keyboard jump can reach the lab before the intersection callback runs.
  root.addEventListener('focusin', start);
  root.addEventListener('pointerdown', start, true);
  observer.observe(root);
  return () => {
    disposed = true;
    stopWatching();
    unmount?.();
  };
}
