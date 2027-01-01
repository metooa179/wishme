import type { TrackId } from '../types';

/**
 * Polyphonic Web Audio API music engine with synthesized stereo hall reverb,
 * warm harmonic pads, crystalline bells, soft sub-bass, and optional firework SFX.
 * Runs 100% client-side with zero external audio dependencies.
 */

// Helper: MIDI note number to frequency in Hz
function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface MelodyEvent {
  /** Beat offset inside the loop */
  beat: number;
  /** MIDI note */
  note: number;
  /** Duration in beats */
  dur: number;
  /** Relative gain 0..1 */
  vel?: number;
}

interface ChordEvent {
  beat: number;
  notes: number[];
  dur: number;
}

interface TrackScore {
  bpm: number;
  loopBeats: number;
  melody: MelodyEvent[];
  chords: ChordEvent[];
  bass: MelodyEvent[];
  arpPattern: number[];
  leadWave: OscillatorType;
}

// 1. Auld Lang Syne (F major, warm nostalgic music-box arrangement)
const AULD_LANG_SYNE: TrackScore = {
  bpm: 84,
  loopBeats: 32,
  leadWave: 'sine',
  melody: [
    // Phrase 1: "Should auld acquaintance be forgot"
    { beat: 0, note: 60, dur: 1, vel: 0.72 }, // C4
    { beat: 1, note: 65, dur: 1.5, vel: 0.85 }, // F4
    { beat: 2.5, note: 65, dur: 0.5, vel: 0.6 },
    { beat: 3, note: 65, dur: 1, vel: 0.75 },
    { beat: 4, note: 69, dur: 1, vel: 0.88 }, // A4
    { beat: 5, note: 67, dur: 1.5, vel: 0.82 }, // G4
    { beat: 6.5, note: 65, dur: 0.5, vel: 0.62 },
    { beat: 7, note: 67, dur: 1, vel: 0.75 },
    // Phrase 2: "And never brought to mind?"
    { beat: 8, note: 69, dur: 0.5, vel: 0.8 }, // A4
    { beat: 8.5, note: 67, dur: 0.5, vel: 0.65 },
    { beat: 9, note: 65, dur: 1.5, vel: 0.85 }, // F4
    { beat: 10.5, note: 65, dur: 0.5, vel: 0.6 },
    { beat: 11, note: 69, dur: 1, vel: 0.78 },
    { beat: 12, note: 72, dur: 1, vel: 0.9 }, // C5
    { beat: 13, note: 74, dur: 2.5, vel: 0.92 }, // D5
    { beat: 15.5, note: 74, dur: 0.5, vel: 0.65 },
    // Phrase 3: "Should auld acquaintance be forgot"
    { beat: 16, note: 72, dur: 1.5, vel: 0.88 }, // C5
    { beat: 17.5, note: 69, dur: 0.5, vel: 0.7 }, // A4
    { beat: 18, note: 69, dur: 1, vel: 0.76 },
    { beat: 19, note: 65, dur: 1, vel: 0.8 }, // F4
    { beat: 20, note: 67, dur: 1.5, vel: 0.82 }, // G4
    { beat: 21.5, note: 65, dur: 0.5, vel: 0.65 },
    { beat: 22, note: 67, dur: 1, vel: 0.74 },
    // Phrase 4: "And auld lang syne!"
    { beat: 23, note: 69, dur: 0.5, vel: 0.8 },
    { beat: 23.5, note: 67, dur: 0.5, vel: 0.65 },
    { beat: 24, note: 65, dur: 1.5, vel: 0.86 }, // F4
    { beat: 25.5, note: 62, dur: 0.5, vel: 0.68 }, // D4
    { beat: 26, note: 62, dur: 1, vel: 0.74 },
    { beat: 27, note: 60, dur: 1, vel: 0.78 }, // C4
    { beat: 28, note: 65, dur: 3.5, vel: 0.95 }, // F4 resolution
  ],
  chords: [
    { beat: 0, notes: [53, 57, 60, 65], dur: 4 }, // F
    { beat: 4, notes: [48, 55, 60, 64], dur: 4 }, // C
    { beat: 8, notes: [53, 57, 60, 65], dur: 4 }, // F
    { beat: 12, notes: [58, 62, 65, 69], dur: 4 }, // Bbmaj7
    { beat: 16, notes: [53, 57, 60, 65], dur: 4 }, // F
    { beat: 20, notes: [48, 55, 60, 64], dur: 4 }, // C
    { beat: 24, notes: [50, 53, 57, 62], dur: 2 }, // Dm
    { beat: 26, notes: [58, 62, 65], dur: 2 }, // Bb
    { beat: 28, notes: [53, 57, 60, 65], dur: 4 }, // F
  ],
  bass: [
    { beat: 0, note: 41, dur: 3.8, vel: 0.55 },
    { beat: 4, note: 36, dur: 3.8, vel: 0.5 },
    { beat: 8, note: 41, dur: 3.8, vel: 0.55 },
    { beat: 12, note: 46, dur: 3.8, vel: 0.55 },
    { beat: 16, note: 41, dur: 3.8, vel: 0.55 },
    { beat: 20, note: 36, dur: 3.8, vel: 0.5 },
    { beat: 24, note: 38, dur: 1.9, vel: 0.5 },
    { beat: 26, note: 46, dur: 1.9, vel: 0.5 },
    { beat: 28, note: 41, dur: 3.8, vel: 0.58 },
  ],
  arpPattern: [0, 2, 3, 1],
};

// 2. Midnight Celebration (bright festive chimes & sparkling arpeggio progression in C major)
const MIDNIGHT_CELEBRATION: TrackScore = {
  bpm: 112,
  loopBeats: 32,
  leadWave: 'triangle',
  melody: [
    { beat: 0, note: 72, dur: 0.75, vel: 0.8 },
    { beat: 1, note: 76, dur: 0.75, vel: 0.82 },
    { beat: 2, note: 79, dur: 1.25, vel: 0.9 },
    { beat: 3.5, note: 76, dur: 0.5, vel: 0.68 },
    { beat: 4, note: 74, dur: 1.25, vel: 0.82 },
    { beat: 5.5, note: 71, dur: 0.5, vel: 0.7 },
    { beat: 6, note: 67, dur: 1.5, vel: 0.78 },

    { beat: 8, note: 76, dur: 0.75, vel: 0.84 },
    { beat: 9, note: 79, dur: 0.75, vel: 0.86 },
    { beat: 10, note: 81, dur: 1.25, vel: 0.92 },
    { beat: 11.5, note: 79, dur: 0.5, vel: 0.7 },
    { beat: 12, note: 77, dur: 1.5, vel: 0.84 },
    { beat: 14, note: 76, dur: 0.75, vel: 0.76 },
    { beat: 15, note: 74, dur: 0.75, vel: 0.74 },

    { beat: 16, note: 72, dur: 0.75, vel: 0.85 },
    { beat: 17, note: 79, dur: 0.75, vel: 0.88 },
    { beat: 18, note: 84, dur: 1.5, vel: 0.95 },
    { beat: 20, note: 83, dur: 1, vel: 0.86 },
    { beat: 21, note: 79, dur: 1, vel: 0.8 },
    { beat: 22, note: 76, dur: 1.5, vel: 0.82 },

    { beat: 24, note: 77, dur: 1, vel: 0.84 },
    { beat: 25, note: 79, dur: 1, vel: 0.86 },
    { beat: 26, note: 81, dur: 1.5, vel: 0.9 },
    { beat: 28, note: 79, dur: 1.5, vel: 0.88 },
    { beat: 30, note: 72, dur: 1.75, vel: 0.86 },
  ],
  chords: [
    { beat: 0, notes: [48, 55, 60, 64, 67], dur: 4 }, // C
    { beat: 4, notes: [55, 59, 62, 67], dur: 4 }, // G
    { beat: 8, notes: [57, 60, 64, 69], dur: 4 }, // Am
    { beat: 12, notes: [53, 57, 60, 65], dur: 4 }, // F
    { beat: 16, notes: [48, 55, 60, 64], dur: 4 }, // C
    { beat: 20, notes: [52, 55, 59, 64], dur: 4 }, // Em
    { beat: 24, notes: [53, 57, 60, 65], dur: 4 }, // F
    { beat: 28, notes: [55, 59, 62, 67], dur: 4 }, // G
  ],
  bass: [
    { beat: 0, note: 36, dur: 1.5, vel: 0.6 },
    { beat: 2, note: 36, dur: 1.5, vel: 0.5 },
    { beat: 4, note: 43, dur: 1.5, vel: 0.6 },
    { beat: 6, note: 43, dur: 1.5, vel: 0.5 },
    { beat: 8, note: 45, dur: 1.5, vel: 0.6 },
    { beat: 10, note: 45, dur: 1.5, vel: 0.5 },
    { beat: 12, note: 41, dur: 1.5, vel: 0.6 },
    { beat: 14, note: 41, dur: 1.5, vel: 0.5 },
    { beat: 16, note: 36, dur: 1.5, vel: 0.62 },
    { beat: 18, note: 36, dur: 1.5, vel: 0.52 },
    { beat: 20, note: 40, dur: 1.5, vel: 0.58 },
    { beat: 22, note: 40, dur: 1.5, vel: 0.48 },
    { beat: 24, note: 41, dur: 1.5, vel: 0.62 },
    { beat: 26, note: 41, dur: 1.5, vel: 0.54 },
    { beat: 28, note: 43, dur: 1.5, vel: 0.64 },
    { beat: 30, note: 43, dur: 1.5, vel: 0.56 },
  ],
  arpPattern: [0, 1, 2, 3, 2, 1],
};

// 3. Holographic Pulse (dreamy cosmic ambient chillwave in Am / F / C / G)
const HOLOGRAPHIC_PULSE: TrackScore = {
  bpm: 94,
  loopBeats: 16,
  leadWave: 'sine',
  melody: [
    { beat: 0, note: 76, dur: 1.5, vel: 0.68 },
    { beat: 2, note: 79, dur: 1, vel: 0.72 },
    { beat: 3, note: 76, dur: 1, vel: 0.6 },
    { beat: 4, note: 72, dur: 2, vel: 0.72 },
    { beat: 6.5, note: 74, dur: 1.25, vel: 0.64 },
    { beat: 8, note: 76, dur: 1.5, vel: 0.72 },
    { beat: 10, note: 81, dur: 1.25, vel: 0.78 },
    { beat: 11.5, note: 79, dur: 0.5, vel: 0.6 },
    { beat: 12, note: 74, dur: 2, vel: 0.72 },
    { beat: 14.5, note: 71, dur: 1.25, vel: 0.6 },
  ],
  chords: [
    { beat: 0, notes: [45, 52, 57, 60, 64], dur: 4 }, // Am7
    { beat: 4, notes: [41, 48, 53, 57, 60], dur: 4 }, // Fmaj7
    { beat: 8, notes: [48, 55, 60, 64, 67], dur: 4 }, // Cmaj7
    { beat: 12, notes: [43, 50, 55, 59, 62], dur: 4 }, // G6
  ],
  bass: [
    { beat: 0, note: 33, dur: 3.6, vel: 0.72 },
    { beat: 4, note: 29, dur: 3.6, vel: 0.72 },
    { beat: 8, note: 36, dur: 3.6, vel: 0.72 },
    { beat: 12, note: 31, dur: 3.6, vel: 0.72 },
  ],
  arpPattern: [1, 3, 2, 4, 3, 2, 1, 2],
};

const SCORES: Record<Exclude<TrackId, 'custom'>, TrackScore> = {
  auld: AULD_LANG_SYNE,
  midnight: MIDNIGHT_CELEBRATION,
  pulse: HOLOGRAPHIC_PULSE,
};

export class HolographicMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;

  private isPlaying = false;
  private trackId: TrackId = 'auld';
  private volume = 0.65;
  private sfxEnabled = true;

  private schedulerTimer: number | null = null;
  private currentStep = 0; // eighth notes
  private nextNoteTime = 0;

  private customAudioEl: HTMLAudioElement | null = null;
  private customSourceNode: MediaElementAudioSourceNode | null = null;
  private customObjectUrl: string | null = null;
  private customTrackName: string | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private lastBurstTime = 0;
  private lastLaunchTime = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      let ctx: AudioContext;
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.volume;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;
      this.analyser = analyser;
      this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

      // Gentle master limiter/compressor so chords + chimes never clip
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.008;
      comp.release.value = 0.18;

      const dry = ctx.createGain();
      dry.gain.value = 0.72;

      const reverb = ctx.createConvolver();
      reverb.buffer = this.createHallImpulse(ctx, 2.8, 2.4);

      const wet = ctx.createGain();
      wet.gain.value = 0.42;

      dry.connect(comp);
      reverb.connect(wet);
      wet.connect(comp);
      comp.connect(master);
      master.connect(analyser);
      analyser.connect(ctx.destination);

      this.masterGain = master;
      this.dryGain = dry;
      this.reverbNode = reverb;
      this.reverbGain = wet;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private createHallImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.5;
      }
    }
    return impulse;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
      const length = Math.floor(ctx.sampleRate * 2.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  private routeWithPan(
    ctx: AudioContext,
    node: AudioNode,
    pan: number,
    reverbAmount = 0.65
  ): void {
    const clampedPan = Math.max(-0.9, Math.min(0.9, pan));
    let output: AudioNode = node;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clampedPan;
      node.connect(panner);
      output = panner;
    }
    if (this.dryGain) output.connect(this.dryGain);
    if (this.reverbNode && reverbAmount > 0) {
      const wetSend = ctx.createGain();
      wetSend.gain.value = reverbAmount;
      output.connect(wetSend);
      wetSend.connect(this.reverbNode);
    }
  }

  public loadCustomAudio(file: File): string {
    const ctx = this.ensureContext();
    this.stop();

    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.src = '';
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
    }
    if (this.customSourceNode) {
      try {
        this.customSourceNode.disconnect();
      } catch {
        // Ignore if already disconnected
      }
      this.customSourceNode = null;
    }

    const url = URL.createObjectURL(file);
    this.customObjectUrl = url;
    this.customTrackName = file.name.replace(/\.[^.]+$/, '');

    const audio = new Audio(url);
    audio.loop = true;
    this.customAudioEl = audio;

    if (ctx && this.masterGain) {
      try {
        const src = ctx.createMediaElementSource(audio);
        src.connect(this.masterGain);
        this.customSourceNode = src;
      } catch {
        // Fallback if media element source cannot bind
      }
    }

    this.trackId = 'custom';
    return this.customTrackName;
  }

  public clearCustomAudio(): void {
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.src = '';
      this.customAudioEl = null;
    }
    if (this.customSourceNode) {
      try {
        this.customSourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.customSourceNode = null;
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    this.customTrackName = null;
    if (this.trackId === 'custom') {
      this.trackId = 'auld';
    }
  }

  public getCustomTrackName(): string | null {
    return this.customTrackName;
  }

  public start(trackId?: TrackId): void {
    if (trackId) this.trackId = trackId;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.stopSchedulerOnly();

    if (this.trackId === 'custom' && this.customAudioEl) {
      this.isPlaying = true;
      void this.customAudioEl.play().catch(() => {
        this.isPlaying = false;
      });
      return;
    }

    if (this.customAudioEl) {
      this.customAudioEl.pause();
    }

    this.isPlaying = true;
    this.currentStep = 0;
    this.nextNoteTime = ctx.currentTime + 0.06;
    this.schedulerTimer = window.setInterval(() => this.scheduler(), 35);
  }

  public stop(): void {
    this.isPlaying = false;
    this.stopSchedulerOnly();
    if (this.customAudioEl) {
      this.customAudioEl.pause();
    }
  }

  private stopSchedulerOnly(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  public setTrack(trackId: TrackId): void {
    this.trackId = trackId;
    if (this.isPlaying) {
      this.start(trackId);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  /** Returns normalized bass/overall audio energy (0..1) and spectrum snapshot for visualizer */
  public getVisualizerData(): { energy: number; bars: number[] } {
    if (!this.analyser || !this.freqData || !this.isPlaying) {
      return { energy: 0, bars: new Array(24).fill(0) };
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const len = this.freqData.length;
    let sum = 0;
    for (let i = 0; i < Math.min(12, len); i++) {
      sum += this.freqData[i];
    }
    const energy = sum / (Math.min(12, len) * 255);
    const bars: number[] = [];
    const barCount = 24;
    for (let i = 0; i < barCount; i++) {
      const idx = Math.min(len - 1, Math.floor((i / barCount) * (len * 0.65)));
      bars.push(this.freqData[idx] / 255);
    }
    return { energy, bars };
  }

  private scheduler(): void {
    const ctx = this.ctx;
    if (!ctx || !this.isPlaying || this.trackId === 'custom') return;
    const score = SCORES[this.trackId];
    const secondsPerBeat = 60 / score.bpm;
    const stepDuration = secondsPerBeat * 0.5; // eighth-note resolution
    const scheduleAheadTime = 0.16;

    // Prevent audio burst/freeze when returning to a backgrounded browser tab
    if (this.nextNoteTime < ctx.currentTime - 0.12) {
      this.nextNoteTime = ctx.currentTime + 0.05;
    }

    while (this.nextNoteTime < ctx.currentTime + scheduleAheadTime) {
      const beatInLoop = (this.currentStep * 0.5) % score.loopBeats;
      this.scheduleBeat(ctx, score, beatInLoop, this.nextNoteTime, secondsPerBeat);
      this.nextNoteTime += stepDuration;
      this.currentStep = (this.currentStep + 1) % (score.loopBeats * 2);
    }
  }

  private scheduleBeat(
    ctx: AudioContext,
    score: TrackScore,
    beat: number,
    time: number,
    secPerBeat: number
  ): void {
    // Melody notes
    for (const ev of score.melody) {
      if (Math.abs(ev.beat - beat) < 0.01) {
        this.playBellNote(ctx, mtof(ev.note), time, ev.dur * secPerBeat, ev.vel ?? 0.8, score.leadWave);
      }
    }

    // Lush warm pads
    for (const ch of score.chords) {
      if (Math.abs(ch.beat - beat) < 0.01) {
        this.playPadChord(ctx, ch.notes.map(mtof), time, ch.dur * secPerBeat);
      }
    }

    // Gentle bass
    for (const b of score.bass) {
      if (Math.abs(b.beat - beat) < 0.01) {
        this.playBassNote(ctx, mtof(b.note), time, b.dur * secPerBeat, b.vel ?? 0.55);
      }
    }

    // Sparkling music-box arpeggio on eighth notes inside active chord
    const activeChord = score.chords.find(
      (c) => beat >= c.beat && beat < c.beat + c.dur
    );
    if (activeChord && activeChord.notes.length > 0) {
      const arpIndex = Math.floor(beat * 2) % score.arpPattern.length;
      const chordIdx = score.arpPattern[arpIndex] % activeChord.notes.length;
      const arpNote = activeChord.notes[chordIdx] + 12; // octave higher sparkle
      const gainLevel = this.trackId === 'pulse' ? 0.052 : 0.042;
      this.playPluck(ctx, mtof(arpNote), time, secPerBeat * 0.55, gainLevel);
    }
  }

  private playBellNote(
    ctx: AudioContext,
    freq: number,
    time: number,
    dur: number,
    vel: number,
    wave: OscillatorType
  ): void {
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gain = ctx.createGain();
    const harmGain = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);

    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, time);

    const peak = 0.14 * vel;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + Math.max(0.35, dur * 1.15));

    harmGain.gain.setValueAtTime(0.0001, time);
    harmGain.gain.linearRampToValueAtTime(peak * 0.25, time + 0.008);
    harmGain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.65, dur * 0.6));

    osc.connect(gain);
    harmonic.connect(harmGain);
    harmGain.connect(gain);

    if (this.dryGain && this.reverbNode) {
      gain.connect(this.dryGain);
      gain.connect(this.reverbNode);
    }

    osc.start(time);
    harmonic.start(time);
    osc.stop(time + Math.max(0.4, dur * 1.25));
    harmonic.stop(time + Math.max(0.4, dur * 1.25));
  }

  private playPadChord(ctx: AudioContext, freqs: number[], time: number, dur: number): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.trackId === 'pulse' ? 920 : 1250, time);
    filter.Q.value = 0.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.055, time + Math.min(0.55, dur * 0.28));
    env.gain.setValueAtTime(0.05, time + Math.max(0.56, dur * 0.72));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.35);

    filter.connect(env);
    if (this.dryGain && this.reverbNode) {
      env.connect(this.dryGain);
      env.connect(this.reverbNode);
    }

    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, time);
      osc.detune.setValueAtTime((Math.random() - 0.5) * 6, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.4);
    }
  }

  private playBassNote(
    ctx: AudioContext,
    freq: number,
    time: number,
    dur: number,
    vel: number
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.value = 260;

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.14 * vel, time + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    if (this.dryGain) {
      gain.connect(this.dryGain);
    }

    osc.start(time);
    osc.stop(time + dur + 0.1);
  }

  private playPluck(
    ctx: AudioContext,
    freq: number,
    time: number,
    dur: number,
    level: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.22, dur));

    osc.connect(gain);
    if (this.reverbNode) {
      gain.connect(this.reverbNode);
    }
    osc.start(time);
    osc.stop(time + Math.max(0.26, dur + 0.05));
  }

  /** Realistic mortar thump & rising pressurized rocket whoosh */
  public playFireworkLaunch(pan = 0, flightSeconds = 0.85, userTriggered = false): void {
    if (!this.sfxEnabled) return;
    const ctx = userTriggered ? this.ensureContext() : this.ctx;
    if (!ctx || (!userTriggered && ctx.state !== 'running')) return;

    const now = ctx.currentTime;
    if (now - this.lastLaunchTime < 0.08) return;
    this.lastLaunchTime = now;

    const dur = Math.max(0.28, Math.min(1.6, flightSeconds));

    // 1. Subtle mortar launch tube thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(118 + Math.random() * 18, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.11, now + 0.01);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    thump.connect(thumpGain);
    this.routeWithPan(ctx, thumpGain, pan, 0.25);
    thump.start(now);
    thump.stop(now + 0.18);

    // 2. Pressurized ascending whistle / hiss tail
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.6;
    bp.frequency.setValueAtTime(520 + Math.random() * 180, now);
    bp.frequency.exponentialRampToValueAtTime(1850 + Math.random() * 480, now + dur * 0.65);
    bp.frequency.exponentialRampToValueAtTime(760, now + dur);

    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(0.0001, now);
    hissGain.gain.linearRampToValueAtTime(0.055, now + 0.06);
    hissGain.gain.exponentialRampToValueAtTime(0.018, now + dur * 0.85);
    hissGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(bp);
    bp.connect(hissGain);
    this.routeWithPan(ctx, hissGain, pan, 0.35);
    noise.start(now, Math.random() * 0.8, dur + 0.05);
  }

  /**
   * Realistic multi-layer firework explosion SFX:
   * pyro crack + deep sub-bass boom + echoing airburst roar + stereo crackling glitter pops.
   * When userTriggered is true (canvas click / button press), unlocks Web Audio immediately.
   */
  public playFireworkBurst(
    intensity = 0.8,
    pan = 0,
    kind: 'burst' | 'grand' = 'burst',
    userTriggered = false
  ): void {
    if (!this.sfxEnabled) return;
    const ctx = userTriggered ? this.ensureContext() : this.ctx;
    if (!ctx || (!userTriggered && ctx.state !== 'running')) return;

    const now = ctx.currentTime;
    if (!userTriggered && now - this.lastBurstTime < 0.065) return;
    this.lastBurstTime = now;

    const isGrand = kind === 'grand';
    const power = Math.max(0.35, Math.min(1.2, intensity)) * (isGrand ? 1.18 : 1);
    const noiseBuf = this.getNoiseBuffer(ctx);
    const pitchJitter = 0.86 + Math.random() * 0.3;

    // Layer 1: Sharp black-powder break crack (initial crisp transient)
    const crack = ctx.createBufferSource();
    crack.buffer = noiseBuf;
    const crackHp = ctx.createBiquadFilter();
    crackHp.type = 'highpass';
    crackHp.frequency.setValueAtTime(1450 * pitchJitter, now);
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.0001, now);
    crackGain.gain.linearRampToValueAtTime(0.24 * power, now + 0.004);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    crack.connect(crackHp);
    crackHp.connect(crackGain);
    this.routeWithPan(ctx, crackGain, pan, 0.5);
    crack.start(now, Math.random() * 1.2, 0.12);

    // Layer 2: Deep chest-thumping sub-bass boom
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime((isGrand ? 118 : 134) * pitchJitter, now);
    sub.frequency.exponentialRampToValueAtTime(isGrand ? 28 : 34, now + (isGrand ? 0.65 : 0.42));
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.34 * power, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + (isGrand ? 0.88 : 0.58));
    sub.connect(subGain);
    this.routeWithPan(ctx, subGain, pan * 0.5, 0.42);
    sub.start(now);
    sub.stop(now + (isGrand ? 0.94 : 0.64));

    // Layer 3: Low-end echoing rumble body + night-sky tail
    const boom = ctx.createBufferSource();
    boom.buffer = noiseBuf;
    const boomLp = ctx.createBiquadFilter();
    boomLp.type = 'lowpass';
    boomLp.Q.value = 0.8;
    boomLp.frequency.setValueAtTime((isGrand ? 960 : 780) * pitchJitter, now);
    boomLp.frequency.exponentialRampToValueAtTime(120, now + (isGrand ? 1.45 : 0.95));
    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.linearRampToValueAtTime(0.28 * power, now + 0.018);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + (isGrand ? 1.65 : 1.08));
    boom.connect(boomLp);
    boomLp.connect(boomGain);
    this.routeWithPan(ctx, boomGain, pan, 0.88);
    boom.start(now, Math.random() * 0.7, isGrand ? 1.7 : 1.15);

    // Layer 4: Sparkling stereo crackle / glitter star pops following the burst
    const crackleCount = isGrand ? 16 : 8 + Math.floor(Math.random() * 5);
    const tailSpan = isGrand ? 1.25 : 0.82;
    for (let i = 0; i < crackleCount; i++) {
      const delay = 0.11 + Math.pow(Math.random(), 0.78) * tailSpan;
      const t = now + delay;
      const pop = ctx.createBufferSource();
      pop.buffer = noiseBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.2 + Math.random() * 2.5;
      bp.frequency.setValueAtTime(1900 + Math.random() * 3400, t);

      const popGain = ctx.createGain();
      const popLevel = (0.045 + Math.random() * 0.085) * power * (1 - delay / (tailSpan + 0.45));
      popGain.gain.setValueAtTime(0.0001, t);
      popGain.gain.linearRampToValueAtTime(Math.max(0.004, popLevel), t + 0.0025);
      popGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032 + Math.random() * 0.035);

      const popPan = Math.max(-0.9, Math.min(0.9, pan + (Math.random() - 0.5) * 0.65));
      pop.connect(bp);
      bp.connect(popGain);
      this.routeWithPan(ctx, popGain, popPan, 0.55);
      pop.start(t, Math.random() * 1.8, 0.08);
    }
  }

  /** Dramatic celebratory midnight chime chord */
  public playMidnightChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [60, 64, 67, 72, 76, 79, 84];
    chord.forEach((n, idx) => {
      this.playBellNote(ctx, mtof(n), now + idx * 0.085, 2.8, 0.9, 'sine');
    });
  }

  /** Sci-fi holographic projector boot-up sweep + crystalline shimmer chord */
  public playPowerOnSweep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm rising sine hum
    const hum = ctx.createOscillator();
    const humGain = ctx.createGain();
    hum.type = 'triangle';
    hum.frequency.setValueAtTime(110, now);
    hum.frequency.exponentialRampToValueAtTime(520, now + 0.95);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.95);

    humGain.gain.setValueAtTime(0.0001, now);
    humGain.gain.linearRampToValueAtTime(0.16, now + 0.12);
    humGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    hum.connect(filter);
    filter.connect(humGain);
    if (this.reverbNode) humGain.connect(this.reverbNode);
    if (this.dryGain) humGain.connect(this.dryGain);
    hum.start(now);
    hum.stop(now + 1.2);

    // Sparkling bloom chord right as the hologram locks into view
    const bloom = [64, 71, 76, 79, 83, 88];
    bloom.forEach((n, i) => {
      this.playBellNote(ctx, mtof(n), now + 0.65 + i * 0.055, 2.1, 0.72, 'sine');
    });
  }

  /** Soft low-end shockwave thump on gift unlock or stage burst */
  public playShockwavePop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.42);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    osc.connect(gain);
    if (this.dryGain) gain.connect(this.dryGain);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  /** Crystalline rising shimmer chime played when switching holographic outfits */
  public playDressChangeShimmer(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const start = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.03, start + 0.24);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.085, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);

      osc.connect(gain);
      if (this.dryGain) gain.connect(this.dryGain);
      if (this.reverbNode) gain.connect(this.reverbNode);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  public dispose(): void {
    this.stop();
    this.clearCustomAudio();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.dryGain = null;
    this.reverbNode = null;
    this.reverbGain = null;
    this.analyser = null;
    this.freqData = null;
    this.noiseBuffer = null;
  }
}

export const musicEngine = new HolographicMusicEngine();
