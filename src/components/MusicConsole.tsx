import { useEffect, useRef } from 'react';
import { Lock, Music2, Pause, Play, Upload, Volume2, VolumeX, Wand2, X } from 'lucide-react';
import { musicEngine } from '../audio/musicEngine';
import { TRACKS, type HoloTheme, type Language, type TrackId } from '../types';

interface MusicConsoleProps {
  lang: Language;
  theme: HoloTheme;
  isPlaying: boolean;
  trackId: TrackId;
  volume: number;
  sfxEnabled: boolean;
  customTrackName: string | null;
  musicLocked?: boolean;
  onTogglePlay: () => void;
  onSelectTrack: (id: TrackId) => void;
  onVolumeChange: (val: number) => void;
  onToggleSfx: () => void;
  onUploadAudio: (file: File) => void;
  onRemoveCustomAudio: () => void;
}

export function MusicConsole({
  lang,
  theme,
  isPlaying,
  trackId,
  volume,
  sfxEnabled,
  customTrackName,
  musicLocked = false,
  onTogglePlay,
  onSelectTrack,
  onVolumeChange,
  onToggleSfx,
  onUploadAudio,
  onRemoveCustomAudio,
}: MusicConsoleProps) {
  const vizCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const playingRef = useRef(isPlaying);
  const themeRef = useRef(theme);
  playingRef.current = isPlaying;
  themeRef.current = theme;

  useEffect(() => {
    const canvas = vizCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;

    const draw = () => {
      t += 0.04;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.max(1, Math.floor(w * dpr));
        canvas.height = Math.max(1, Math.floor(h * dpr));
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const { bars } = musicEngine.getVisualizerData();
      const count = 24;
      const gap = 6;
      const barW = Math.max(3, (w - gap * (count - 1)) / count);
      const midY = h / 2;
      const currentTheme = themeRef.current;

      for (let i = 0; i < count; i++) {
        const liveVal = playingRef.current ? bars[i] ?? 0 : 0;
        const idleWave = 0.1 + 0.06 * Math.sin(t + i * 0.45);
        const amp = playingRef.current ? Math.max(0.12, liveVal) : idleWave;
        const bh = amp * (h * 0.86);
        const x = i * (barW + gap);

        const grad = ctx.createLinearGradient(0, midY - bh / 2, 0, midY + bh / 2);
        grad.addColorStop(0, `rgba(${currentTheme.secondaryRgb}, 0.88)`);
        grad.addColorStop(0.5, `rgba(${currentTheme.glowRgb}, 0.95)`);
        grad.addColorStop(1, `rgba(${currentTheme.glowRgb}, 0.55)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, midY - bh / 2, barW, bh, 3);
        ctx.fill();
      }

      raf = window.requestAnimationFrame(draw);
    };

    raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const currentTrack = TRACKS.find((tr) => tr.id === trackId) ?? TRACKS[0];

  return (
    <section
      id="music"
      className="relative mx-auto w-full max-w-[1160px] px-6 py-20 lg:px-10"
    >
      <div className="mb-10 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-slate-400">
            {lang === 'hi' ? '01. लाइव सिंथेसाइज़र साउंडट्रैक' : '01. Live Synthesized Soundtrack'}
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {lang === 'hi' ? 'उत्सव का होलोग्राफिक संगीत' : 'Holographic Celebration Music'}
          </h2>
        </div>
        <p className="max-w-md text-sm leading-relaxed text-slate-300/85">
          {lang === 'hi'
            ? 'तीनों मधुर धुनें सीधे आपके ब्राउज़र में वेब ऑडियो से बजती हैं — बिना किसी बफरिंग या बाहरी लिंक के।'
            : 'Three rich polyphonic arrangements synthesized live in your browser with stereo hall reverb and audio-reactive light.'}
        </p>
      </div>

      {/* Main single-elevation music deck */}
      <div
        className="grid gap-8 rounded-2xl border border-white/10 bg-[#070e1d]/80 p-6 backdrop-blur-sm md:p-8 lg:grid-cols-12 lg:items-center"
        style={{
          boxShadow: `0 0 60px -24px rgba(${theme.glowRgb}, 0.25)`,
        }}
      >
        {/* Left: Playback controls + live waveform */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onTogglePlay}
              className="flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#02050c] transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 active:scale-95"
              style={{
                backgroundColor: theme.accent,
                boxShadow: `0 0 28px rgba(${theme.glowRgb}, 0.45)`,
              }}
              aria-label={isPlaying ? 'Pause music' : 'Play music'}
            >
              {isPlaying ? <Pause className="h-6 w-6 fill-current" /> : <Play className="ml-0.5 h-6 w-6 fill-current" />}
            </button>

            <div className="min-w-0">
              <p className="truncate font-display text-2xl font-semibold text-white">
                {trackId === 'custom' && customTrackName
                  ? customTrackName
                  : lang === 'hi'
                    ? currentTrack.titleHi
                    : currentTrack.titleEn}
              </p>
              <p className="truncate text-xs text-slate-400">
                {trackId === 'custom' ? (
                  <span>
                    {lang === 'hi'
                      ? 'आपका अपलोड किया गया गाना · लाइव बीट सिंक'
                      : 'Your uploaded song · Live beat sync'}
                  </span>
                ) : (
                  <>
                    {lang === 'hi' ? currentTrack.subtitleHi : currentTrack.subtitleEn}
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">{currentTrack.bpm} BPM</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="h-16 w-full">
            <canvas ref={vizCanvasRef} className="h-full w-full" aria-hidden="true" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
            <div className="flex min-w-[160px] flex-1 items-center gap-3">
              <button
                type="button"
                disabled={musicLocked}
                onClick={() => !musicLocked && onVolumeChange(volume > 0 ? 0 : 0.65)}
                className="cursor-pointer text-slate-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
                aria-label={volume === 0 ? 'Unmute' : 'Mute'}
              >
                {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                disabled={musicLocked}
                onChange={(e) => !musicLocked && onVolumeChange(parseFloat(e.target.value))}
                className="holo-range w-full disabled:cursor-not-allowed disabled:opacity-50"
                aria-label={lang === 'hi' ? 'आवाज़ नियंत्रक' : 'Music volume'}
              />
              <span className="w-9 text-right font-mono text-xs tabular-nums text-slate-400">
                {Math.round(volume * 100)}%
              </span>
            </div>

            <button
              type="button"
              disabled={musicLocked}
              onClick={() => !musicLocked && onToggleSfx()}
              className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50 ${
                sfxEnabled
                  ? 'border-white/25 bg-white/10 text-white'
                  : 'border-white/10 bg-transparent text-slate-400 hover:text-white'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" style={sfxEnabled ? { color: theme.accent } : undefined} />
              <span>
                {lang === 'hi'
                  ? sfxEnabled
                    ? 'आतिशबाज़ी साउंड चालू'
                    : 'आतिशबाज़ी साउंड बंद'
                  : sfxEnabled
                    ? 'Firework SFX On'
                    : 'Firework SFX Off'}
              </span>
            </button>
          </div>
          {musicLocked && (
            <p className="flex items-center gap-1.5 text-xs text-amber-200/90">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>
                {lang === 'hi'
                  ? 'संगीत सेटिंग्स Admin द्वारा फिक्स हैं — आप Play/Pause कर सकते हैं।'
                  : 'Track & volume are fixed by Admin — Play/Pause anytime.'}
              </span>
            </p>
          )}
        </div>

        {/* Right: Clean track selector rows (no nested bordered boxes) */}
        <div className="flex flex-col divide-y divide-white/10 lg:col-span-7 lg:pl-6">
          {TRACKS.map((track, idx) => {
            const active = track.id === trackId;
            return (
              <button
                key={track.id}
                type="button"
                disabled={musicLocked && !active}
                onClick={() => !musicLocked && onSelectTrack(track.id)}
                className={`group flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-45 ${
                  active ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <div className="flex min-w-0 items-baseline gap-4">
                  <span
                    className="font-mono text-xs tabular-nums"
                    style={{ color: active ? theme.accent : '#64748b' }}
                  >
                    0{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-base font-medium">
                      {lang === 'hi' ? track.titleHi : track.titleEn}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      {lang === 'hi' ? track.subtitleHi : track.subtitleEn}
                      <span aria-hidden="true"> · </span>
                      <span>{lang === 'hi' ? track.moodHi : track.moodEn}</span>
                    </p>
                  </div>
                </div>

                <span
                  className="shrink-0 whitespace-nowrap text-xs font-medium transition-opacity"
                  style={{ color: active ? theme.accentSoft : '#94a3b8' }}
                >
                  {active && isPlaying
                    ? lang === 'hi'
                      ? 'बज रहा है'
                      : 'Playing'
                    : active
                      ? lang === 'hi'
                        ? 'चयनित'
                        : 'Selected'
                      : lang === 'hi'
                        ? 'चुनें'
                        : 'Play'}
                </span>
              </button>
            );
          })}
          {/* Custom uploaded song row */}
          {customTrackName && (
            <div className="flex w-full items-center justify-between gap-4 py-4">
              <button
                type="button"
                onClick={() => onSelectTrack('custom')}
                className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-4 text-left"
              >
                <Music2 className="h-3.5 w-3.5 shrink-0" style={{ color: trackId === 'custom' ? theme.accent : '#64748b' }} />
                <div className="min-w-0">
                  <p className={`truncate text-base font-medium ${trackId === 'custom' ? 'text-white' : 'text-slate-300'}`}>
                    {customTrackName}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    {lang === 'hi' ? 'अपलोड किया गया गाना · लाइव बीट सिंक' : 'Uploaded MP3 · Live beat sync'}
                  </p>
                </div>
              </button>
              <div className="flex shrink-0 items-center gap-3">
                <span
                  className="whitespace-nowrap text-xs font-medium"
                  style={{ color: trackId === 'custom' ? theme.accentSoft : '#94a3b8' }}
                >
                  {trackId === 'custom' && isPlaying
                    ? lang === 'hi'
                      ? 'बज रहा है'
                      : 'Playing'
                    : lang === 'hi'
                      ? 'चुनें'
                      : 'Play'}
                </span>
                <button
                  type="button"
                  onClick={onRemoveCustomAudio}
                  className="cursor-pointer rounded p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                  aria-label={lang === 'hi' ? 'अपलोड गाना हटाएँ' : 'Remove uploaded song'}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Upload own MP3 / audio file (hidden when Admin locks music) */}
          {!musicLocked && (
            <div className="pt-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onUploadAudio(file);
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/25 bg-white/[0.03] px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-white/45 hover:bg-white/[0.07] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                <Upload className="h-4 w-4" style={{ color: theme.accent }} />
                <span>
                  {customTrackName
                    ? lang === 'hi'
                      ? 'दूसरा गाना / MP3 बदलें'
                      : 'Replace Song / MP3'
                    : lang === 'hi'
                      ? 'अपना गाना / MP3 अपलोड करें (लाइव बीट सिंक)'
                      : 'Upload Your Own Song / MP3 (Live Beat Sync)'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
