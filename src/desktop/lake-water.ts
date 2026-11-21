import { cascadeFlow } from './cascade-flow';

// Refract only the painted water under each shoreline, at the depth of its own source.
export function lakeWater(painting: HTMLElement, signal: AbortSignal) {
  const cascade = painting.querySelector<HTMLCanvasElement>('canvas[data-cascade]')!;
  const flow = cascadeFlow(cascade, signal);
  let running = false;
  let timer = 0;
  const canvases = [...painting.querySelectorAll<HTMLCanvasElement>('canvas[data-waterline]')];
  const bands = canvases.map((canvas) => {
    const source = canvas.parentElement!.querySelector<HTMLImageElement>('img[data-depth]')!;
    const top = Number(canvas.dataset.waterline);
    let context: CanvasRenderingContext2D | null | undefined;
    canvas.addEventListener('contextlost', () => canvas.removeAttribute('data-painted'), {
      signal,
    });
    canvas.addEventListener(
      'contextrestored',
      () => {
        if (running && !timer) draw();
      },
      { signal },
    );

    return (time: number) => {
      if (context === undefined) {
        canvas.width = source.naturalWidth;
        canvas.height = source.naturalHeight - top;
        context = canvas.getContext('2d');
      }
      if (!context || context.isContextLost?.()) return false;
      const { width, height } = canvas;
      context.clearRect(0, 0, width, height);
      for (let y = 0; y < height;) {
        const depth = y / height;
        // Wider, more widely spaced ripples in the near water; no motion at the shore.
        const rows = Math.min(height - y, 2 + Math.floor(depth * 3));
        const phase = (y * 0.28) / (1 + depth) - time * 1.2;
        const swell = Math.sin(phase) + 0.48 * Math.sin(y * 0.061 + time * 0.79);
        const dx = swell * depth * 4;
        const dy = Math.sin(phase * 0.83 + time * 0.22) * depth * 1.35;
        const margin = depth * 6;
        const sy = Math.min(source.naturalHeight - rows, Math.max(top, top + y + dy));
        context.drawImage(source, 0, sy, width, rows, dx - margin, y, width + 2 * margin, rows);
        y += rows;
      }
      if (!canvas.hasAttribute('data-painted')) canvas.setAttribute('data-painted', '');
      return true;
    };
  });

  let elapsed = 0;
  let started = 0;
  const draw = () => {
    const now = performance.now();
    const time = (elapsed + now - started) / 1000;
    let painted = false;
    for (const band of bands) painted = band(time) || painted;
    flow(time);
    // At most 20 updates/second, less on a busy renderer. CSS camera motion stays independent.
    timer = painted ? window.setTimeout(draw, Math.max(50, (performance.now() - now) * 6)) : 0;
  };
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(timer);
      for (const canvas of canvases) canvas.width = canvas.height = 1;
    },
    { once: true },
  );
  return (enabled: boolean) => {
    if (enabled === running) return;
    running = enabled;
    if (running) {
      started = performance.now();
      draw();
    } else {
      clearTimeout(timer);
      elapsed += performance.now() - started;
      timer = 0;
    }
  };
}
