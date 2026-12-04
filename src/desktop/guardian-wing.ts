import sequence from '../assets/desktop/moonlit-lake/guardian-wingbeat.json';

import type { WingMotion } from './wing-motion';

export function guardianWing(slot: HTMLElement) {
  let sheet: HTMLImageElement | undefined;
  let loading: Promise<boolean> | undefined;

  const atlases: Partial<Record<WingMotion, { src: string; srcset: string; rows: number }>> =
    JSON.parse(slot.dataset.atlases!);
  let selected: WingMotion | undefined;
  let rows = 1;
  function prepare(id: WingMotion) {
    const atlas = atlases[id];
    if (!atlas) return Promise.resolve(false);
    if (loading && selected === id) return loading;
    selected = id;
    const image = new Image();
    sheet = image;
    image.alt = '';
    image.draggable = false;
    image.sizes = slot.dataset.sizes!;
    image.srcset = atlas.srcset;
    image.src = atlas.src;
    loading = image.decode().then(
      () => {
        // The wallpaper can be disabled (or the page left) during decoding.
        if (sheet !== image) return false;
        rows = atlas.rows;
        slot.style.setProperty('--sheet-height', 100 * rows + '%');
        slot.style.backgroundImage = `url("${image.currentSrc}")`;
        return true;
      },
      () => {
        if (sheet === image) loading = undefined;
        return false;
      },
    );
    return loading;
  }
  return {
    prepare,
    show(frame: number) {
      const x = (100 * (frame % sequence.columns)) / (sequence.columns - 1);
      const y = rows > 1 ? (100 * Math.floor(frame / sequence.columns)) / (rows - 1) : 0;
      slot.style.backgroundPosition = `${x}% ${y}%`;
    },
    release() {
      slot.style.removeProperty('background-image');
      slot.style.removeProperty('background-position');
      sheet = undefined;
      loading = undefined;
    },
  };
}
