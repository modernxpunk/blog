import { domToCanvas, type Options } from 'modern-screenshot';

const resources = new Map<string, Promise<string>>();
function inlineAsset(url: string) {
  let asset = resources.get(url);
  if (!asset) {
    asset = fetch(url, { cache: 'force-cache', signal: AbortSignal.timeout(1800) })
      .then(async (response) => {
        if (!response.ok) throw new Error('Window artwork is unavailable');
        const blob = await response.blob();
        return new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      })
      .catch((error: unknown) => {
        resources.delete(url);
        throw error;
      });
    resources.set(url, asset);
  }
  return asset;
}

const options: Options = {
  style: {
    position: 'relative',
    inset: 'auto',
    margin: '0',
    translate: 'none',
    transform: 'none',
    opacity: '1',
  },
  features: { restoreScrollPosition: true, copyScrollbar: false },
  filter(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return true;
    const el = node as Element;
    // Keep the hidden summary: removing it makes the browser synthesize a visible “Details”.
    return (
      el.localName === 'summary' ||
      (el.localName !== 'iframe' &&
        el.localName !== 'astro-dev-toolbar' &&
        !el.hasAttribute('hidden') &&
        getComputedStyle(el).display !== 'none')
    );
  },
  fetchFn: inlineAsset,
  async onCreateForeignObjectSvg(svg) {
    // Pseudo-elements carry the window's carved rails. Their stylesheet URLs need embedding too.
    const styles = svg.querySelector('style');
    if (!styles?.textContent) return;
    let css = styles.textContent;
    const urls = new Set(
      Array.from(css.matchAll(/url\(["']?(https?:\/\/[^)'"]+)["']?\)/g), (m) => m[1]),
    );
    await Promise.all(
      [...urls].map(async (url) => {
        const resource = await inlineAsset(url);
        css = css.replaceAll(url, resource);
      }),
    );
    styles.textContent = css;
  },
  drawImageInterval: 0,
  timeout: 1800,
};

const scaleFor = (rect: DOMRect) =>
  Math.min(devicePixelRatio, 2, 2048 / Math.max(rect.width, rect.height));
let warm:
  | {
      shell: HTMLElement;
      width: number;
      height: number;
      scale: number;
      image: Promise<HTMLCanvasElement>;
    }
  | undefined;

// Prepare the static chrome on intent. The game viewport is always sampled at the gesture.
export function warmWindow(shell: HTMLElement) {
  if (warm?.shell === shell) return;
  const rect = shell.getBoundingClientRect();
  const { width, height } = rect;
  const scale = scaleFor(rect);
  const image = domToCanvas(shell, { ...options, width, height, scale });
  const entry = (warm = { shell, width, height, scale, image });
  const release = () => {
    if (warm === entry) warm = undefined;
  };
  image.catch(release);
  setTimeout(release, 1200);
}

export async function snapshotWindow(shell: HTMLElement, rect: DOMRect) {
  const scale = scaleFor(rect);
  const capture = (element: HTMLElement, width: number, height: number) =>
    domToCanvas(element, { ...options, width, height, scale });
  const iframe = shell.querySelector('iframe');
  const game = iframe?.contentDocument?.querySelector<HTMLElement>('[data-game-embedded]');
  const screen = iframe?.getBoundingClientRect();
  // Capture the iframe in its own font and viewport context; the real iframe never moves in the DOM.
  const prepared = warm;
  warm = undefined;
  const [image, inset] = await Promise.all([
    prepared?.shell === shell &&
    prepared.width === rect.width &&
    prepared.height === rect.height &&
    prepared.scale === scale
      ? prepared.image
      : capture(shell, rect.width, rect.height),
    game && screen && capture(game, screen.width, screen.height),
  ]);
  if (inset && screen) {
    image
      .getContext('2d')
      ?.drawImage(
        inset,
        (screen.left - rect.left) * scale,
        (screen.top - rect.top) * scale,
        screen.width * scale,
        screen.height * scale,
      );
  }
  return image;
}
