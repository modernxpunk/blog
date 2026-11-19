// Live and blind bays exchange space on the same easing curve. The rail never moves.
export function mountDock(footer: HTMLElement) {
  const wings = footer.querySelectorAll<HTMLElement>('.dock-wing');
  const requested = new WeakMap<HTMLElement, HTMLButtonElement>();

  function fit(wing: HTMLElement) {
    const track = wing.querySelector<HTMLElement>('.wing-track')!;
    const vine = track.querySelector<SVGElement>('.dock-vine')!;
    const pitch = Math.max(46, footer.getBoundingClientRect().height * (90 / 214));
    // The vine can absorb spare pixels after the final bay. Measure its unexpanded width.
    const available = wing.clientWidth - Number.parseFloat(getComputedStyle(vine).flexBasis);
    const capacity = Math.max(1, Math.round(available / pitch));
    const open = track.querySelectorAll('.dock-bay:not([data-blind], [data-folded])').length;
    const empty = Math.max(0, capacity - open);
    const blinds = [...track.querySelectorAll<HTMLElement>('[data-blind]')];
    while (blinds.length < capacity) {
      const next = blinds[0].cloneNode(true) as HTMLElement;
      next.setAttribute('data-folded', '');
      track.append(next);
      blinds.push(next);
    }
    blinds.forEach((bay, index) => bay.toggleAttribute('data-folded', index >= empty));
  }

  for (const wing of wings) fit(wing);
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) fit(entry.target as HTMLElement);
  });
  for (const wing of wings) observer.observe(wing);
  footer.setAttribute('data-dock-ready', '');

  return (task: HTMLButtonElement, open: boolean) => {
    const bay = task.closest<HTMLElement>('.dock-bay')!;
    task.inert = !open;
    if (open) bay.removeAttribute('aria-hidden');
    else bay.setAttribute('aria-hidden', 'true');
    if (open === !bay.hasAttribute('data-folded')) return;
    bay.toggleAttribute('data-folded', !open);
    const wing = bay.closest<HTMLElement>('.dock-wing')!;
    fit(wing);
    if (!open) return;
    requested.set(wing, task);
    const { clientWidth, scrollLeft } = wing;
    requestAnimationFrame(async () => {
      await Promise.allSettled(bay.getAnimations().map((motion) => motion.finished));
      if (
        task.inert ||
        requested.get(wing) !== task ||
        wing.clientWidth !== clientWidth ||
        wing.scrollLeft !== scrollLeft
      )
        return;
      const offset = bay.offsetLeft;
      wing.scrollLeft = Math.max(
        offset + bay.offsetWidth - wing.clientWidth,
        Math.min(wing.scrollLeft, offset),
      );
    });
  };
}
