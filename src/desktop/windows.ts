import { mountDock } from './dock';
import { animateWindow, windowFrame, type WindowState } from './window-motion';

export function mountDesktop(desktop: HTMLElement) {
  const workspace = desktop.querySelector<HTMLElement>('.workspace')!;
  const taskbar = desktop.querySelector<HTMLElement>('.taskbar')!;
  const tasks = taskbar.querySelector<HTMLElement>('.window-tasks')!;
  const setTaskOpen = mountDock(taskbar);
  const start = taskbar.querySelector<HTMLButtonElement>('[data-start-button]');
  const menuId = start?.getAttribute('popovertarget');
  const menu = menuId ? desktop.ownerDocument.getElementById(menuId) : null;
  const wide = matchMedia('(width > 49rem)');
  const windows = [...workspace.querySelectorAll<HTMLElement>('[data-window]')];
  const windowOrder = [...windows];
  let active: HTMLElement | undefined;

  function positionStartMenu() {
    if (!start || !menu?.matches(':popover-open')) return;
    const maxLeft = Math.max(8, innerWidth - menu.getBoundingClientRect().width - 8);
    menu.style.left = `${Math.max(8, Math.min(start.getBoundingClientRect().left, maxLeft))}px`;
  }

  menu?.addEventListener('toggle', positionStartMenu);
  globalThis.addEventListener('resize', positionStartMenu);

  function taskFor(window: HTMLElement) {
    return tasks.querySelector<HTMLButtonElement>(`[data-window-task="${window.dataset.window}"]`)!;
  }

  function activate(window?: HTMLElement, raise = true) {
    if (active === window) return;
    if (active) taskFor(active).setAttribute('aria-pressed', 'false');
    active?.removeAttribute('data-window-active');
    active = window;
    if (!window) return;
    if (raise) {
      windowOrder.splice(windowOrder.indexOf(window), 1);
      windowOrder.push(window);
      windowOrder.forEach((item, index) => (item.style.zIndex = String(index + 1)));
    }
    window.setAttribute('data-window-active', '');
    taskFor(window).setAttribute('aria-pressed', 'true');
  }

  for (const window of windows) {
    const id = window.dataset.window;
    const shortcut = workspace.querySelector<HTMLAnchorElement>(`[data-folder="${id}"]`)!;
    const task = taskFor(window);
    const content = window.querySelector<HTMLDetailsElement>('details')!;
    const bar = window.querySelector<HTMLElement>('[data-window-bar]')!;
    let state = window.dataset.windowState as WindowState;
    let animation: Animation | undefined;
    let launcher: HTMLElement = shortcut;
    let x = 0;
    let y = 0;
    let drag: { id: number; startX: number; startY: number } | undefined;

    function move(nextX: number, nextY: number) {
      if (!wide.matches || state !== 'open' || animation) return;
      const bounds = workspace.getBoundingClientRect();
      const rect = window.getBoundingClientRect();
      const left = bounds.left - rect.left + x;
      const right = bounds.right - rect.right + x;
      const top = Math.max(bounds.top, 0) - rect.top + y;
      const bottom = Math.min(bounds.bottom, taskbar.getBoundingClientRect().top) - rect.top + y;
      const visibleHeight = rect.height <= bottom - top ? rect.height : bar.offsetHeight;
      x = Math.min(Math.max(left, right), Math.max(left, nextX));
      y = Math.min(Math.max(top, bottom - visibleHeight), Math.max(top, nextY));
      window.style.setProperty('--window-x', `${x}px`);
      window.style.setProperty('--window-y', `${y}px`);
    }

    function setState(next: WindowState, origin = shortcut) {
      if (state === next) {
        if (state === 'open') {
          activate(window);
          bar.focus({ preventScroll: wide.matches });
          if (!animation && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            bar.animate?.([{ filter: 'brightness(1.55)' }, { filter: 'brightness(1)' }], {
              duration: 260,
              easing: 'ease-out',
            });
          }
        }
        return;
      }

      const previous = state;
      const interrupted = animation ? windowFrame(window) : undefined;
      animation?.cancel();
      animation = undefined;
      state = next;
      window.dataset.windowState = next;
      setTaskOpen(task, next !== 'closed');
      task.dataset.minimized = String(next === 'minimized');
      const opening = next === 'open';
      if (opening) {
        if (previous === 'closed') launcher = (origin.closest('[popover]') && start) || origin;
        window.hidden = false;
        window.inert = false;
        move(x, y);
        activate(window);
        bar.focus({ preventScroll: wide.matches });
      } else {
        if (window === active)
          activate(
            windowOrder.findLast((other) => other.dataset.windowState === 'open'),
            false,
          );
        const launcherWindow = launcher.closest('[data-window]');
        const trigger =
          launcher.getClientRects().length &&
          !launcher.closest('[inert]') &&
          (!launcherWindow || launcherWindow === active)
            ? launcher
            : shortcut;
        (next === 'minimized' ? task : trigger).focus({ preventScroll: true });
        window.inert = true;
      }

      window.dispatchEvent(
        new CustomEvent('desktop-window-state', { bubbles: true, detail: { state } }),
      );

      const source = next === 'minimized' || previous === 'minimized' ? task : launcher;
      const transition = animateWindow(window, next, source, interrupted);
      if (!transition) {
        window.hidden = !opening;
        return;
      }
      animation = transition;
      transition.onfinish = () => {
        if (animation !== transition) return;
        window.hidden = !opening;
        transition.cancel();
        animation = undefined;
        if (opening) move(x, y);
      };
    }

    content.open = true;
    content.querySelector('summary')!.hidden = true;
    bar.hidden = false;
    window.hidden = state !== 'open';
    window.inert = state !== 'open';
    setTaskOpen(task, state !== 'closed');
    if (id !== 'doom')
      shortcut.setAttribute(
        'aria-label',
        `Open ${task.getAttribute('aria-label') ?? task.textContent!.trim()}`,
      );
    const launchers = desktop.querySelectorAll<HTMLAnchorElement>(`[data-window-open="${id}"]`);
    for (const button of [shortcut, ...launchers]) {
      button.addEventListener('click', (event) => {
        if (
          event.defaultPrevented ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.shiftKey
        )
          return;
        event.preventDefault();
        setState('open', button);
        button.closest<HTMLElement>('[popover]')?.hidePopover();
      });
    }
    task.addEventListener('click', () => setState(window === active ? 'minimized' : 'open'));
    window
      .querySelector('[data-window-minimize]')!
      .addEventListener('click', () => setState('minimized'));
    window
      .querySelector('[data-window-close]')!
      .addEventListener('click', () => setState('closed'));
    const bringForward = () => {
      if (state === 'open') activate(window);
    };
    window.addEventListener('pointerdown', bringForward);
    window.addEventListener('focusin', bringForward);
    const frame = window.querySelector('iframe');
    frame?.addEventListener('load', () => {
      frame.contentDocument?.addEventListener('pointerdown', bringForward);
      frame.contentDocument?.addEventListener('focusin', bringForward);
    });

    bar.addEventListener('pointerdown', (event) => {
      if (
        !wide.matches ||
        !event.isPrimary ||
        event.button !== 0 ||
        (event.target as Element).closest('button')
      )
        return;
      animation?.cancel();
      animation = undefined;
      event.preventDefault();
      bar.focus({ preventScroll: true });
      bar.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, startX: event.clientX - x, startY: event.clientY - y };
      window.setAttribute('data-window-dragging', '');
    });
    bar.addEventListener('pointermove', (event) => {
      if (drag?.id === event.pointerId)
        move(event.clientX - drag.startX, event.clientY - drag.startY);
    });
    bar.addEventListener('lostpointercapture', () => {
      drag = undefined;
      window.removeAttribute('data-window-dragging');
    });
    bar.addEventListener('keydown', (event) => {
      if (!wide.matches || event.target !== bar || event.ctrlKey || event.metaKey || event.altKey)
        return;
      const step = event.shiftKey ? 32 : 8;
      const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
      const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
      if (dx === 0 && dy === 0) return;
      event.preventDefault();
      animation?.cancel();
      animation = undefined;
      move(x + dx * step, y + dy * step);
    });
    globalThis.addEventListener('resize', () => move(x, y));

    if (shortcut.hash) {
      const openFragment = () => {
        if (location.hash === shortcut.hash) setState('open');
      };
      globalThis.addEventListener('hashchange', openFragment);
      openFragment();
    }
  }

  if (!active) activate(windows.find((window) => window.dataset.windowState === 'open'));
}
