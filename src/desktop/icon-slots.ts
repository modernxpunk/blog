const slotOrderKey = 'modernpunk-desktop-icon-order';

export function mountIconSlots(shortcuts: HTMLElement) {
  const icons = [...shortcuts.querySelectorAll<HTMLAnchorElement>(':scope > a[data-folder]')];
  const ids = new Map(icons.map((icon) => [icon.dataset.folder, icon]));
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(slotOrderKey) ?? 'null');
    if (
      Array.isArray(saved) &&
      saved.length === icons.length &&
      new Set(saved).size === icons.length &&
      saved.every((id) => typeof id === 'string' && ids.has(id))
    ) {
      icons.splice(0, icons.length, ...saved.map((id) => ids.get(id)!));
      shortcuts.append(...icons);
    }
  } catch {
    // The current page can still be rearranged when browser storage is unavailable.
  }

  shortcuts.setAttribute('data-icon-slots', '');
  for (const icon of icons) {
    icon.setAttribute(
      'aria-keyshortcuts',
      'Shift+ArrowUp Shift+ArrowDown Shift+ArrowLeft Shift+ArrowRight',
    );
    icon.draggable = false;
  }

  function swap(icon: HTMLAnchorElement, index: number) {
    const from = icons.indexOf(icon);
    if (index < 0 || index >= icons.length || index === from) return;
    const focused = document.activeElement === icon;
    [icons[from], icons[index]] = [icons[index], icons[from]];
    shortcuts.append(...icons);
    if (focused) icon.focus({ preventScroll: true });
    try {
      localStorage.setItem(slotOrderKey, JSON.stringify(icons.map((item) => item.dataset.folder)));
    } catch {
      // The new order remains usable for this visit.
    }
  }

  function getIcon(event: Event) {
    const target = (event.target as Element).closest<HTMLAnchorElement>('a[data-folder]');
    return target?.parentElement === shortcuts ? target : null;
  }

  let drag:
    | {
        icon: HTMLAnchorElement;
        pointer: number;
        x: number;
        y: number;
        slots: DOMRect[];
        bounds: DOMRect;
        moved: boolean;
        target: number;
      }
    | undefined;
  let suppressClick: HTMLAnchorElement | undefined;

  shortcuts.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    suppressClick = undefined;
    const icon = getIcon(event);
    if (!icon) return;
    icon.setPointerCapture(event.pointerId);
    drag = {
      icon,
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      bounds: shortcuts.getBoundingClientRect(),
      slots: icons.map((item) => item.getBoundingClientRect()),
      moved: false,
      target: -1,
    };
  });

  shortcuts.addEventListener('pointermove', (event) => {
    if (!drag || drag.pointer !== event.pointerId) return;
    const { clientX, clientY } = event;
    const dx = clientX - drag.x;
    const dy = clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 7) return;
    drag.moved = true;
    drag.icon.setAttribute('data-icon-dragging', '');
    drag.icon.style.setProperty('--icon-drag-x', `${dx}px`);
    drag.icon.style.setProperty('--icon-drag-y', `${dy}px`);

    const { left, right, top, bottom } = drag.bounds;
    let target = -1;
    if (clientX >= left && clientX <= right && clientY >= top && clientY <= bottom) {
      let closest = Infinity;
      drag.slots.forEach((slot, index) => {
        const distance = Math.hypot(
          clientX - slot.x - slot.width / 2,
          clientY - slot.y - slot.height / 2,
        );
        if (distance >= closest) return;
        closest = distance;
        target = index;
      });
    }
    if (target === drag.target) return;
    icons[drag.target]?.removeAttribute('data-icon-drop-target');
    drag.target = target;
    if (icons[target] !== drag.icon) icons[target]?.setAttribute('data-icon-drop-target', '');
  });

  function finish(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const { icon, moved, target } = drag;
    drag = undefined;
    icon.removeAttribute('data-icon-dragging');
    icon.style.removeProperty('--icon-drag-x');
    icon.style.removeProperty('--icon-drag-y');
    icons[target]?.removeAttribute('data-icon-drop-target');
    if (!moved || event.type !== 'pointerup') return;
    suppressClick = icon;
    swap(icon, target);
  }

  shortcuts.addEventListener('pointerup', finish);
  shortcuts.addEventListener('pointercancel', finish);
  shortcuts.addEventListener('lostpointercapture', finish);
  shortcuts.addEventListener('dragstart', (event) => event.preventDefault());
  shortcuts.addEventListener(
    'click',
    (event) => {
      if (!suppressClick || getIcon(event) !== suppressClick || event.detail === 0) return;
      suppressClick = undefined;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true },
  );

  shortcuts.addEventListener('keydown', (event) => {
    if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    const icon = getIcon(event);
    if (!icon) return;
    const previous = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    const next = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    if (!previous && !next) return;
    event.preventDefault();
    swap(icon, icons.indexOf(icon) + (previous ? -1 : 1));
  });
}
