import sequence from '../assets/desktop/moonlit-lake/guardian-wingbeat.json';

import type { WingMotion } from './wing-motion';

export function guardianWing(slot: HTMLElement) {
  let sheet: HTMLImageElement | undefined;
  let loading: Promise<boolean> | undefined;

  const atlases: Record<
    WingMotion,
    { src: string; compact: string; compactCell: number; rows: number }
  > = JSON.parse(slot.dataset.atlases!);
  let selected: string | undefined;
  let rows = 1;
  function prepare(id: WingMotion) {
    const atlas = atlases[id];
    const pixels = slot.offsetWidth * devicePixelRatio;
    const url = pixels <= atlas.compactCell ? atlas.compact : atlas.src;
    if (loading && selected === url) return loading;
    selected = url;
    const image = new Image();
    sheet = image;
    image.src = url;
    loading = image.decode().then(
      () => {
        // The wallpaper can be disabled (or the page left) during decoding.
        if (sheet !== image) return false;
        rows = atlas.rows;
        slot.style.setProperty('--sheet-height', 100 * rows + '%');
        slot.style.backgroundImage = `url("${url}")`;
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
      slot.style.removeProperty('--sheet-height');
      sheet = undefined;
      loading = undefined;
    },
  };
}
