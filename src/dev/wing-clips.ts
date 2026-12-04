import {
  AnimationClip,
  MathUtils,
  Quaternion,
  QuaternionKeyframeTrack,
  type Object3D,
} from 'three';
import type { WingMotion } from '../desktop/wing-motion';

type Cue = readonly [phase: number, extension: number, load: number];
// Shoulder lift, a brief high hover, a weighted downstroke, and a long settle.
// Load changes the pitch of the vanes on the return through the same silhouette.
const beats: Record<WingMotion, Cue[]> = {
  flap: [
    [0, 0, 0],
    [0.12, 0.06, -0.12],
    [0.36, 0.87, -0.3],
    [0.47, 1, 0],
    [0.57, 0.98, 0.34],
    [0.78, 0.19, 0.85],
    [0.92, 0.025, -0.12],
    [1, 0, 0],
  ],
  power: [
    [0, 0, 0],
    [0.1, 0.03, -0.3],
    [0.38, 1, -0.7],
    [0.49, 1.05, 0],
    [0.69, 0.25, 1],
    [0.84, 0.06, -0.28],
    [1, 0, 0],
  ],
  idle: [
    [0, 0, 0],
    [0.37, 0.085, -0.08],
    [0.68, 0.04, 0.1],
    [1, 0, 0],
  ],
  stretch: [
    [0, 0, 0],
    [0.22, 0.24, -0.15],
    [0.48, 0.96, 0],
    [0.66, 0.96, 0],
    [0.9, 0.12, 0.25],
    [1, 0, 0],
  ],
  awaken: [
    [0, 0, 0],
    [0.18, 0, 0],
    [0.32, 0.08, -0.1],
    [0.44, 0.05, 0.1],
    [0.67, 0.6, -0.16],
    [0.82, 0.38, 0.25],
    [1, 0, 0],
  ],
};
export interface WingJoint {
  node: Object3D;
  parent?: WingJoint;
  delay: number;
  orientation: (extension: number, load: number) => Quaternion;
}
export function wingClip(
  id: WingMotion,
  joints: WingJoint[],
  amplitude: number,
  intensity: number,
  rear: boolean,
) {
  const cues = beats[id];
  const tracks = joints.map((j) => {
    const times: number[] = [],
      values: number[] = [];
    const sample = (phase: number, opening: number, load: number) => {
      const extension = opening * amplitude,
        pressure = load * intensity;
      const q = j.orientation(extension, pressure);
      if (j.parent) q.premultiply(j.parent.orientation(extension, pressure).invert());
      times.push(phase + (j.delay + (rear ? 0.022 : 0)) * Math.sin(Math.PI * phase));
      values.push(...q.toArray());
    };
    sample(...cues[0]);
    for (let i = 1; i < cues.length; i++) {
      const a = cues[i - 1],
        b = cues[i];
      // Dense enough for the mixer to preserve the curved joint trajectory.
      const steps = Math.ceil((b[0] - a[0]) * 60);
      for (let k = 1; k <= steps; k++) {
        const t = k / steps,
          ease = MathUtils.smoothstep(t, 0, 1);
        sample(
          MathUtils.lerp(a[0], b[0], t),
          MathUtils.lerp(a[1], b[1], ease),
          MathUtils.lerp(a[2], b[2], ease),
        );
      }
    }
    return new QuaternionKeyframeTrack(j.node.name + '.quaternion', times, values);
  });
  return new AnimationClip(id, 1, tracks);
}
