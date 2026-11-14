import { animateWindow, windowFrame } from './window-motion';

type WindowState = 'open' | 'minimized' | 'closed';

export function mountDesktop(desktop: HTMLElement) {
  const workspace = desktop.querySelector<HTMLElement>('.workspace')!;
  const taskbar = desktop.querySelector<HTMLElement>('.taskbar')!;
  const tasks = taskbar.querySelector<HTMLElement>('.window-tasks')!;
  const wide = matchMedia('(width > 49rem)');
  let active: HTMLElement | undefined;

  function taskFor(window: HTMLElement) {
    return tasks.querySelector<HTMLButtonElement>(`[data-window-task="${window.dataset.window}"]`)!;
  }

  function activate(window?: HTMLElement) {
    if (active === window) return;
    if (active) taskFor(active).setAttribute('aria-pressed', 'false');
    active?.removeAttribute('data-window-active');
    active = window;
    if (!window) return;
    window.setAttribute('data-window-active', '');
    taskFor(window).setAttribute('aria-pressed', 'true');
  }

  const windows = [...workspace.querySelectorAll<HTMLElement>('[data-window]')];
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
        }
        return;
      }

      const previous = state;
      const interrupted = animation ? windowFrame(window) : undefined;
      animation?.cancel();
      animation = undefined;
      state = next;
      window.dataset.windowState = next;
      task.hidden = next === 'closed';
      task.dataset.minimized = String(next === 'minimized');
      tasks.hidden = !tasks.querySelector('button:not([hidden])');
      const opening = next === 'open';
      if (opening) {
        if (previous === 'closed') launcher = origin;
        window.hidden = false;
        window.inert = false;
        move(x, y);
        activate(window);
        bar.focus({ preventScroll: wide.matches });
      } else {
        if (window === active)
          activate(windows.find((other) => other.dataset.windowState === 'open'));
        const trigger =
          launcher.getClientRects().length && !launcher.closest('[inert]') ? launcher : shortcut;
        (next === 'minimized' ? task : trigger).focus({ preventScroll: true });
        window.inert = true;
      }

      window.dispatchEvent(
        new CustomEvent('desktop-window-state', { bubbles: true, detail: { state } }),
      );

      const source =
        next === 'minimized' || previous === 'minimized' ? task : opening ? origin : undefined;
      const transition = animateWindow(window, opening, source, interrupted);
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
    task.hidden = state === 'closed';
    if (id !== 'doom') shortcut.setAttribute('aria-label', `Open ${task.textContent!.trim()}`);
    const launchers = workspace.querySelectorAll<HTMLAnchorElement>(`[data-window-open="${id}"]`);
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
      });
    }
    task.addEventListener('click', () => setState(window === active ? 'minimized' : 'open'));
    window
      .querySelector('[data-window-minimize]')!
      .addEventListener('click', () => setState('minimized'));
    window
      .querySelector('[data-window-close]')!
      .addEventListener('click', () => setState('closed'));
    window.addEventListener('pointerdown', () => activate(window));
    window.addEventListener('focusin', () => activate(window));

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
  }

  tasks.hidden = !tasks.querySelector('button:not([hidden])');
  activate(windows.find((window) => window.dataset.windowState === 'open'));
}
