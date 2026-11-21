import sequence from '../assets/desktop/moonlit-lake/guardian-wingbeat.json';

export function guardianWing(slot: HTMLElement) {
  let sheet: HTMLImageElement | undefined;
  let loading: Promise<boolean> | undefined;

  function prepare() {
    if (loading) return loading;
    const image = new Image();
    sheet = image;
    image.alt = '';
    image.draggable = false;
    image.sizes = slot.dataset.sizes!;
    image.srcset = slot.dataset.srcset!;
    image.src = slot.dataset.wingSequence!;
    loading = image.decode().then(
      () => {
        // The wallpaper can be disabled (or the page left) during decoding.
        if (sheet !== image) return false;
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
      const y = (100 * Math.floor(frame / sequence.columns)) / (sequence.rows - 1);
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
