import { forEachGenieRow } from '@/desktop/genie-geometry';

export const studyWindow = { left: 39, top: 41, width: 304, height: 158 };
export const studyDock = { left: 536, top: 228, width: 40, height: 34 };
export const initialPhase = 44;
export const presets = [
  { name: 'In unison', lead: 0, duration: 400 },
  { name: 'Classic', lead: 30, duration: 620 },
  { name: 'Deep pull', lead: 55, duration: 980 },
];

export function dockAt(position: number) {
  return { ...studyDock, left: 39 + (studyDock.left - 39) * (position / 100) };
}

// Draw an engraved rose on the same surface as the grid so the content visibly bends with it.
export function studyPaths(progress: number, lead = 30, dock = studyDock) {
  const rows: { x: number; y: number; width: number }[] = [];
  const bands = 48;
  forEachGenieRow(
    studyWindow,
    dock,
    progress,
    bands,
    (_, x, y, width) => {
      rows.push({ x, y, width });
    },
    lead / 100,
  );
  function point(u: number, v: number) {
    const row = v * bands;
    const a = rows[Math.floor(row)];
    const b = rows[Math.min(bands, Math.ceil(row))];
    const f = row % 1;
    return `${(a.x + u * a.width + f * (b.x - a.x + u * (b.width - a.width))).toFixed(2)},${(a.y + f * (b.y - a.y)).toFixed(2)}`;
  }
  const column = (u: number) => rows.map((_, i) => point(u, i / bands));
  const surface = 'M' + [...column(0), ...column(1).reverse()].join('L') + 'Z';
  let grid = '';
  for (let i = 1; i < 12; i++) grid += 'M' + column(i / 12).join('L');
  for (let i = 1; i < 8; i++) grid += 'M' + point(0, i / 8) + 'L' + point(1, i / 8);

  let engraving = '';
  for (const curve of ['ring', 'petals']) {
    const line = [];
    for (let i = 0; i <= 144; i++) {
      const angle = (2 * Math.PI * i) / 144;
      const r = curve === 'ring' ? 1 : 0.58 + 0.36 * Math.cos(8 * angle);
      line.push(point(0.5 + 0.163 * r * Math.cos(angle), 0.55 + 0.315 * r * Math.sin(angle)));
    }
    engraving += 'M' + line.join('L') + 'Z';
  }
  const titlebar = 'M' + point(0, 0.12) + 'L' + point(1, 0.12);
  const widthPercent = (index: number) => Math.round((100 * rows[index].width) / studyWindow.width);
  return { surface, grid, engraving, titlebar, top: widthPercent(0), bottom: widthPercent(bands) };
}
