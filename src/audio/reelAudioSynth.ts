import type { TrackId } from '../types';

function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface ReelNote {
  time: number;
  midi: number;
  dur: number;
  vel: number;
}

interface ReelChord {
  time: number;
  midis: number[];
  dur: number;
}

interface ReelArrangement {
  chords: ReelChord[];
  melody: ReelNote[];
  bass: ReelNote[];
  leadWave: OscillatorType;
}

// Crisp, uplifting 6-second musical cuts matched to the live stage tracks
const REEL_ARRANGEMENTS: Record<Exclude<TrackId, 'custom'>, ReelArrangement> = {
  auld: {
    leadWave: 'sine',
    chords: [
      { time: 0.0, midis: [53, 57, 60, 65], dur: 2.0 }, // F
      { time: 2.0, midis: [48, 55, 60, 64], dur: 2.0 }, // C
      { time: 4.0, midis: [53, 57, 60, 65], dur: 2.0 }, // F resolve
    ],
    bass: [
      { time: 0.0, midi: 41, dur: 1.9, vel: 0.65 },
      { time: 2.0, midi: 36, dur: 1.9, vel: 0.6 },
      { time: 4.0, midi: 41, dur: 1.9, vel: 0.68 },
    ],
    melody: [
      { time: 0.05, midi: 60, dur: 0.55, vel: 0.78 },
      { time: 0.6, midi: 65, dur: 0.85, vel: 0.88 },
      { time: 1.45, midi: 65, dur: 0.45, vel: 0.7 },
      { time: 1.95, midi: 69, dur: 0.6, vel: 0.9 },
      { time: 2.55, midi: 67, dur: 0.85, vel: 0.84 },
      { time: 3.4, midi: 65, dur: 0.45, vel: 0.72 },
      { time: 3.9, midi: 67, dur: 0.55, vel: 0.82 },
      { time: 4.45, midi: 72, dur: 1.35, vel: 0.95 },
    ],
  },
  midnight: {
    leadWave: 'triangle',
    chords: [
      { time: 0.0, midis: [48, 55, 60, 64, 67], dur: 1.5 }, // C
      { time: 1.5, midis: [55, 59, 62, 67], dur: 1.5 }, // G
      { time: 3.0, midis: [57, 60, 64, 69], dur: 1.5 }, // Am
      { time: 4.5, midis: [53, 57, 60, 65], dur: 1.5 }, // F -> sparkling resolve
    ],
    bass: [
      { time: 0.0, midi: 36, dur: 0.7, vel: 0.7 },
      { time: 0.75, midi: 36, dur: 0.7, vel: 0.55 },
      { time: 1.5, midi: 43, dur: 0.7, vel: 0.7 },
      { time: 2.25, midi: 43, dur: 0.7, vel: 0.55 },
      { time: 3.0, midi: 45, dur: 0.7, vel: 0.7 },
      { time: 3.75, midi: 45, dur: 0.7, vel: 0.55 },
      { time: 4.5, midi: 41, dur: 1.4, vel: 0.75 },
    ],
    melody: [
      { time: 0.05, midi: 72, dur: 0.42, vel: 0.85 },
      { time: 0.45, midi: 76, dur: 0.42, vel: 0.86 },
      { time: 0.9, midi: 79, dur: 0.58, vel: 0.94 },
      { time: 1.55, midi: 74, dur: 0.65, vel: 0.84 },
      { time: 2.25, midi: 71, dur: 0.55, vel: 0.78 },
      { time: 3.0, midi: 76, dur: 0.45, vel: 0.88 },
      { time: 3.45, midi: 79, dur: 0.45, vel: 0.9 },
      { time: 3.9, midi: 81, dur: 0.58, vel: 0.94 },
      { time: 4.55, midi: 84, dur: 1.25, vel: 0.98 },
    ],
  },
  pulse: {
    leadWave: 'sine',
    chords: [
      { time: 0.0, midis: [45, 52, 57, 60, 64], dur: 1.5 }, // Am7
      { time: 1.5, midis: [41, 48, 53, 57, 60], dur: 1.5 }, // Fmaj7
      { time: 3.0, midis: [48, 55, 60, 64, 67], dur: 1.5 }, // Cmaj7
      { time: 4.5, midis: [43, 50, 55, 59, 62], dur: 1.5 }, // G6
    ],
    bass: [
      { time: 0.0, midi: 33, dur: 1.4, vel: 0.76 },
      { time: 1.5, midi: 29, dur: 1.4, vel: 0.76 },
      { time: 3.0, midi: 36, dur: 1.4, vel: 0.76 },
      { time: 4.5, midi: 31, dur: 1.4, vel: 0.76 },
    ],
    melody: [
      { time: 0.08, midi: 76, dur: 0.7, vel: 0.75 },
      { time: 0.85, midi: 79, dur: 0.55, vel: 0.78 },
      { time: 1.55, midi: 72, dur: 0.85, vel: 0.76 },
      { time: 2.5, midi: 74, dur: 0.45, vel: 0.7 },
      { time: 3.05, midi: 76, dur: 0.7, vel: 0.8 },
      { time: 3.85, midi: 81, dur: 0.65, vel: 0.86 },
      { time: 4.55, midi: 79, dur: 1.2, vel: 0.82 },
    ],
  },
};

export interface ReelAudioHandle {
  stream: MediaStream;
  audioTrack: MediaStreamTrack;
  stop: () => void;
}

/**
 * Creates an isolated Web Audio graph scheduled for `durationSec` and routed
 * into a MediaStreamAudioDestinationNode so exported Video Reels include crisp
 * festive music without interrupting live page playback.
 */
export function createReelAudioStream(
  trackId: TrackId,
  durationSec = 6
): ReelAudioHandle | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
  } catch {
    return null;
  }

  if (typeof ctx.createMediaStreamDestination !== 'function') {
    void ctx.close().catch(() => undefined);
    return null;
  }

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }

  const dest = ctx.createMediaStreamDestination();
  const audioTrack = dest.stream.getAudioTracks()[0];
  if (!audioTrack) {
    void ctx.close().catch(() => undefined);
    return null;
  }

  const now = ctx.currentTime + 0.04;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(0.72, now + 0.14);
  master.gain.setValueAtTime(0.72, now + Math.max(0.5, durationSec - 0.85));
  master.gain.exponentialRampToValueAtTime(0.0001, now + durationSec - 0.04);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 18;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.01;
  comp.release.value = 0.18;

  // Lightweight stereo shimmer impulse
  const dry = ctx.createGain();
  dry.gain.value = 0.78;
  const wet = ctx.createGain();
  wet.gain.value = 0.38;

  const convolver = ctx.createConvolver();
  const irLen = Math.floor(ctx.sampleRate * 1.9);
  const irBuf = ctx.createBuffer(2, irLen, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = irBuf.getChannelData(ch);
    for (let i = 0; i < irLen; i++) {
      const env = Math.pow(1 - i / irLen, 2.5);
      data[i] = (Math.random() * 2 - 1) * env * 0.4;
    }
  }
  convolver.buffer = irBuf;

  dry.connect(comp);
  convolver.connect(wet);
  wet.connect(comp);
  comp.connect(master);
  master.connect(dest);

  const scoreKey: Exclude<TrackId, 'custom'> = trackId === 'custom' ? 'midnight' : trackId;
  const score = REEL_ARRANGEMENTS[scoreKey];
  const scale = durationSec / 6;

  // Opening festive sparkle chime
  const introNotes = [67, 72, 76, 79];
  introNotes.forEach((midi, idx) => {
    if (!ctx) return;
    const t = now + idx * 0.065;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(mtof(midi), t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.08, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    osc.connect(g);
    g.connect(convolver);
    osc.start(t);
    osc.stop(t + 1.05);
  });

  // Warm pad chords
  for (const ch of score.chords) {
    const start = now + ch.time * scale;
    const dur = ch.dur * scale;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(scoreKey === 'pulse' ? 980 : 1380, start);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.062, start + 0.25);
    env.gain.setValueAtTime(0.056, start + Math.max(0.28, dur * 0.72));
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur + 0.15);
    lp.connect(env);
    env.connect(dry);
    env.connect(convolver);

    for (const midi of ch.midis) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(mtof(midi), start);
      osc.connect(lp);
      osc.start(start);
      osc.stop(start + dur + 0.2);
    }

    // Gentle eighth-note music-box sparkle arpeggio
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const t = start + (dur / steps) * s;
      const arpMidi = ch.midis[s % ch.midis.length] + 12;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(mtof(arpMidi), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(g);
      g.connect(convolver);
      osc.start(t);
      osc.stop(t + 0.46);
    }
  }

  // Sub-bass anchor
  for (const b of score.bass) {
    const start = now + b.time * scale;
    const dur = b.dur * scale;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(mtof(b.midi), start);
    lp.type = 'lowpass';
    lp.frequency.value = 250;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.16 * b.vel, start + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0004, start + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(dry);
    osc.start(start);
    osc.stop(start + dur + 0.08);
  }

  // Bell-like lead melody
  for (const note of score.melody) {
    const start = now + note.time * scale;
    const dur = note.dur * scale;
    const freq = mtof(note.midi);
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const g = ctx.createGain();
    const hg = ctx.createGain();

    osc.type = score.leadWave;
    osc.frequency.setValueAtTime(freq, start);
    harm.type = 'sine';
    harm.frequency.setValueAtTime(freq * 2, start);

    const peak = 0.16 * note.vel;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0006, start + Math.max(0.35, dur * 1.15));

    hg.gain.setValueAtTime(0.0001, start);
    hg.gain.linearRampToValueAtTime(peak * 0.28, start + 0.008);
    hg.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(0.55, dur * 0.65));

    osc.connect(g);
    harm.connect(hg);
    hg.connect(g);
    g.connect(dry);
    g.connect(convolver);

    osc.start(start);
    harm.start(start);
    osc.stop(start + Math.max(0.4, dur * 1.25));
    harm.stop(start + Math.max(0.4, dur * 1.25));
  }

  let closed = false;
  const stop = () => {
    if (closed) return;
    closed = true;
    try {
      audioTrack.stop();
    } catch {
      // ignore
    }
    if (ctx) {
      void ctx.close().catch(() => undefined);
      ctx = null;
    }
  };

  return { stream: dest.stream, audioTrack, stop };
}
