const fullSize: Keyframe = { opacity: 1, transform: 'none' };

export function windowFrame(window: HTMLElement): Keyframe {
  const { opacity, transform } = getComputedStyle(window);
  return { opacity, transform };
}

export function animateWindow(
  window: HTMLElement,
  opening: boolean,
  origin?: HTMLElement,
  interrupted?: Keyframe,
) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.animate) return;

  const rect = window.getBoundingClientRect();
  const target = origin?.getBoundingClientRect();
  const collapsed: Keyframe = {
    opacity: 0,
    transform: 'translate(4%, -4px) scale(.92, .86)',
  };
  if (target?.width && target.height && target.bottom > 0 && target.top < innerHeight) {
    const x = target.left - rect.left;
    const y = target.top - rect.top;
    collapsed.transform = `translate(${x}px, ${y}px) scale(${target.width / rect.width}, ${target.height / rect.height})`;
  }

  const frames = opening
    ? [interrupted ?? collapsed, fullSize]
    : [interrupted ?? fullSize, collapsed];
  return window.animate(
    frames.map((frame) => ({ ...frame, transformOrigin: 'top left' })),
    { duration: opening ? 230 : 180, easing: 'cubic-bezier(.2, .66, .24, 1)', fill: 'both' },
  );
}
