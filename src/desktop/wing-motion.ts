// Playback speed applies to the desktop. Frame rate controls atlas sampling;
// changing it requires rebaking the sheets. The playground can scrub freely.
export const wingPlayback = { speed: 1, frameRate: 24, idleDelayMs: 6800, maxFrames: 64 };
export const wingMotions = {
  idle: { label: 'Subtle Idle', duration: 3.4 },
  flap: { label: 'Realistic Flap', duration: 2 },
  power: { label: 'Powerful Flap', duration: 2.4 },
  stretch: { label: 'Wing Stretch', duration: 4.6 },
  awaken: { label: 'Awakening', duration: 3.2 },
} as const;
export type WingMotion = keyof typeof wingMotions;
