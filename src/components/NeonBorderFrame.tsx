import type { CSSProperties } from 'react';
import {
  NEON_BORDER_COLORS,
  type HoloTheme,
  type NeonBorderConfig,
  type NeonBorderIntensity,
} from '../types';

interface NeonBorderFrameProps {
  config: NeonBorderConfig;
  theme: HoloTheme;
  energy: number;
}

const INTENSITY_METRICS: Record<
  NeonBorderIntensity,
  { opacity: number; outerBlur: number; innerBlur: number; thickness: number }
> = {
  soft: { opacity: 0.42, outerBlur: 20, innerBlur: 12, thickness: 1 },
  bright: { opacity: 0.68, outerBlur: 32, innerBlur: 18, thickness: 1.25 },
  ultra: { opacity: 0.9, outerBlur: 44, innerBlur: 26, thickness: 1.5 },
};

/**
 * Architectural crystal-glass perimeter lighting for the holographic vitrine.
 * Uses hairline metallic bevels, feathered outer illumination, and audio/voice
 * beat reactivity rather than heavy flat neon strokes.
 */
export function NeonBorderFrame({ config, theme, energy }: NeonBorderFrameProps) {
  if (config.style === 'off') return null;

  const preset = NEON_BORDER_COLORS.find((c) => c.id === config.color);
  const primaryRgb = preset?.primaryRgb ?? theme.glowRgb;
  const secondaryRgb = preset?.secondaryRgb ?? theme.secondaryRgb;
  const primaryHex = preset?.primaryHex ?? theme.accent;
  const secondaryHex = preset?.secondaryHex ?? theme.secondary;

  const metrics = INTENSITY_METRICS[config.intensity];
  const pulse = Math.min(1, Math.max(0, energy));
  const outerBlur = Math.round(metrics.outerBlur + pulse * 22);
  const innerBlur = Math.round(metrics.innerBlur + pulse * 12);
  const baseAlpha = Math.min(0.88, metrics.opacity * (0.65 + pulse * 0.35));
  const glowAlpha = Math.min(0.58, metrics.opacity * (0.34 + pulse * 0.32));

  if (config.style === 'pulse') {
    const rimVars = {
      '--neon-c1': `rgba(${primaryRgb}, ${baseAlpha.toFixed(3)})`,
      '--neon-c2': `rgba(${secondaryRgb}, ${(baseAlpha * 0.72).toFixed(3)})`,
      '--neon-thickness': `${metrics.thickness}px`,
    } as CSSProperties;

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 rounded-[28px]"
      >
        {/* Soft feathered ambient light halo */}
        <div
          className="animate-neon-breathe absolute inset-0 rounded-[28px] transition-shadow duration-150"
          style={{
            boxShadow: [
              `0 0 ${outerBlur}px -4px rgba(${primaryRgb}, ${glowAlpha.toFixed(3)})`,
              `0 0 ${Math.round(outerBlur * 0.55)}px -2px rgba(${secondaryRgb}, ${(glowAlpha * 0.6).toFixed(3)})`,
              `inset 0 0 ${innerBlur}px rgba(${primaryRgb}, ${(glowAlpha * 0.38).toFixed(3)})`,
              `inset 0 1px 0 rgba(255, 255, 255, ${(0.18 + pulse * 0.16).toFixed(3)})`,
            ].join(', '),
          }}
        />
        {/* Razor-thin metallic specular rim */}
        <div
          className="absolute inset-0 rounded-[28px]"
          style={{
            padding: `${metrics.thickness}px`,
            background: `linear-gradient(145deg, rgba(255,255,255,0.34) 0%, var(--neon-c1) 28%, rgba(255,255,255,0.08) 52%, var(--neon-c2) 78%, rgba(255,255,255,0.28) 100%)`,
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            maskComposite: 'exclude',
            ...rimVars,
          }}
        />
      </div>
    );
  }

  if (config.style === 'prism') {
    const vars = {
      '--neon-c1': primaryHex,
      '--neon-c2': secondaryHex,
      '--neon-thickness': `${metrics.thickness}px`,
    } as CSSProperties;

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 rounded-[28px]"
      >
        {/* Diffused prism aura halo */}
        <div
          className="neon-prism-ring absolute inset-0 rounded-[28px]"
          style={{
            ...vars,
            filter: `blur(${Math.round(metrics.outerBlur * 0.36 + pulse * 8)}px)`,
            opacity: Math.min(0.8, metrics.opacity * (0.5 + pulse * 0.3)),
          }}
        />
        {/* Razor-sharp rotating champagne & prism hairline */}
        <div
          className="neon-prism-ring absolute inset-0 rounded-[28px]"
          style={{
            ...vars,
            opacity: Math.min(0.95, metrics.opacity * (0.78 + pulse * 0.22)),
          }}
        />
        {/* Inner optical glass sheen */}
        <div
          className="absolute inset-0 rounded-[28px]"
          style={{
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.22), inset 0 0 ${innerBlur}px rgba(${primaryRgb}, ${(glowAlpha * 0.28).toFixed(3)})`,
          }}
        />
      </div>
    );
  }

  // 'corners' — architectural gallery L-brackets with subtle hairline frame
  const armSize = 'clamp(28px, 8%, 46px)';
  const strokeWidth = Math.max(1.25, metrics.thickness);
  const bracketGlow = `0 0 ${Math.round(outerBlur * 0.45)}px rgba(${primaryRgb}, ${(glowAlpha * 0.85).toFixed(3)})`;
  const cornerColor = `rgba(${primaryRgb}, ${baseAlpha.toFixed(3)})`;
  const cornerSecondary = `rgba(${secondaryRgb}, ${baseAlpha.toFixed(3)})`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 rounded-[28px]"
    >
      {/* Whisper-thin architectural perimeter tying the 4 brackets together */}
      <div
        className="absolute inset-0 rounded-[28px] transition-opacity duration-200"
        style={{
          border: `1px solid rgba(255,255,255, ${(0.08 + pulse * 0.08).toFixed(3)})`,
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.14), inset 0 0 ${innerBlur}px rgba(${primaryRgb}, ${(glowAlpha * 0.24).toFixed(3)})`,
        }}
      />

      <div
        className="animate-neon-breathe absolute left-0 top-0 rounded-tl-[28px]"
        style={{
          width: armSize,
          height: armSize,
          borderTop: `${strokeWidth}px solid ${cornerColor}`,
          borderLeft: `${strokeWidth}px solid ${cornerColor}`,
          boxShadow: bracketGlow,
        }}
      />
      <div
        className="animate-neon-breathe absolute right-0 top-0 rounded-tr-[28px]"
        style={{
          width: armSize,
          height: armSize,
          borderTop: `${strokeWidth}px solid ${cornerSecondary}`,
          borderRight: `${strokeWidth}px solid ${cornerSecondary}`,
          boxShadow: bracketGlow,
        }}
      />
      <div
        className="animate-neon-breathe absolute bottom-0 left-0 rounded-bl-[28px]"
        style={{
          width: armSize,
          height: armSize,
          borderBottom: `${strokeWidth}px solid ${cornerSecondary}`,
          borderLeft: `${strokeWidth}px solid ${cornerSecondary}`,
          boxShadow: bracketGlow,
        }}
      />
      <div
        className="animate-neon-breathe absolute bottom-0 right-0 rounded-br-[28px]"
        style={{
          width: armSize,
          height: armSize,
          borderBottom: `${strokeWidth}px solid ${cornerColor}`,
          borderRight: `${strokeWidth}px solid ${cornerColor}`,
          boxShadow: bracketGlow,
        }}
      />

      {[
        'left-3 top-3',
        'right-3 top-3',
        'bottom-3 left-3',
        'bottom-3 right-3',
      ].map((pos, idx) => (
        <span
          key={pos}
          className={`absolute ${pos} h-1 w-1 rotate-45`}
          style={{
            backgroundColor: idx === 0 || idx === 3 ? '#f7ecd5' : secondaryHex,
            boxShadow: `0 0 ${Math.round(8 + pulse * 8)}px rgba(${idx === 0 || idx === 3 ? primaryRgb : secondaryRgb}, ${baseAlpha.toFixed(3)})`,
            opacity: Math.min(0.95, 0.55 + pulse * 0.4),
          }}
        />
      ))}
    </div>
  );
}
