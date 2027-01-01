import { useState } from 'react';
import { Zap, Sliders, Activity, Sparkles, Palette, Gauge, X } from 'lucide-react';
import type { Language, HoloTheme } from '../types';

export interface LaserChoreographyConfig {
  speed: number; // 0.5x to 3.0x
  mode: 'solid' | 'spectrum' | 'audio-reactive';
  color: string;
  strobeFreq: number; // 0, 1, 2, 4, 8
}

interface LaserChoreographyPanelProps {
  lang: Language;
  theme: HoloTheme;
  config: LaserChoreographyConfig;
  onChange: (next: LaserChoreographyConfig) => void;
  onClose?: () => void;
}

const LASER_PRESET_COLORS = [
  { id: 'cyan', hex: '#22d3ee', labelEn: 'Cyan Beam', labelHi: 'सियान' },
  { id: 'magenta', hex: '#f472b6', labelEn: 'Magenta', labelHi: 'मैजेंटा' },
  { id: 'gold', hex: '#fbbf24', labelEn: 'Gold Laser', labelHi: 'गोल्ड' },
  { id: 'emerald', hex: '#34d399', labelEn: 'Emerald', labelHi: 'एमरल्ड' },
  { id: 'violet', hex: '#c084fc', labelEn: 'Violet', labelHi: 'वायलेट' },
  { id: 'theme', hex: '', labelEn: 'Theme Glow', labelHi: 'थीम ग्लो' },
];

export function LaserChoreographyPanel({
  lang,
  theme,
  config,
  onChange,
  onClose,
}: LaserChoreographyPanelProps) {
  const isHi = lang === 'hi';

  return (
    <div
      className="relative w-full max-w-[580px] rounded-2xl border border-white/[0.14] bg-[#060c1a]/95 p-4 text-xs text-slate-200 backdrop-blur-xl shadow-2xl"
      style={{
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.12), 0 24px 64px -20px rgba(0,0,0,0.92), 0 0 30px -8px ${theme.accent}40`,
      }}
    >
      <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/20 bg-white/10"
            style={{ color: theme.accent }}
          >
            <Zap className="h-4 w-4" />
          </div>
          <div>
            <h4 className="font-semibold text-white">
              {isHi ? 'लेज़र कोरियोग्राफी स्टूडियो' : 'Laser Choreography Studio'}
            </h4>
            <p className="text-[10px] text-slate-400">
              {isHi
                ? 'लेज़र बीम गति, मल्टी-कलर स्पेक्ट्रम और ऑडियो बीट सिंक कस्टमाइज़ करें'
                : 'Customize beam oscillation speed, multi-color spectrums & beat reactivity'}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label={isHi ? 'बंद करें' : 'Close panel'}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid gap-3.5">
        {/* Mode Selector */}
        <div className="flex flex-col gap-1.5">
          <span className="font-medium text-slate-300">
            {isHi ? 'कोरियोग्राफी मोड:' : 'Choreography Mode:'}
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'solid', en: 'Solid Laser', hi: 'सॉलिड लेज़र' },
                { id: 'spectrum', en: 'Rainbow Spectrum', hi: 'स्पेक्ट्रम रेनबो' },
                { id: 'audio-reactive', en: 'Audio Reactive', hi: 'ऑडियो रिएक्टिव' },
              ] as const
            ).map((m) => {
              const active = config.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ ...config, mode: m.id })}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-center font-medium transition-all ${
                    active
                      ? 'border-sky-400/50 bg-sky-500/20 text-white shadow-[0_0_15px_-4px_rgba(56,189,248,0.5)]'
                      : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200'
                  }`}
                >
                  {isHi ? m.hi : m.en}
                </button>
              );
            })}
          </div>
        </div>

        {/* Color Swatches (if mode is solid) */}
        {config.mode === 'solid' && (
          <div className="flex flex-col gap-1.5">
            <span className="font-medium text-slate-300">
              {isHi ? 'लेज़र रंग पैलेट:' : 'Laser Color Palette:'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {LASER_PRESET_COLORS.map((swatch) => {
                const effectiveHex = swatch.hex || theme.accent;
                const active = config.color.toLowerCase() === effectiveHex.toLowerCase();
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    onClick={() => onChange({ ...config, color: effectiveHex })}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-all cursor-pointer ${
                      active
                        ? 'border-white bg-white/15 text-white shadow-md'
                        : 'border-white/10 bg-black/40 text-slate-300 hover:border-white/30'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/40 shadow-sm"
                      style={{ backgroundColor: effectiveHex }}
                    />
                    <span>{isHi ? swatch.labelHi : swatch.labelEn}</span>
                  </button>
                );
              })}
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-slate-200 hover:border-white/30">
                <input
                  type="color"
                  value={/^#[0-9a-f]{6}$/i.test(config.color) ? config.color : theme.accent}
                  onChange={(e) => onChange({ ...config, color: e.target.value })}
                  className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span>{isHi ? 'कस्टम' : 'Custom'}</span>
              </label>
            </div>
          </div>
        )}

        {/* Oscillation Speed Slider */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-300">
              {isHi ? 'दोलन गति (Oscillation Speed):' : 'Beam Oscillation Speed:'}
            </span>
            <span className="font-mono text-sky-300">{config.speed.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={3.0}
            step={0.1}
            value={config.speed}
            onChange={(e) => onChange({ ...config, speed: Number(e.target.value) })}
            className="holo-range w-full cursor-pointer"
          />
        </div>

        {/* Strobe Frequency */}
        <div className="flex flex-col gap-1.5">
          <span className="font-medium text-slate-300">
            {isHi ? 'स्ट्रोब फ़्रीक्वेंसी (Strobe Frequency):' : 'Strobe Pulse Frequency:'}
          </span>
          <div className="flex items-center gap-1.5">
            {[0, 1, 2, 4, 8].map((freq) => {
              const active = config.strobeFreq === freq;
              return (
                <button
                  key={freq}
                  type="button"
                  onClick={() => onChange({ ...config, strobeFreq: freq })}
                  className={`flex-1 cursor-pointer rounded-lg border py-1 font-medium transition-colors ${
                    active
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {freq === 0 ? (isHi ? 'बंद' : 'Off') : `${freq}×`}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
