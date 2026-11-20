import { genieSurface } from './genie-surface';

const duration = 620;
const suspended = new WeakMap<
  HTMLElement,
  { width: number; height: number; dpr: number; bitmap: HTMLCanvasElement }
>();

export class Genie {
  readonly clock: Animation;
  private surface?: ReturnType<typeof genieSurface>;
  private raf = 0;
  private icon: Element;
  private aim: DOMRect;
  private lifetime = new AbortController();

  constructor(
    private shell: HTMLElement,
    target: HTMLElement,
    minimizing: boolean,
    private entrance?: Animation,
  ) {
    this.clock = new Animation(
      new KeyframeEffect(shell, [{}, {}], { duration, fill: 'both' }),
      document.timeline,
    );
    this.clock.id = 'window-genie';
    this.clock.pause();
    this.clock.currentTime = minimizing ? 0 : duration;
    this.clock.playbackRate = minimizing ? 1 : -1;
    this.icon = target.querySelector('img') ?? target;
    this.aim = this.icon.getBoundingClientRect();
    const dock = target.closest('.dock-wing') ?? target;
    const { signal } = this.lifetime;
    // Finish at the requested endpoint if the coordinate system or motion preference changes.
    const finish = () => this.clock.finish();
    window.addEventListener('resize', finish, { signal });
    window.addEventListener('scroll', finish, { passive: true, signal });
    const retarget = () => {
      this.aim = this.icon.getBoundingClientRect();
    };
    dock.addEventListener('transitionend', retarget, { signal });
    dock.addEventListener('scroll', retarget, { passive: true, signal });
    window.addEventListener('pagehide', finish, { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) finish();
      },
      { signal },
    );
    if (!minimizing) shell.setAttribute('data-genie-waiting', '');
    this.prepare(dock, !minimizing);
  }

  private async prepare(dock: Element, restoring: boolean) {
    const { shell } = this;
    const { signal } = this.lifetime;
    try {
      const { snapshotWindow } = await import('./window-snapshot');
      // If the launcher is still unfolding the window, let that motion meet the Genie at full size.
      if (this.entrance) {
        await this.entrance.finished;
        this.entrance.cancel();
      }
      if (signal.aborted) return;
      const rect = shell.getBoundingClientRect();
      const last = suspended.get(shell);
      suspended.delete(shell);
      const bitmap =
        restoring &&
        last?.width === rect.width &&
        last.height === rect.height &&
        last.dpr === devicePixelRatio
          ? last.bitmap
          : await snapshotWindow(shell, rect);
      if (signal.aborted || this.clock.playState === 'finished') return;
      this.aim = this.icon.getBoundingClientRect();
      this.surface = genieSurface(bitmap, shell, rect, dock.getBoundingClientRect());
      if (!restoring)
        suspended.set(shell, {
          width: rect.width,
          height: rect.height,
          dpr: devicePixelRatio,
          bitmap,
        });
      shell
        .querySelector(':scope > canvas')
        ?.addEventListener('webglcontextlost', () => this.clock.finish(), { signal });
      shell.removeAttribute('data-genie-waiting');
      shell.setAttribute('data-genie', '');
      this.tick();
      this.clock.play();
    } catch {
      if (!signal.aborted) this.clock.finish();
    }
  }

  private tick = () => {
    this.surface?.draw(Number(this.clock.currentTime) / duration, this.aim);
    this.raf = requestAnimationFrame(this.tick);
  };

  toward(minimizing: boolean) {
    if (this.surface) {
      this.clock.updatePlaybackRate(minimizing ? 1 : -1);
      this.clock.play();
    } else {
      this.clock.playbackRate = minimizing ? 1 : -1;
      this.clock.finish();
    }
  }

  frame() {
    return this.surface?.frame();
  }

  dispose() {
    this.lifetime.abort();
    this.entrance?.cancel();
    if (this.shell.dataset.windowState !== 'minimized') suspended.delete(this.shell);
    cancelAnimationFrame(this.raf);
    this.surface?.remove();
    this.shell.removeAttribute('data-genie');
    this.shell.removeAttribute('data-genie-waiting');
  }
}
