type Rect = { left: number; top: number; width: number; height: number };

const smooth = (n: number) => {
  const t = Math.min(1, Math.max(0, n));
  return t * t * (3 - 2 * t);
};

// A visitor lets the desktop write directly into its GPU buffer and the recipe draw the same rows.
export function forEachGenieRow(
  from: Rect,
  to: Rect,
  progress: number,
  bands: number,
  visit: (row: number, x: number, y: number, width: number) => void,
  edgeLead = 0.3,
) {
  const below = to.top + to.height / 2 >= from.top + from.height / 2;
  // The near edge reaches the dock first. The rim follows it down the curved throat.
  const delay = edgeLead * (0.17 / 0.3);
  const rim = smooth((progress - delay) / (1 - delay));
  const lip = smooth(progress / (1 - edgeLead));
  const upper = below ? rim : lip;
  const lower = below ? lip : rim;
  const yTop = from.top + (to.top - from.top) * upper;
  const bottom = from.top + from.height;
  const yBottom = bottom + (to.top + to.height - bottom) * lower;
  for (let i = 0; i <= bands; i++) {
    const v = i / bands;
    const pull = upper + (lower - upper) * smooth(v);
    const x = from.left + (to.left - from.left) * pull;
    const span = from.width + (to.width - from.width) * pull;
    // Compress the UV rows nearest the dock without letting the surface fold over.
    const depth = v + (lower - upper) * 0.45 * v * (1 - v);
    const y = yTop + depth * (yBottom - yTop);
    visit(i, x, y, span);
  }
}
