export type WindowState = 'open' | 'minimized' | 'closed';

const fullSize: Keyframe = { opacity: 1, transform: 'none' };

export function windowFrame(window: HTMLElement): Keyframe {
  const { opacity, transform } = getComputedStyle(window);
  return { opacity, transform };
}

export function animateWindow(
  window: HTMLElement,
  state: WindowState,
  origin: HTMLElement,
  interrupted?: Keyframe,
) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.animate) return;

  let frames: Keyframe[];
  let duration: number;
  if (state === 'closed') {
    // Fold up to the lintel, then draw the remaining line shut.
    frames = [
      interrupted ?? fullSize,
      { offset: 0.7, opacity: 0.85, transform: 'translateY(8px) scale(.9, .045)' },
      { opacity: 0, transform: 'translateY(8px) scale(.12, .015)' },
    ];
    duration = 310;
  } else {
    const rect = window.getBoundingClientRect();
    const target = origin.getBoundingClientRect();
    let transform = 'translateY(18px) scale(.78)';
    if (
      target.width &&
      target.height &&
      rect.width &&
      rect.height &&
      target.bottom > 0 &&
      target.top < innerHeight &&
      target.right > 0 &&
      target.left < innerWidth
    ) {
      const x = target.left + target.width / 2 - (rect.left + rect.width / 2);
      const y = target.top - rect.top;
      transform = `translate(${x}px, ${y}px) scale(${target.width / rect.width}, ${target.height / rect.height})`;
    }

    const small: Keyframe = { opacity: 0.2, transform };
    frames =
      state === 'minimized'
        ? [interrupted ?? fullSize, { offset: 0.65, opacity: 0.95 }, small]
        : [interrupted ?? small, { offset: 0.38, opacity: 1 }, fullSize];
    duration = state === 'open' ? 420 : 380;
  }

  return window.animate(
    frames.map((frame) => ({ ...frame, transformOrigin: '50% 0' })),
    {
      duration,
      easing:
        state === 'minimized' || state === 'closed'
          ? 'cubic-bezier(.45, .04, .65, 1)'
          : 'cubic-bezier(.18, .64, .25, 1)',
      fill: 'both',
    },
  );
}
