const slotKey = 'modernpunk-desktop-icon-slots';
const legacyOrderKey = 'modernpunk-desktop-icon-order';

export function mountIconSlots(shortcuts: HTMLElement) {
  const icons = [...shortcuts.querySelectorAll<HTMLAnchorElement>(':scope > a[data-folder]')];
  const preview = shortcuts.querySelector<HTMLElement>('.slot-preview')!;
  const layouts = new Map<string, number[]>();
  let positions: number[] = [];
  let columns = 0;
  let rows = 0;
  let layoutKey = '';
  let drag:
    | { icon: HTMLAnchorElement; pointer: number; x: number; y: number; moved: boolean }
    | undefined;
  let suppressClick: HTMLAnchorElement | undefined;

  shortcuts.setAttribute('data-icon-slots', '');
  for (const icon of icons) {
    icon.setAttribute(
      'aria-keyshortcuts',
      'Shift+ArrowUp Shift+ArrowDown Shift+ArrowLeft Shift+ArrowRight',
    );
    icon.draggable = false;
  }

  function place(element: HTMLElement, slot: number) {
    element.style.setProperty('--slot-column', String((slot % columns) + 1));
    element.style.setProperty('--slot-row', String(Math.floor(slot / columns) + 1));
  }

  function readSlots(columns: number, rows: number): number[] | undefined {
    const saved: unknown = JSON.parse(
      localStorage.getItem(`${slotKey}-${columns}x${rows}`) ?? 'null',
    );
    if (
      Array.isArray(saved) &&
      saved.length > 0 &&
      saved.length <= icons.length &&
      new Set(saved).size === saved.length &&
      saved.every(
        (slot) =>
          typeof slot === 'number' && Number.isInteger(slot) && slot >= 0 && slot < columns * rows,
      )
    ) {
      return saved;
    }
  }

  function completeSlots(saved: number[], defaults: number[]) {
    for (const preferred of defaults.slice(saved.length)) {
      let slot = preferred;
      while (saved.includes(slot)) slot = (slot + 1) % (columns * rows);
      saved.push(slot);
    }
    return saved;
  }

  function readLayout(defaults: number[]) {
    try {
      const keyed: unknown = JSON.parse(localStorage.getItem(layoutKey + '-by-id') ?? 'null');
      if (keyed && typeof keyed === 'object' && !Array.isArray(keyed)) {
        const claimed = new Set<number>();
        const slots = icons.map((icon) => {
          const value = (keyed as Record<string, unknown>)[icon.dataset.folder!];
          if (
            typeof value !== 'number' ||
            !Number.isInteger(value) ||
            value < 0 ||
            value >= columns * rows ||
            claimed.has(value)
          )
            return -1;
          claimed.add(value);
          return value;
        });
        return slots.map((slot, index) => {
          if (slot >= 0) return slot;
          let free = defaults[index];
          while (claimed.has(free)) free = (free + 1) % (columns * rows);
          claimed.add(free);
          return free;
        });
      }
      const saved = readSlots(columns, rows);
      if (saved) return completeSlots(saved, defaults);

      const [oldColumns, oldRows] = columns > 9 ? [9, 5] : [5, 4];
      const oldSlots = readSlots(oldColumns, oldRows);
      if (oldSlots) {
        return completeSlots(
          oldSlots.map((slot) => {
            const oldColumn = slot % oldColumns;
            const oldRow = Math.floor(slot / oldColumns);
            const column = Math.floor(((oldColumn + 0.5) / oldColumns) * columns);
            const row = Math.floor(((oldRow + 0.5) / oldRows) * rows);
            return row * columns + column;
          }),
          defaults,
        );
      }

      const order: unknown = JSON.parse(localStorage.getItem(legacyOrderKey) ?? 'null');
      if (
        Array.isArray(order) &&
        order.length > 0 &&
        order.length <= icons.length &&
        new Set(order).size === order.length &&
        icons.slice(0, order.length).every((icon) => order.includes(icon.dataset.folder))
      ) {
        return completeSlots(
          icons.slice(0, order.length).map((icon) => defaults[order.indexOf(icon.dataset.folder)]),
          defaults,
        );
      }
    } catch {
      // The shortcuts remain usable when browser storage is unavailable.
    }
    return defaults;
  }

  function refreshGrid() {
    const style = getComputedStyle(shortcuts);
    const nextColumns = Number(style.getPropertyValue('--slot-columns'));
    const nextRows = Number(style.getPropertyValue('--slot-rows'));
    if (!nextColumns || !nextRows || (columns === nextColumns && rows === nextRows)) return;
    clearDrag();
    columns = nextColumns;
    rows = nextRows;
    layoutKey = `${slotKey}-${columns}x${rows}`;
    const defaults = icons.map((icon) => {
      icon.style.removeProperty('--slot-column');
      icon.style.removeProperty('--slot-row');
      const style = getComputedStyle(icon);
      const column = Number(style.getPropertyValue('--slot-column')) - 1;
      const row = Number(style.getPropertyValue('--slot-row')) - 1;
      return row * columns + column;
    });
    positions = layouts.get(layoutKey) ?? readLayout(defaults);
    layouts.set(layoutKey, positions);
    icons.forEach((icon, index) => place(icon, positions[index]));
  }

  function moveIcon(icon: HTMLAnchorElement, slot: number) {
    const index = icons.indexOf(icon);
    const previous = positions[index];
    if (slot < 0 || slot >= columns * rows || slot === previous) return;
    const occupant = positions.indexOf(slot);
    if (occupant !== -1) {
      positions[occupant] = previous;
      place(icons[occupant], previous);
    }
    positions[index] = slot;
    place(icon, slot);
    try {
      localStorage.setItem(
        layoutKey + '-by-id',
        JSON.stringify(
          Object.fromEntries(icons.map((item, i) => [item.dataset.folder, positions[i]])),
        ),
      );
    } catch {
      // The current visit can still be rearranged without storage.
    }
  }

  function getIcon(event: Event) {
    const target = (event.target as Element).closest<HTMLAnchorElement>('a[data-folder]');
    return target?.parentElement === shortcuts ? target : null;
  }

  function targetSlot({ clientX, clientY }: PointerEvent) {
    const { left, top, width, height, right, bottom } = shortcuts.getBoundingClientRect();
    if (clientX < left || clientX >= right || clientY < top || clientY >= bottom) return -1;
    const column = Math.floor(((clientX - left) / width) * columns);
    const row = Math.floor(((clientY - top) / height) * rows);
    return row * columns + column;
  }

  function clearDrag() {
    if (!drag) return;
    const { icon, pointer } = drag;
    if (drag.moved) suppressClick = icon;
    drag = undefined;
    icon.removeAttribute('data-icon-dragging');
    icon.style.removeProperty('--icon-drag-x');
    icon.style.removeProperty('--icon-drag-y');
    preview.hidden = true;
    if (icon.hasPointerCapture(pointer)) icon.releasePointerCapture(pointer);
  }

  shortcuts.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    suppressClick = undefined;
    const icon = getIcon(event);
    if (!icon) return;
    icon.setPointerCapture(event.pointerId);
    drag = { icon, pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  });

  shortcuts.addEventListener('pointermove', (event) => {
    if (!drag || drag.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 7) return;
    drag.moved = true;
    drag.icon.setAttribute('data-icon-dragging', '');
    drag.icon.style.setProperty('--icon-drag-x', `${dx}px`);
    drag.icon.style.setProperty('--icon-drag-y', `${dy}px`);

    const slot = targetSlot(event);
    preview.hidden = slot < 0 || slot === positions[icons.indexOf(drag.icon)];
    if (!preview.hidden) place(preview, slot);
  });

  function finish(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const { icon, moved } = drag;
    const slot = moved && event.type === 'pointerup' ? targetSlot(event) : -1;
    clearDrag();
    if (slot >= 0) moveIcon(icon, slot);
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
    if (drag || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    const icon = getIcon(event);
    if (!icon) return;
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
    if (!dx && !dy) return;
    event.preventDefault();
    const slot = positions[icons.indexOf(icon)];
    const column = (slot % columns) + dx;
    const row = Math.floor(slot / columns) + dy;
    if (column >= 0 && column < columns && row >= 0 && row < rows) {
      moveIcon(icon, row * columns + column);
    }
  });

  refreshGrid();
  new ResizeObserver(refreshGrid).observe(shortcuts);
}
