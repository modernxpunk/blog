import type { Point } from './engine';

const sounds = {
  fist: [0.12, 110, 47, 0.44, 'triangle'],
  chainsaw: [0.15, 86, 64, 0.28, 'sawtooth'],
  pistol: [0.15, 191, 57, 0.47, 'triangle'],
  shotgun: [0.28, 140, 37, 0.67, 'triangle'],
  chaingun: [0.13, 143, 55, 0.45, 'triangle'],
  rocket: [0.38, 260, 74, 0.62, 'sawtooth'],
  plasma: [0.18, 920, 190, 0.12, 'square'],
  bfg: [0.45, 420, 62, 0.33, 'sawtooth'],
  wake: [0.31, 101, 153, 0.3, 'sawtooth'],
  'enemy-attack': [0.21, 146, 53, 0.43, 'sawtooth'],
  'enemy-pain': [0.19, 117, 76, 0.31, 'sawtooth'],
  'enemy-death': [0.43, 149, 33, 0.35, 'sawtooth'],
  pickup: [0.13, 530, 880, 0, 'triangle'],
  door: [0.48, 67, 39, 0.36, 'square'],
  lift: [0.52, 49, 64, 0.24, 'square'],
  switch: [0.095, 330, 95, 0.26, 'triangle'],
  explosion: [0.55, 104, 27, 0.77, 'triangle'],
  'player-pain': [0.2, 171, 71, 0.22, 'sawtooth'],
  'player-death': [0.63, 123, 30, 0.32, 'sawtooth'],
  exit: [0.28, 349, 699, 0, 'triangle'],
} as const satisfies Record<string, readonly [number, number, number, number, OscillatorType]>;

export type SoundKind = keyof typeof sounds;

// Original bass sequence at 126 BPM, with fifths on the accented downbeats.
const bass = [41, 41, 43, 41, 0, 48, 46, 43, 39, 39, 0, 43, 42, 41, 36, 0];
const noteLength = 60 / 126 / 2;

export class ClassicAudio {
  private context?: AudioContext;
  private output?: GainNode;
  private grit?: AudioBuffer;
  private timer?: number;
  private music = false;
  private muted = false;
  private beat = 0;
  private nextNote = 0;
  private voices = 0;
  private musicGain?: GainNode;

  resume() {
    if (!this.context) {
      if (typeof AudioContext === 'undefined') return;
      try {
        this.context = new AudioContext();
      } catch {
        return;
      }
      const context = this.context;
      this.output = context.createGain();
      this.output.gain.value = this.muted ? 0 : 0.55;
      this.output.connect(context.destination);
      this.musicGain = context.createGain();
      this.musicGain.gain.value = 0.32;
      this.musicGain.connect(this.output);
      this.grit = context.createBuffer(1, Math.ceil(context.sampleRate * 0.7), context.sampleRate);
      const data = this.grit.getChannelData(0);
      let seed = 7756;
      for (let i = 0; i < data.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        data[i] = (seed >>> 16) / 32768 - 1;
      }
    }
    void this.context
      .resume()
      .then(() => this.updateMusic())
      .catch(() => {});
  }

  play(kind: SoundKind, listener: Point & { angle: number }, at?: Point) {
    const context = this.context;
    if (!context || context.state !== 'running' || this.muted || this.voices >= 20) return;
    const [duration, pitch, endPitch, noise, type] = sounds[kind];
    const dx = at ? at.x - listener.x : 0;
    const dy = at ? at.y - listener.y : 0;
    const distance = Math.hypot(dx, dy);
    const gain = 0.67 / (1 + distance * distance * 0.15);
    if (gain < 0.012) return;

    const panner = context.createStereoPanner();
    panner.pan.value =
      distance > 0
        ? Math.max(
            -1,
            Math.min(1, (dy * Math.cos(listener.angle) - dx * Math.sin(listener.angle)) / distance),
          )
        : 0;
    panner.connect(this.output!);
    this.voices++;
    const time = context.currentTime;
    const carrier = this.tone(time, duration, pitch, endPitch, gain * (1 - noise), type, panner);
    if (noise) this.noise(time, duration, gain * noise, panner, 450 + pitch * 4);
    carrier.addEventListener(
      'ended',
      () => {
        panner.disconnect();
        if (this.context === context) this.voices--;
      },
      { once: true },
    );
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.context && this.output) {
      this.output.gain.setTargetAtTime(muted ? 0 : 0.55, this.context.currentTime, 0.025);
    }
    this.updateMusic();
  }

  setMusic(playing: boolean) {
    this.music = playing;
    this.updateMusic();
  }

  dispose() {
    this.setMusic(false);
    if (this.context) void this.context.close().catch(() => {});
    this.context = undefined;
    this.output = undefined;
    this.grit = undefined;
    this.musicGain = undefined;
    this.voices = 0;
  }

  private updateMusic() {
    const context = this.context;
    if (!context || !this.musicGain) return;
    const playing = this.music && !this.muted && context.state === 'running';
    if (playing) {
      if (this.timer !== undefined) return;
      this.musicGain.gain.setTargetAtTime(0.32, context.currentTime, 0.025);
      this.nextNote = context.currentTime + 0.02;
      this.timer = window.setInterval(() => this.scheduleMusic(), 70);
      this.scheduleMusic();
    } else {
      if (this.timer === undefined) return;
      window.clearInterval(this.timer);
      this.timer = undefined;
      this.musicGain.gain.setTargetAtTime(0, context.currentTime, 0.025);
    }
  }

  private scheduleMusic() {
    const time = this.context!.currentTime;
    const output = this.musicGain!;
    if (this.nextNote < time) this.nextNote = time;
    while (this.nextNote < time + 0.16) {
      const step = this.beat % bass.length;
      const note = bass[step];
      const start = this.nextNote;
      if (note) {
        const hz = 440 * 2 ** ((note - 69) / 12);
        this.tone(start, 0.18, hz, hz * 0.99, 0.28, 'sawtooth', output);
        if (step % 4 === 0) this.tone(start, 0.31, hz * 3, hz * 2.99, 0.14, 'square', output);
      }
      if (step % 4 === 0) this.tone(start, 0.12, 99, 35, 0.38, 'sine', output);
      if (step % 4 === 2) this.noise(start, 0.09, 0.24, output, 2100);
      this.beat++;
      this.nextNote += noteLength;
    }
  }

  private envelope(start: number, duration: number, gain: number, output: AudioNode) {
    const envelope = this.context!.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    envelope.connect(output);
    return envelope;
  }

  private tone(
    start: number,
    duration: number,
    pitch: number,
    endPitch: number,
    gain: number,
    type: OscillatorType,
    output: AudioNode,
  ) {
    const oscillator = this.context!.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(pitch, start);
    oscillator.frequency.exponentialRampToValueAtTime(endPitch, start + duration);
    const envelope = this.envelope(start, duration, gain, output);
    oscillator.connect(envelope);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + duration);
    return oscillator;
  }

  private noise(start: number, duration: number, gain: number, output: AudioNode, cutoff: number) {
    const context = this.context!;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(90, cutoff / 7), start + duration);
    source.buffer = this.grit!;
    source.connect(filter);
    const envelope = this.envelope(start, duration, gain, output);
    filter.connect(envelope);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    source.start(start);
    source.stop(start + duration);
  }
}
