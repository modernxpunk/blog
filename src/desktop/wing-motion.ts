// Time, shoulder lift, elbow extension, finger spread, knuckle bend, bank,
// membrane pressure and body recoil. Joint angles are in radians.
type Key = readonly [number, number, number, number, number, number, number, number];
interface Motion {
  label: string;
  duration: number;
  keys: readonly Key[];
}
const rest = (time: number): Key => [time, 0, 0, 0, 0, 0, 0, 0];

export const wingMotions = {
  idle: {
    label: 'Subtle Idle',
    duration: 3.4,
    keys: [
      rest(0),
      [0.27, 0.052, -0.028, -0.018, 0.035, 0.08, -0.08, 0.03],
      [0.48, 0.036, 0.045, -0.065, -0.025, 0.12, 0.14, 0.01],
      [0.73, 0.008, 0.016, -0.05, -0.045, 0.06, 0.05, 0],
      rest(1),
    ],
  },
  flap: {
    label: 'Realistic Flap',
    duration: 1.23,
    keys: [
      rest(0),
      [0.18, 0.22, -0.12, 0.05, 0.14, 0.56, -0.42, 0.17],
      [0.39, 0.48, 0.26, -0.54, 0.08, 0.38, -0.18, 0.55],
      [0.53, 0.32, 0.43, -0.76, -0.12, 0.08, 0.81, 0.83],
      [0.69, -0.05, 0.17, -0.48, -0.24, -0.28, 0.63, -0.17],
      [0.84, -0.045, -0.05, -0.04, 0.08, 0.15, -0.22, -0.04],
      rest(1),
    ],
  },
  power: {
    label: 'Powerful Flap',
    duration: 1.65,
    keys: [
      rest(0),
      [0.17, -0.08, 0.07, 0.05, 0.15, 0.33, -0.16, -0.32],
      [0.38, 0.56, -0.01, -0.22, 0.18, 0.79, -0.76, 0.44],
      [0.51, 0.65, 0.52, -0.93, -0.07, 0.2, 0.24, 0.79],
      [0.64, 0.12, 0.43, -1.04, -0.32, -0.32, 1, 1],
      [0.73, -0.11, 0.14, -0.56, -0.38, -0.48, 0.69, -0.38],
      [0.87, 0.04, -0.08, -0.035, 0.19, 0.23, -0.43, 0.04],
      rest(1),
    ],
  },
  stretch: {
    label: 'Wing Stretch',
    duration: 4.6,
    keys: [
      rest(0),
      [0.18, 0.27, 0.02, -0.1, 0.12, 0.26, -0.1, 0.18],
      [0.43, 0.45, 0.44, -0.85, -0.15, 0.06, 0, 0.42],
      [0.63, 0.45, 0.44, -0.85, -0.15, 0.06, 0, 0.42],
      [0.78, 0.34, 0.23, -0.48, 0.18, 0.52, -0.22, 0.19],
      [0.9, 0.09, -0.035, -0.07, 0.12, 0.24, -0.06, 0.04],
      rest(1),
    ],
  },
  awaken: {
    label: 'Awakening',
    duration: 3.2,
    keys: [
      rest(0),
      rest(0.22),
      [0.33, 0.02, -0.01, 0.012, 0.11, 0.17, -0.06, 0.025],
      [0.41, 0.02, 0.01, 0.009, 0.035, 0.08, 0, 0.035],
      [0.62, 0.35, 0.12, -0.2, 0.12, 0.44, -0.21, 0.37],
      [0.76, 0.31, 0.31, -0.53, -0.13, 0.08, 0.29, 0.43],
      [0.9, 0.08, 0.04, -0.17, 0.055, 0.22, -0.06, 0.09],
      rest(1),
    ],
  },
} as const satisfies Record<string, Motion>;
export type WingMotion = keyof typeof wingMotions;

function slope(a: Key, b: Key, channel: number) {
  return (b[channel] - a[channel]) / (b[0] - a[0]);
}

// Limit the tangent at a reversal or hold. Each channel keeps its own timing
// without stopping every joint whenever another joint reaches a key pose.
function tangent(keys: readonly Key[], i: number, channel: number) {
  if (i === 0 || i === keys.length - 1) return 0;
  const before = slope(keys[i - 1], keys[i], channel);
  const after = slope(keys[i], keys[i + 1], channel);
  return before * after > 0 ? (2 * before * after) / (before + after) : 0;
}

export function wingPose(id: WingMotion, phase: number, intensity = 1, amplitude = 1) {
  const keys: readonly Key[] = wingMotions[id].keys;
  const time = Math.max(0, Math.min(1, phase));
  let end = 1;
  while (keys[end][0] < time) end++;
  const start = end - 1;
  const span = keys[end][0] - keys[start][0];
  const u = (time - keys[start][0]) / span;
  function channel(c: number) {
    const mix = u * u * (3 - 2 * u);
    return (
      keys[start][c] +
      (keys[end][c] - keys[start][c]) * mix +
      span * u * (1 - u) * ((1 - u) * tangent(keys, start, c) - u * tangent(keys, end, c))
    );
  }
  return {
    shoulder: channel(1) * amplitude,
    elbow: channel(2) * amplitude,
    spread: channel(3) * amplitude,
    curl: channel(4) * amplitude * intensity,
    bank: channel(5) * amplitude,
    pressure: channel(6) * intensity * amplitude,
    recoil: channel(7) * intensity * amplitude,
  };
}
