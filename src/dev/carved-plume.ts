import { BufferGeometry, Float32BufferAttribute } from 'three';

// Closed, lenticular section. The raised shaft, convex vanes, undercut rim and
// thinner reverse surface catch the two terrace lights as a feather turns.
export function carvedPlume(
  length: number,
  width: number,
  sweep: number,
  seed: number,
  shape: 'vane' | 'hook' = 'vane',
) {
  const rows = 48,
    sides = 32;
  const quill = shape !== 'vane';
  const baseCrop = quill ? 0.7 : Math.max(0, 0.5 - length / 620);
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    triangles: number[] = [];
  for (let row = 0; row <= rows; row++) {
    const t = (1 - Math.cos((Math.PI * row) / rows)) / 2;
    const envelope =
      shape === 'hook'
        ? Math.pow(1 - t, 0.7)
        : Math.pow(Math.sin(Math.PI * t), 0.38) * (0.72 + 0.28 * t);
    const radius = Math.max(0.025, (envelope * width) / 2);
    for (let side = 0; side <= sides; side++) {
      const angle = (side / sides) * Math.PI * 2,
        across = Math.cos(angle),
        face = Math.sin(angle);
      const crown = quill ? 0.8 : 0.31 + 0.19 * Math.exp(-10 * Math.abs(across));
      const x =
        sweep * (quill ? Math.sin(t * Math.PI) : t * t) + radius * across * (across < 0 ? 0.9 : 1);
      const z = width * 0.18 * Math.sin(Math.PI * t) + radius * face * crown;
      positions.push(x, t * length, z);
      // The engraved rachis runs down the crown on both faces.
      uv.push(0.5 + 0.49 * across, t + (1 - t) * (baseCrop + 0.035 * Math.sin(seed) ** 2));
      const shade = (0.51 + 0.56 * Math.sin(Math.PI * t * 0.65)) * (0.64 + 0.36 * Math.abs(face));
      const incision = quill
        ? 1
        : 1 -
          0.07 *
            Math.pow(Math.max(0, Math.cos(54 * t - 5 * Math.abs(across) + seed)), 10) *
            Math.abs(across);
      colors.push(shade * incision, shade * incision, shade * incision);
      if (row < rows && side < sides) {
        const a = row * (sides + 1) + side,
          b = a + sides + 1;
        triangles.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}
