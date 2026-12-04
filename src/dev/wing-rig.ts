import {
  AnimationMixer,
  AnimationClip,
  QuaternionKeyframeTrack,
  type AnimationAction,
  Group,
  Bone,
  Mesh,
  MeshStandardMaterial,
  MathUtils,
  Quaternion,
  Matrix4,
  Texture,
  Vector3,
  type BufferGeometry,
} from 'three';
import { wingClip, type WingJoint } from './wing-clips';
import { carpalRidge } from './carpal-ridge';
import { carvedPlume } from './carved-plume';
import type { WingMotion } from '../desktop/wing-motion';

export const plate = { width: 370, height: 640 };
type Direction = readonly [number, number, number];
const arm = { humerus: 160, ulna: 188, hand: 152 };
const forward = new Vector3(0, 0, 1);
// Build a frame whose Y axis runs along the bone and whose carved face is
// turned toward the viewer. Pitch feathers independently around their shafts.
function attitude(direction: Vector3, pitch: number) {
  const y = direction.normalize(),
    x = new Vector3().crossVectors(y, forward).normalize();
  const z = new Vector3().crossVectors(x, y);
  return new Quaternion()
    .setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), MathUtils.degToRad(pitch)));
}
function trajectory(folded: Direction, open: Direction, bank = 0): WingJoint['orientation'] {
  return (extension, load) =>
    attitude(
      new Vector3(...folded).normalize().lerp(new Vector3(...open).normalize(), extension),
      bank * load,
    );
}

export function articulatedWing(texture: Texture, rear: boolean, trimTexture = texture) {
  const joints: WingJoint[] = [],
    geometries: BufferGeometry[] = [];
  const material = new MeshStandardMaterial({
    map: texture,
    bumpMap: texture,
    bumpScale: 0.75,
    vertexColors: true,
    color: rear ? 0xa4a4b5 : 0xe1e2ed,
    roughness: 0.82,
    metalness: 0.04,
  });
  function joint(
    name: string,
    parent: WingJoint | undefined,
    along: number,
    depth: number,
    delay: number,
    orientation: WingJoint['orientation'],
  ) {
    const node = new Bone();
    node.name = name;
    node.position.set(0, along, depth);
    parent?.node.add(node);
    const result = { node, parent, delay, orientation };
    joints.push(result);
    return result;
  }
  function carve(
    parent: WingJoint,
    name: string,
    length: number,
    width: number,
    bow: number,
    seed: number,
    shape: 'vane' | 'hook' = 'vane',
  ) {
    const geometry = carvedPlume(length, width, bow, seed, shape);
    geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.node.add(mesh);
    return mesh;
  }
  const shoulder = joint('shoulder', undefined, 0, 0, 0, trajectory([62, 74, -126], [26, 145, 65]));
  const elbow = joint(
    'elbow',
    shoulder,
    arm.humerus,
    0,
    0.008,
    trajectory([-96, 108, 112], [-40, 169, 63]),
  );
  const wrist = joint(
    'wrist',
    elbow,
    arm.ulna,
    0,
    0.017,
    trajectory([0.59, -0.89, 0.2], [0.91, 0.18, 0.26]),
  );
  const alula = carve(wrist, 'thumb-claw', 48, 29, -18, 2, 'hook');
  alula.position.set(-2, 4, 25);
  alula.rotation.z = 0.97;

  function plumage(parent: WingJoint, count: number, span: number, primary: boolean) {
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const length = primary ? 234 + 89 * u : 184 + 57 * u;
      const closed: Direction = [0.48 + 0.13 * u, -1, 0.03];
      const angle = MathUtils.degToRad(primary ? -59 + 58 * u : -70 + 20 * u);
      const opened: Direction = [Math.cos(angle), Math.sin(angle), 0.19 + 0.12 * u];
      const feather = joint(
        (primary ? 'primary' : 'secondary') + i,
        parent,
        span * (0.07 + 0.91 * u),
        -12 + 0.8 * i,
        0.024 + 0.018 * u,
        trajectory(closed, opened, primary ? 16 : 9),
      );
      const width = primary ? 83 - 9 * u : 74;
      carve(feather, 'flight-feather', length, width, primary ? -13 : -7, i);
      // Coverts shingle across the roots, filling the fan while the long tips
      // separate. Their thicker bevel is visible in both folded and raised poses.
      const covert = carve(feather, 'greater-covert', length * 0.66, width * 0.86, -3, i + 2);
      covert.position.set(-width * 0.085, 3, 17);
      covert.rotation.z = 0.18;
      const lesser = carve(feather, 'lesser-covert', length * 0.36, width * 0.67, 3, i + 4);
      lesser.position.set(-width * 0.09, 3, 26);
      lesser.rotation.z = 0.21;
    }
  }
  // Short scapular plates close the axilla and continue the coverts onto the back.
  for (let i = 0; i < 6; i++) {
    const u = i / 5;
    const feather = joint(
      'scapular' + i,
      shoulder,
      arm.humerus * (0.1 + 0.85 * u),
      -6,
      0.018,
      trajectory([0.47, -1, 0.12], [0.72, -0.85, 0.24], 6),
    );
    carve(feather, 'scapular', 82 + 74 * u, 48 + 17 * u, -7, i + 7);
    carve(feather, 'scapular-covert', 52 + 36 * u, 40, -2, i).position.z = 10;
  }
  plumage(elbow, 7, arm.ulna, false);
  plumage(wrist, 7, arm.hand, true);
  const mount = new Group();
  mount.position.set(79, -257, 0);
  mount.add(shoulder.node);
  if (rear) {
    // Reflect about the spine in this three-quarter view. The far socket
    // sits behind the rib cage and slightly higher in the picture.
    const side = new Vector3(0.66, 0.15, 0.74).normalize();
    mount.matrix.makeBasis(
      new Vector3(1, 0, 0).reflect(side),
      new Vector3(0, 1, 0).reflect(side),
      new Vector3(0, 0, 1).reflect(side),
    );
    mount.matrix.setPosition(mount.position.addScaledVector(side, -80));
    mount.matrixAutoUpdate = false;
    mount.matrixWorldNeedsUpdate = true;
  }
  const ridge = carpalRidge(mount, [shoulder.node, elbow.node, wrist.node], trimTexture, rear);
  const mixer = new AnimationMixer(shoulder.node);
  let settings = '';
  let action: AnimationAction;
  let lastPaint = 0;
  const transitionSeconds = 0.16;
  return {
    mount,
    paint(id: WingMotion, phase: number, intensity: number, amplitude: number, playing = false) {
      const key = [id, intensity, amplitude].join('/');
      if (key !== settings) {
        // Capture the displayed pose, including a partly completed blend.
        const previous =
          playing && action
            ? new AnimationClip(
                'previous',
                1,
                joints.map(
                  ({ node: bone }) =>
                    new QuaternionKeyframeTrack(
                      bone.name + '.quaternion',
                      [0],
                      bone.quaternion.toArray(),
                    ),
                ),
              )
            : undefined;
        mixer.stopAllAction();
        mixer.uncacheRoot(shoulder.node);
        action = mixer.clipAction(wingClip(id, joints, amplitude, intensity, rear)).play();
        action.paused = true; // The playground's shared scrubber supplies clip time.
        if (previous) {
          mixer.clipAction(previous).play().fadeOut(transitionSeconds);
          action.fadeIn(transitionSeconds);
        }
        settings = key;
      }
      action.time = phase;
      const now = performance.now() / 1000;
      mixer.update(playing ? Math.min(now - lastPaint, transitionSeconds) : transitionSeconds);
      lastPaint = now;
      ridge.update();
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(shoulder.node);
      for (const geometry of geometries) geometry.dispose();
      ridge.dispose();
      material.dispose();
    },
  };
}
