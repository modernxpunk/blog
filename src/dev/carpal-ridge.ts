import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Object3D,
  type Texture,
} from 'three';

// The trabeculated leading edge wraps continuously across the elbow and carpus.
// Guide points ride the bones; only this soft outer sleeve bends at their joins.
export function carpalRidge(mount: Object3D, arm: Object3D[], texture: Texture, rear: boolean) {
  const material = new MeshStandardMaterial({
    map: texture,
    roughness: 0.53,
    color: rear ? 0xd6cdda : 0xfff6f2,
    emissive: 0x90848e,
    emissiveMap: texture,
    emissiveIntensity: 0.24,
  });
  const guides: [[number, number, number], number][] = [
    [[0, 0, 17], 0],
    [[-9, 78, 28], 0],
    [[-11, 0, 30], 1],
    [[-25, 85, 29], 1],
    [[-8, -12, 24], 2],
    [[1, 27, 24], 2],
    [[0, 95, 21], 2],
    [[0, 149, 12], 2],
  ];
  const curve = new CatmullRomCurve3(guides.map(() => new Vector3()));
  const rings = 56,
    sides = 20,
    geometry = new BufferGeometry();
  const positions = new Float32BufferAttribute(new Float32Array((rings + 1) * (sides + 1) * 3), 3);
  const uv: number[] = [],
    idx: number[] = [];
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j <= sides; j++) {
      const angle = (j / sides) * Math.PI * 2,
        t = i / rings;
      uv.push(0.5 + 0.495 * Math.cos(angle), Math.abs(1 - t * 1.65));
      const a = i * (sides + 1) + j,
        b = a + sides + 1;
      if (i < rings && j < sides) idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  geometry.setAttribute('position', positions);
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mount.add(mesh);
  const up = new Vector3(0, 0, 1),
    p = new Vector3(),
    axis = new Vector3(),
    side = new Vector3(),
    front = new Vector3();
  return {
    update() {
      guides.forEach(([offset, j], i) =>
        mount.worldToLocal(arm[j].localToWorld(curve.points[i].set(...offset))),
      );
      for (let i = 0; i <= rings; i++) {
        const t = i / rings;
        curve.getPoint(t, p);
        curve.getTangent(t, axis);
        side.crossVectors(axis, up).normalize();
        front.crossVectors(side, axis);
        const taper = Math.min(1, 8 * t, 5 * (1 - t));
        const radius = (15 + 5 * Math.sin(t * Math.PI)) * taper;
        for (let j = 0; j <= sides; j++) {
          const a = (j / sides) * Math.PI * 2,
            x = radius * Math.cos(a),
            z = radius * 0.85 * Math.sin(a);
          positions.setXYZ(
            i * (sides + 1) + j,
            p.x + side.x * x + front.x * z,
            p.y + side.y * x + front.y * z,
            p.z + side.z * x + front.z * z,
          );
        }
      }
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
