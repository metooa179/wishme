import dressBlushCoquette from './assets/cutouts/dress_blush_coquette_1798558439160.webp';
import dressCrimsonFantasy from './assets/cutouts/dress_crimson_fantasy_1798558421385.webp';
import dressCrimsonVelvet from './assets/cutouts/dress_crimson_velvet_1798478549287.webp';
import dressDiamondSilver from './assets/cutouts/dress_diamond_silver_1798478553488.webp';
import dressEmeraldGown from './assets/cutouts/dress_emerald_gown_1798478551152.webp';
import dressGoldenSaree from './assets/cutouts/dress_golden_saree_1798478553864.webp';
import dressMaroonRoyal from './assets/cutouts/dress_maroon_royal_1798558421317.webp';
import dressObsidianMaxi from './assets/cutouts/dress_obsidian_maxi_1798558437236.webp';
import dressPastelChic from './assets/cutouts/dress_pastel_chic_1798558436184.webp';
import dressRoseGoldLehenga from './assets/cutouts/dress_rosegold_lehenga_1798478552668.webp';
import dressRubyOffshoulder from './assets/cutouts/dress_ruby_offshoulder_1798558437676.webp';
import dressSequinAffair from './assets/cutouts/dress_sequin_affair_1798558422120.webp';
import dressSilverJumpsuit from './assets/cutouts/dress_silver_jumpsuit_1798558436734.webp';
import dressVelvetHoliday from './assets/cutouts/dress_velvet_holiday_1798558423189.webp';
import dressVioletCorset from './assets/cutouts/dress_violet_corset_1798558423520.webp';
import heroHologramCutout from './assets/cutouts/hero_hologram_cutout.webp';

export type Language = 'en' | 'hi';

export type HoloThemeId = 'sapphire' | 'aurora' | 'champagne' | 'emerald' | 'crimson' | 'sunset';

export type StageBackgroundId =
  | 'midnight'
  | 'nebula'
  | 'royal-gold'
  | 'emerald-forest'
  | 'rose-velvet'
  | 'aurora-sky'
  | 'starfield'
  | 'cyber-grid'
  | 'aurora-wave'
  | 'prism-drift'
  | 'golden-shimmer'
  | 'starlight-pulse';

export interface StageBackgroundPreset {
  id: StageBackgroundId;
  labelEn: string;
  labelHi: string;
  baseHex: string;
  cssBackground: string;
  swatch: string;
  animated?: boolean;
  animatedClass?: string;
}

export const STAGE_BACKGROUNDS: StageBackgroundPreset[] = [
  {
    id: 'midnight',
    labelEn: 'Midnight Obsidian',
    labelHi: 'मिडनाइट डार्क',
    baseHex: '#02050c',
    cssBackground:
      'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(56,189,248,0.12), transparent 65%), #02050c',
    swatch: 'linear-gradient(135deg, #02050c, #0f1f3d)',
  },
  {
    id: 'nebula',
    labelEn: 'Violet Nebula',
    labelHi: 'वायलेट नेबुला',
    baseHex: '#090314',
    cssBackground:
      'radial-gradient(ellipse 75% 55% at 20% 10%, rgba(192,132,252,0.28), transparent 60%), radial-gradient(ellipse 65% 50% at 85% 25%, rgba(34,211,238,0.18), transparent 58%), radial-gradient(ellipse 90% 60% at 50% 100%, rgba(232,121,249,0.16), transparent 65%), #090314',
    swatch: 'linear-gradient(135deg, #1e0a3c, #4c1d95, #0e7490)',
  },
  {
    id: 'royal-gold',
    labelEn: 'Royal Champagne',
    labelHi: 'रॉयल गोल्ड',
    baseHex: '#0d0904',
    cssBackground:
      'radial-gradient(ellipse 80% 50% at 50% 0%, rgba(251,191,36,0.26), transparent 62%), radial-gradient(ellipse 60% 45% at 80% 40%, rgba(245,158,11,0.14), transparent 60%), linear-gradient(180deg, #160f05 0%, #090603 100%)',
    swatch: 'linear-gradient(135deg, #291804, #92400e, #fbbf24)',
  },
  {
    id: 'emerald-forest',
    labelEn: 'Emerald Palace',
    labelHi: 'एमरल्ड पैलेस',
    baseHex: '#020e0b',
    cssBackground:
      'radial-gradient(ellipse 75% 55% at 25% 15%, rgba(52,211,153,0.25), transparent 62%), radial-gradient(ellipse 65% 45% at 80% 35%, rgba(56,189,248,0.14), transparent 60%), linear-gradient(180deg, #041d17 0%, #020907 100%)',
    swatch: 'linear-gradient(135deg, #022c22, #047857, #34d399)',
  },
  {
    id: 'rose-velvet',
    labelEn: 'Crimson Velvet',
    labelHi: 'रूबी वेलवेट',
    baseHex: '#12040a',
    cssBackground:
      'radial-gradient(ellipse 75% 55% at 30% 10%, rgba(244,63,94,0.26), transparent 62%), radial-gradient(ellipse 65% 50% at 78% 35%, rgba(251,191,36,0.14), transparent 60%), linear-gradient(180deg, #1f0611 0%, #0c0307 100%)',
    swatch: 'linear-gradient(135deg, #4c0519, #9f1239, #fb7185)',
  },
  {
    id: 'aurora-sky',
    labelEn: 'Arctic Aurora',
    labelHi: 'आर्कटिक ऑरोरा',
    baseHex: '#030b14',
    cssBackground:
      'radial-gradient(ellipse 85% 42% at 25% 5%, rgba(34,211,238,0.28), transparent 58%), radial-gradient(ellipse 75% 45% at 75% 15%, rgba(52,211,153,0.22), transparent 60%), radial-gradient(ellipse 70% 50% at 50% 80%, rgba(129,140,248,0.18), transparent 65%), #030b14',
    swatch: 'linear-gradient(135deg, #082f49, #0d9488, #818cf8)',
  },
  {
    id: 'starfield',
    labelEn: 'Deep Starfield',
    labelHi: 'स्टारफील्ड आकाश',
    baseHex: '#030511',
    cssBackground:
      'radial-gradient(1.5px 1.5px at 14% 22%, rgba(255,255,255,0.65), transparent), radial-gradient(1.5px 1.5px at 38% 12%, rgba(125,211,252,0.75), transparent), radial-gradient(2px 2px at 66% 18%, rgba(253,230,138,0.7), transparent), radial-gradient(1.5px 1.5px at 84% 34%, rgba(255,255,255,0.6), transparent), radial-gradient(1.5px 1.5px at 26% 62%, rgba(232,121,249,0.55), transparent), radial-gradient(2px 2px at 74% 72%, rgba(255,255,255,0.55), transparent), radial-gradient(ellipse 80% 60% at 50% 0%, rgba(99,102,241,0.2), transparent 65%), #030511',
    swatch: 'linear-gradient(135deg, #020617, #1e1b4b, #312e81)',
  },
  {
    id: 'cyber-grid',
    labelEn: 'Neon Cyber Grid',
    labelHi: 'नियॉन साइबर ग्रिड',
    baseHex: '#04040f',
    cssBackground:
      'linear-gradient(rgba(56,189,248,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(232,121,249,0.07) 1px, transparent 1px), radial-gradient(ellipse 70% 50% at 50% 0%, rgba(232,121,249,0.2), transparent 62%), #04040f',
    swatch: 'linear-gradient(135deg, #0f172a, #1d4ed8, #a21caf)',
  },
  {
    id: 'aurora-wave',
    labelEn: 'Aurora Wave',
    labelHi: 'ऑरोरा वेव (लाइव)',
    baseHex: '#030816',
    cssBackground:
      'linear-gradient(125deg, #020617 0%, #083344 26%, #1e1b4b 54%, #064e3b 78%, #020617 100%)',
    swatch: 'linear-gradient(135deg, #083344, #38bdf8, #34d399)',
    animated: true,
    animatedClass: 'bg-anim-aurora',
  },
  {
    id: 'prism-drift',
    labelEn: 'Prism Drift',
    labelHi: 'प्रिज़्म ड्रिफ्ट (लाइव)',
    baseHex: '#090314',
    cssBackground:
      'linear-gradient(130deg, #090314 0%, #3b0764 25%, #0c4a6e 52%, #701a75 76%, #090314 100%)',
    swatch: 'linear-gradient(135deg, #581c87, #0ea5e9, #f472b6)',
    animated: true,
    animatedClass: 'bg-anim-prism',
  },
  {
    id: 'golden-shimmer',
    labelEn: 'Golden Shimmer',
    labelHi: 'गोल्डन शिमर (लाइव)',
    baseHex: '#0f0802',
    cssBackground:
      'linear-gradient(120deg, #090502 0%, #451a03 28%, #78350f 52%, #4c0519 78%, #090502 100%)',
    swatch: 'linear-gradient(135deg, #451a03, #f59e0b, #fde68a)',
    animated: true,
    animatedClass: 'bg-anim-gold',
  },
  {
    id: 'starlight-pulse',
    labelEn: 'Starlight Pulse',
    labelHi: 'स्टारलाइट पल्स (लाइव)',
    baseHex: '#030512',
    cssBackground:
      'radial-gradient(1.5px 1.5px at 18% 24%, rgba(255,255,255,0.75), transparent), radial-gradient(2px 2px at 46% 16%, rgba(125,211,252,0.8), transparent), radial-gradient(1.5px 1.5px at 78% 28%, rgba(253,230,138,0.8), transparent), radial-gradient(2px 2px at 32% 68%, rgba(232,121,249,0.7), transparent), radial-gradient(1.5px 1.5px at 72% 76%, rgba(255,255,255,0.65), transparent), radial-gradient(ellipse 85% 60% at 50% 10%, rgba(99,102,241,0.32), transparent 65%), #030512',
    swatch: 'linear-gradient(135deg, #020617, #312e81, #7dd3fc)',
    animated: true,
    animatedClass: 'bg-anim-starlight',
  },
];

export function getStageBackgroundById(id?: string | null): StageBackgroundPreset {
  return STAGE_BACKGROUNDS.find((b) => b.id === id) ?? STAGE_BACKGROUNDS[0];
}

export type DressId =
  | 'sapphire'
  | 'crimson'
  | 'golden-saree'
  | 'emerald'
  | 'rosegold-lehenga'
  | 'diamond'
  | 'maroon-royal'
  | 'crimson-fantasy'
  | 'sequin-affair'
  | 'velvet-holiday'
  | 'violet-corset'
  | 'silver-jumpsuit'
  | 'ruby-offshoulder'
  | 'pastel-chic'
  | 'obsidian-maxi'
  | 'blush-coquette';

export type DressCategory = 'all' | 'western' | 'traditional';

export type TrackId = 'auld' | 'midnight' | 'pulse' | 'custom';

export type AuraIntensity = 'subtle' | 'balanced' | 'radiant';

export type FestiveSymbolMode = 'all' | 'stars' | 'hearts' | 'music' | 'none';

export type TrailShape = 'stars' | 'hearts' | 'sparks';

export type NeonBorderStyle = 'off' | 'pulse' | 'prism' | 'corners';

export type NeonBorderColor = 'theme' | 'cyan' | 'magenta' | 'gold' | 'emerald';

export type NeonBorderIntensity = 'soft' | 'bright' | 'ultra';

export interface NeonBorderConfig {
  style: NeonBorderStyle;
  color: NeonBorderColor;
  intensity: NeonBorderIntensity;
}

export interface NeonBorderColorPreset {
  id: NeonBorderColor;
  labelEn: string;
  labelHi: string;
  swatchHex: string;
  primaryRgb?: string;
  secondaryRgb?: string;
  primaryHex?: string;
  secondaryHex?: string;
}

export const NEON_BORDER_COLORS: NeonBorderColorPreset[] = [
  {
    id: 'theme',
    labelEn: 'Theme',
    labelHi: 'थीम',
    swatchHex: 'linear-gradient(135deg, var(--holo-accent), var(--holo-secondary))',
  },
  {
    id: 'cyan',
    labelEn: 'Cyan',
    labelHi: 'सियान',
    swatchHex: '#22d3ee',
    primaryRgb: '34, 211, 238',
    secondaryRgb: '56, 189, 248',
    primaryHex: '#22d3ee',
    secondaryHex: '#38bdf8',
  },
  {
    id: 'magenta',
    labelEn: 'Magenta',
    labelHi: 'मैजेंटा',
    swatchHex: '#f472b6',
    primaryRgb: '244, 114, 182',
    secondaryRgb: '192, 132, 252',
    primaryHex: '#f472b6',
    secondaryHex: '#c084fc',
  },
  {
    id: 'gold',
    labelEn: 'Gold',
    labelHi: 'सुनहरा',
    swatchHex: '#fbbf24',
    primaryRgb: '251, 191, 36',
    secondaryRgb: '251, 146, 60',
    primaryHex: '#fbbf24',
    secondaryHex: '#fb923c',
  },
  {
    id: 'emerald',
    labelEn: 'Emerald',
    labelHi: 'हरा नियॉन',
    swatchHex: '#34d399',
    primaryRgb: '52, 211, 153',
    secondaryRgb: '34, 211, 238',
    primaryHex: '#34d399',
    secondaryHex: '#22d3ee',
  },
];

export const HOLOGRAM_IMAGE_PATH = heroHologramCutout;

export interface DressPreset {
  id: DressId;
  imagePath: string;
  labelEn: string;
  labelHi: string;
  styleEn: string;
  styleHi: string;
  category: Exclude<DressCategory, 'all'>;
  accentHex: string;
  swatch: string;
  recommendedTheme: HoloThemeId;
}

export const DRESS_PRESETS: DressPreset[] = [
  {
    id: 'sapphire',
    imagePath: HOLOGRAM_IMAGE_PATH,
    labelEn: 'Electric Blue',
    labelHi: 'इलेक्ट्रिक ब्लू',
    styleEn: 'Sequins Dress',
    styleHi: 'सीक्विन ड्रेस',
    category: 'western',
    accentHex: '#38bdf8',
    swatch: 'linear-gradient(135deg, #0284c7, #38bdf8)',
    recommendedTheme: 'sapphire',
  },
  {
    id: 'crimson',
    imagePath: dressCrimsonVelvet,
    labelEn: 'Crimson Velvet',
    labelHi: 'रूबी वेलवेट',
    styleEn: 'Gala Dress',
    styleHi: 'गाला ड्रेस',
    category: 'western',
    accentHex: '#f43f5e',
    swatch: 'linear-gradient(135deg, #881337, #e11d48)',
    recommendedTheme: 'aurora',
  },
  {
    id: 'golden-saree',
    imagePath: dressGoldenSaree,
    labelEn: 'Golden Saree',
    labelHi: 'गोल्डन साड़ी',
    styleEn: 'Festive Saree',
    styleHi: 'रॉयल साड़ी',
    category: 'traditional',
    accentHex: '#fbbf24',
    swatch: 'linear-gradient(135deg, #b45309, #fde68a)',
    recommendedTheme: 'champagne',
  },
  {
    id: 'emerald',
    imagePath: dressEmeraldGown,
    labelEn: 'Emerald Gala',
    labelHi: 'एमरल्ड गाउन',
    styleEn: 'Starlight Gown',
    styleHi: 'स्टारलाइट गाउन',
    category: 'western',
    accentHex: '#10b981',
    swatch: 'linear-gradient(135deg, #065f46, #34d399)',
    recommendedTheme: 'sapphire',
  },
  {
    id: 'rosegold-lehenga',
    imagePath: dressRoseGoldLehenga,
    labelEn: 'Rose Gold',
    labelHi: 'रोज़ गोल्ड लहंगा',
    styleEn: 'Festive Lehenga',
    styleHi: 'फेस्टिव लहंगा',
    category: 'traditional',
    accentHex: '#f4a29e',
    swatch: 'linear-gradient(135deg, #be185d, #fbcfe8)',
    recommendedTheme: 'aurora',
  },
  {
    id: 'diamond',
    imagePath: dressDiamondSilver,
    labelEn: 'Diamond Pearl',
    labelHi: 'डायमंड पर्ल',
    styleEn: 'Platinum Dress',
    styleHi: 'प्लैटिनम ड्रेस',
    category: 'western',
    accentHex: '#e2e8f0',
    swatch: 'linear-gradient(135deg, #64748b, #f8fafc)',
    recommendedTheme: 'sapphire',
  },
  {
    id: 'maroon-royal',
    imagePath: dressMaroonRoyal,
    labelEn: 'Maroon Royal',
    labelHi: 'मैरून रॉयल गाउन',
    styleEn: 'Zari Anarkali',
    styleHi: 'ज़री अनारकली',
    category: 'traditional',
    accentHex: '#fb7185',
    swatch: 'linear-gradient(135deg, #7f1d1d, #fbbf24)',
    recommendedTheme: 'champagne',
  },
  {
    id: 'crimson-fantasy',
    imagePath: dressCrimsonFantasy,
    labelEn: 'Crimson Fantasy',
    labelHi: 'क्रिमसन फैंटेसी',
    styleEn: 'Corset Ruffle',
    styleHi: 'कोर्सेट रफ़ल गाउन',
    category: 'western',
    accentHex: '#f43f5e',
    swatch: 'linear-gradient(135deg, #9f1239, #fda4af)',
    recommendedTheme: 'aurora',
  },
  {
    id: 'sequin-affair',
    imagePath: dressSequinAffair,
    labelEn: 'Sequin Affair',
    labelHi: 'सीक्विन अफेयर',
    styleEn: 'Fringe Gala Gown',
    styleHi: 'गोल्डन फ्रिंज गाउन',
    category: 'western',
    accentHex: '#fcd34d',
    swatch: 'linear-gradient(135deg, #92400e, #fef08a)',
    recommendedTheme: 'champagne',
  },
  {
    id: 'velvet-holiday',
    imagePath: dressVelvetHoliday,
    labelEn: 'Velvet Holiday',
    labelHi: 'वेलवेट हॉलिडे',
    styleEn: 'Festive Velvet',
    styleHi: 'विंटर वेलवेट ड्रेस',
    category: 'western',
    accentHex: '#ef4444',
    swatch: 'linear-gradient(135deg, #991b1b, #f8fafc)',
    recommendedTheme: 'champagne',
  },
  {
    id: 'violet-corset',
    imagePath: dressVioletCorset,
    labelEn: 'Violet Corset',
    labelHi: 'वायलेट कोर्सेट',
    styleEn: 'Tulle Ballgown',
    styleHi: 'टूल बॉलगाउन',
    category: 'western',
    accentHex: '#c084fc',
    swatch: 'linear-gradient(135deg, #581c87, #c084fc)',
    recommendedTheme: 'aurora',
  },
  {
    id: 'silver-jumpsuit',
    imagePath: dressSilverJumpsuit,
    labelEn: 'Silver Jumpsuit',
    labelHi: 'सिल्वर जम्पसूट',
    styleEn: 'Sequin Jumpsuit',
    styleHi: 'सीक्विन जम्पसूट',
    category: 'western',
    accentHex: '#cbd5e1',
    swatch: 'linear-gradient(135deg, #475569, #e2e8f0)',
    recommendedTheme: 'sapphire',
  },
  {
    id: 'ruby-offshoulder',
    imagePath: dressRubyOffshoulder,
    labelEn: 'Ruby Glam Set',
    labelHi: 'रूबी ग्लैम सेट',
    styleEn: 'Off-Shoulder Glam',
    styleHi: 'ऑफ-शोल्डर सेट',
    category: 'western',
    accentHex: '#fb7185',
    swatch: 'linear-gradient(135deg, #881337, #1e293b)',
    recommendedTheme: 'aurora',
  },
  {
    id: 'pastel-chic',
    imagePath: dressPastelChic,
    labelEn: 'Pastel Satin',
    labelHi: 'पेस्टल सैटिन',
    styleEn: 'Cocktail Midi',
    styleHi: 'कॉकटेल मिडी ड्रेस',
    category: 'western',
    accentHex: '#7dd3fc',
    swatch: 'linear-gradient(135deg, #0284c7, #bae6fd)',
    recommendedTheme: 'sapphire',
  },
  {
    id: 'obsidian-maxi',
    imagePath: dressObsidianMaxi,
    labelEn: 'Starlight Maxi',
    labelHi: 'स्टारलाइट मैक्सी',
    styleEn: 'Cape Velvet Gown',
    styleHi: 'केप वेलवेट गाउन',
    category: 'western',
    accentHex: '#38bdf8',
    swatch: 'linear-gradient(135deg, #0f172a, #7dd3fc)',
    recommendedTheme: 'sapphire',
  },
  {
    id: 'blush-coquette',
    imagePath: dressBlushCoquette,
    labelEn: 'Blush Coquette',
    labelHi: 'ब्लश कोक्वेट',
    styleEn: 'Ribbon Tulle Gown',
    styleHi: 'रिबन टूल गाउन',
    category: 'western',
    accentHex: '#f9a8d4',
    swatch: 'linear-gradient(135deg, #be185d, #fbcfe8)',
    recommendedTheme: 'aurora',
  },
];

export function getDressById(id?: string | null): DressPreset {
  return DRESS_PRESETS.find((d) => d.id === id) ?? DRESS_PRESETS[0];
}

export interface DressShadeConfig {
  /** Hue rotation in degrees (-180 to 180) */
  hue: number;
  /** Saturation multiplier percentage (0 to 200) */
  saturation: number;
}

export const DEFAULT_DRESS_SHADE: DressShadeConfig = {
  hue: 0,
  saturation: 100,
};

export function clampDressShade(shade?: Partial<DressShadeConfig> | null): DressShadeConfig {
  const hueRaw = Number(shade?.hue);
  const satRaw = Number(shade?.saturation);
  return {
    hue: Number.isFinite(hueRaw) ? Math.max(-180, Math.min(180, Math.round(hueRaw))) : 0,
    saturation: Number.isFinite(satRaw) ? Math.max(0, Math.min(200, Math.round(satRaw))) : 100,
  };
}

export function buildDressImageFilter(baseFilter: string, shade?: DressShadeConfig | null): string {
  const parts: string[] = [];
  if (baseFilter && baseFilter !== 'none') {
    parts.push(baseFilter);
  }
  const s = clampDressShade(shade);
  if (s.hue !== 0) {
    parts.push(`hue-rotate(${s.hue}deg)`);
  }
  if (s.saturation !== 100) {
    parts.push(`saturate(${(s.saturation / 100).toFixed(2)})`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export type FabricFinishId = 'sequin' | 'satin' | 'velvet' | 'prism';

export interface FabricFinishPreset {
  id: FabricFinishId;
  labelEn: string;
  labelHi: string;
  cssFilter: string;
  overlayStyle: string;
}

export const FABRIC_FINISHES: FabricFinishPreset[] = [
  {
    id: 'sequin',
    labelEn: 'Sequin Glow',
    labelHi: 'सीक्विन शाइन',
    cssFilter: 'contrast(1.06) brightness(1.06)',
    overlayStyle: 'radial-gradient(circle at 28% 24%, rgba(255,255,255,0.22), transparent 45%)',
  },
  {
    id: 'satin',
    labelEn: 'Silk Satin',
    labelHi: 'सिल्क सैटिन',
    cssFilter: 'contrast(0.98) brightness(1.09) saturate(1.08)',
    overlayStyle: 'linear-gradient(125deg, transparent 22%, rgba(255,255,255,0.16) 46%, transparent 64%)',
  },
  {
    id: 'velvet',
    labelEn: 'Velvet Deep',
    labelHi: 'वेलवेट रॉयल',
    cssFilter: 'contrast(1.14) brightness(0.94) saturate(1.14)',
    overlayStyle: 'linear-gradient(180deg, rgba(2,6,20,0.08), rgba(2,6,20,0.28))',
  },
  {
    id: 'prism',
    labelEn: 'Holo Prism',
    labelHi: 'होलो प्रिज़्म',
    cssFilter: 'contrast(1.08) brightness(1.08) saturate(1.25)',
    overlayStyle: 'linear-gradient(135deg, rgba(56,189,248,0.18), rgba(232,121,249,0.14) 50%, rgba(251,191,36,0.16))',
  },
];

export function getFabricFinishById(id?: FabricFinishId | null): FabricFinishPreset {
  return FABRIC_FINISHES.find((f) => f.id === id) ?? FABRIC_FINISHES[0];
}

export interface StudioLightConfig {
  azimuth: number; // -180..180 deg
  elevation: number; // 10..85 deg
  intensity: number; // 0..150 %
  keyHex: string;
  rimHex: string;
  autoSweep: boolean;
}

export const DEFAULT_STUDIO_LIGHT: StudioLightConfig = {
  azimuth: -42,
  elevation: 46,
  intensity: 95,
  keyHex: '#38bdf8',
  rimHex: '#e879f9',
  autoSweep: false,
};

export interface SavedLookPreset {
  id: string;
  name: string;
  dressId: DressId;
  dressShade: DressShadeConfig;
  fabricFinish: FabricFinishId;
  themeId: HoloThemeId;
  light: StudioLightConfig;
  createdAt: number;
  builtin?: boolean;
}

export const BUILTIN_LOOK_PRESETS: SavedLookPreset[] = [
  {
    id: 'builtin-midnight-gold',
    name: 'Royal Midnight Gold',
    dressId: 'golden-saree',
    dressShade: { hue: 0, saturation: 112 },
    fabricFinish: 'sequin',
    themeId: 'champagne',
    light: { azimuth: -38, elevation: 52, intensity: 112, keyHex: '#fbbf24', rimHex: '#fb7185', autoSweep: false },
    createdAt: 0,
    builtin: true,
  },
  {
    id: 'builtin-cyber-prism',
    name: 'Cyber Prism Glow',
    dressId: 'silver-jumpsuit',
    dressShade: { hue: 14, saturation: 122 },
    fabricFinish: 'prism',
    themeId: 'sapphire',
    light: { azimuth: 46, elevation: 44, intensity: 118, keyHex: '#22d3ee', rimHex: '#e879f9', autoSweep: false },
    createdAt: 0,
    builtin: true,
  },
  {
    id: 'builtin-emerald-gala',
    name: 'Emerald Palace Gala',
    dressId: 'emerald',
    dressShade: { hue: -6, saturation: 118 },
    fabricFinish: 'satin',
    themeId: 'aurora',
    light: { azimuth: -52, elevation: 48, intensity: 105, keyHex: '#34d399', rimHex: '#38bdf8', autoSweep: false },
    createdAt: 0,
    builtin: true,
  },
  {
    id: 'builtin-velvet-romance',
    name: 'Rose Velvet Romance',
    dressId: 'crimson',
    dressShade: { hue: -12, saturation: 114 },
    fabricFinish: 'velvet',
    themeId: 'aurora',
    light: { azimuth: 32, elevation: 38, intensity: 108, keyHex: '#f472b6', rimHex: '#fbbf24', autoSweep: false },
    createdAt: 0,
    builtin: true,
  },
];

export interface HoloTheme {
  id: HoloThemeId;
  labelEn: string;
  labelHi: string;
  accent: string;
  accentSoft: string;
  secondary: string;
  glowRgb: string;
  secondaryRgb: string;
  /** CSS filter applied subtly to harmonize the holographic image with the chosen theme */
  imageFilter: string;
  fireworkColors: string[];
  swatchClass: string;
}

export const HOLO_THEMES: Record<HoloThemeId, HoloTheme> = {
  sapphire: {
    id: 'sapphire',
    labelEn: 'Electric Blue',
    labelHi: 'इलेक्ट्रिक ब्लू',
    accent: '#38bdf8',
    accentSoft: '#7dd3fc',
    secondary: '#e879f9',
    glowRgb: '56, 189, 248',
    secondaryRgb: '232, 121, 249',
    imageFilter: 'none',
    fireworkColors: ['#38bdf8', '#7dd3fc', '#60a5fa', '#e879f9', '#f0abfc', '#ffffff'],
    swatchClass: 'bg-sky-400',
  },
  aurora: {
    id: 'aurora',
    labelEn: 'Violet Aurora',
    labelHi: 'वायलेट ऑरोरा',
    accent: '#c084fc',
    accentSoft: '#e9d5ff',
    secondary: '#22d3ee',
    glowRgb: '192, 132, 252',
    secondaryRgb: '34, 211, 238',
    imageFilter: 'hue-rotate(38deg) saturate(1.12)',
    fireworkColors: ['#c084fc', '#e879f9', '#818cf8', '#22d3ee', '#f5d0fe', '#ffffff'],
    swatchClass: 'bg-purple-400',
  },
  champagne: {
    id: 'champagne',
    labelEn: 'Golden Gala',
    labelHi: 'गोल्डन गाला',
    accent: '#fbbf24',
    accentSoft: '#fde68a',
    secondary: '#38bdf8',
    glowRgb: '251, 191, 36',
    secondaryRgb: '56, 189, 248',
    imageFilter: 'hue-rotate(155deg) saturate(0.92) brightness(1.06)',
    fireworkColors: ['#fbbf24', '#fde68a', '#f59e0b', '#fb7185', '#fef3c7', '#ffffff'],
    swatchClass: 'bg-amber-400',
  },
  emerald: {
    id: 'emerald',
    labelEn: 'Royal Emerald',
    labelHi: 'रॉयल एमरल्ड',
    accent: '#34d399',
    accentSoft: '#a7f3d0',
    secondary: '#38bdf8',
    glowRgb: '52, 211, 153',
    secondaryRgb: '56, 189, 248',
    imageFilter: 'hue-rotate(-45deg) saturate(1.12)',
    fireworkColors: ['#34d399', '#6ee7b7', '#10b981', '#38bdf8', '#fde68a', '#ffffff'],
    swatchClass: 'bg-emerald-400',
  },
  crimson: {
    id: 'crimson',
    labelEn: 'Crimson Rose',
    labelHi: 'क्रिमसन रोज़',
    accent: '#fb7185',
    accentSoft: '#fecdd3',
    secondary: '#fbbf24',
    glowRgb: '251, 113, 133',
    secondaryRgb: '251, 191, 36',
    imageFilter: 'hue-rotate(120deg) saturate(1.15)',
    fireworkColors: ['#fb7185', '#f43f5e', '#fbcfe8', '#fbbf24', '#fda4af', '#ffffff'],
    swatchClass: 'bg-rose-400',
  },
  sunset: {
    id: 'sunset',
    labelEn: 'Cosmic Sunset',
    labelHi: 'कॉस्मिक सनसेट',
    accent: '#fb923c',
    accentSoft: '#fed7aa',
    secondary: '#e879f9',
    glowRgb: '251, 146, 60',
    secondaryRgb: '232, 121, 249',
    imageFilter: 'hue-rotate(142deg) saturate(1.1)',
    fireworkColors: ['#fb923c', '#fdba74', '#e879f9', '#fbbf24', '#fb7185', '#ffffff'],
    swatchClass: 'bg-orange-400',
  },
};

export interface TrackMeta {
  id: TrackId;
  titleEn: string;
  titleHi: string;
  subtitleEn: string;
  subtitleHi: string;
  bpm: number;
  moodEn: string;
  moodHi: string;
}

export const TRACKS: TrackMeta[] = [
  {
    id: 'auld',
    titleEn: 'Auld Lang Syne',
    titleHi: 'ऑल्ड लैंग साइन',
    subtitleEn: 'Music Box & Shimmer Strings',
    subtitleHi: 'म्यूज़िक बॉक्स और शिमर स्ट्रिंग्स',
    bpm: 84,
    moodEn: 'Nostalgic',
    moodHi: 'मधुर यादें',
  },
  {
    id: 'midnight',
    titleEn: 'Midnight Celebration',
    titleHi: 'मिडनाइट सेलिब्रेशन',
    subtitleEn: 'Festive Chimes & Arpeggios',
    subtitleHi: 'उत्सव की धुन और चाइम्स',
    bpm: 112,
    moodEn: 'Uplifting',
    moodHi: 'उत्साहपूर्ण',
  },
  {
    id: 'pulse',
    titleEn: 'Holographic Pulse',
    titleHi: 'होलोग्राफिक पल्स',
    subtitleEn: 'Ambient Glow & Synth Plucks',
    subtitleHi: 'एम्बिएंट ग्लो और सिंथ बीट्स',
    bpm: 94,
    moodEn: 'Dreamy',
    moodHi: 'स्वप्निल',
  },
];

export type WishCategory = 'all' | 'love' | 'prosperity' | 'wisdom';

export interface WishPreset {
  id: string;
  category: Exclude<WishCategory, 'all'>;
  titleEn: string;
  titleHi: string;
  bodyEn: string;
  bodyHi: string;
}

export const WISH_PRESETS: WishPreset[] = [
  {
    id: 'radiant',
    category: 'love',
    titleEn: 'Happiness, Success & Love',
    titleHi: 'खुशियाँ, सफलता और प्रेम',
    bodyEn:
      'May this New Year bring boundless happiness, bright success, and heartfelt love into every moment of your life.',
    bodyHi:
      'यह नया साल आपके जीवन के हर पल में अपार खुशियाँ, उज्ज्वल सफलता और सच्चा प्रेम लेकर आए।',
  },
  {
    id: 'dreams',
    category: 'prosperity',
    titleEn: 'New Dreams & Horizons',
    titleHi: 'नए सपने और ऊँचाइयाँ',
    bodyEn:
      'Step into the new year with courage in your heart, clarity in your vision, and a sky full of stars lighting every path you choose.',
    bodyHi:
      'नए साल में दिल में हौसला, स्पष्ट लक्ष्य और चमकते सितारों की तरह रोशन भविष्य के साथ कदम रखें।',
  },
  {
    id: 'peace',
    category: 'wisdom',
    titleEn: 'Warmth & Peace',
    titleHi: 'शांति और सद्भाव',
    bodyEn:
      'Wishing you calm mornings, joyful evenings, good health, and cherished moments surrounded by the people who mean the most.',
    bodyHi:
      'आपको सुकून भरी सुबह, खुशनुमा शाम, उत्तम स्वास्थ्य और अपनों के साथ बिताए अनमोल पलों की शुभकामनाएँ।',
  },
  {
    id: 'bond',
    category: 'love',
    titleEn: 'Cherished Bonds',
    titleHi: 'अपनों का साथ',
    bodyEn:
      'May every gathering glow with laughter, deep affection, and memories that stay warm in your heart all year long.',
    bodyHi:
      'हर मुलाकात हँसी, अपनापन और ऐसी खूबसूरत यादों से भर जाए जो पूरे साल आपके दिल को रोशन रखे।',
  },
  {
    id: 'grace',
    category: 'love',
    titleEn: 'Kindness & Joy',
    titleHi: 'स्नेह और मुस्कान',
    bodyEn:
      'Here is to gentle days filled with gratitude, unexpected kindness, and the quiet magic of being deeply loved.',
    bodyHi:
      'आपका आने वाला हर दिन आभार, सच्ची मुस्कान और अपनों के निश्छल प्रेम की गर्माहट से सजा रहे।',
  },
  {
    id: 'abundance',
    category: 'prosperity',
    titleEn: 'Golden Abundance',
    titleHi: 'समृद्धि और वैभव',
    bodyEn:
      'May fresh opportunities unfold at every turn, rewarding your dedication with lasting growth, good fortune, and flourishing joy.',
    bodyHi:
      'आपकी मेहनत रंग लाए और नया साल आपके जीवन में नए अवसर, निरंतर प्रगति और अपार समृद्धि लेकर आए।',
  },
  {
    id: 'breakthrough',
    category: 'prosperity',
    titleEn: 'Bold Milestones',
    titleHi: 'नई उपलब्धियाँ',
    bodyEn:
      'May this year spark bold ambitions, effortless breakthroughs, and proud celebrations of everything you build.',
    bodyHi:
      'यह वर्ष आपके हर प्रयास को सफलता के शिखर तक पहुँचाए और हर दिन नई उपलब्धियों का उत्सव मनाएँ।',
  },
  {
    id: 'clarity',
    category: 'wisdom',
    titleEn: 'Clarity & Insight',
    titleHi: 'स्पष्टता और ज्ञान',
    bodyEn:
      'May quiet reflection guide every decision, bringing steady perspective, creative spark, and renewed purpose to each chapter.',
    bodyHi:
      'हर निर्णय में सही दृष्टि, आत्मिक शांति और जीवन के हर नए अध्याय में सकारात्मक ऊर्जा आपका मार्गदर्शन करे।',
  },
  {
    id: 'courage',
    category: 'wisdom',
    titleEn: 'Strength & Grace',
    titleHi: 'विवेक और साहस',
    bodyEn:
      'May you meet every turning point with grounded wisdom, patient grace, and the quiet confidence to grow beyond old limits.',
    bodyHi:
      'जीवन के हर मोड़ पर विवेक, धैर्य और आत्मविश्वास आपका साथ दे ताकि आप हर चुनौती को अवसर बना सकें।',
  },
];

export interface GreetingCardData {
  recipient: string;
  sender: string;
  message: string;
  theme: HoloThemeId;
  lang: Language;
  dress?: DressId;
  dressShade?: DressShadeConfig;
  fabricFinish?: FabricFinishId;
}

export interface SavedGreetingCard {
  id: string;
  card: GreetingCardData;
  createdAt: number;
}

export interface WishPage {
  id: string;
  slug: string;
  /** Optional person/family name for whom this wish page is created */
  recipientName?: string;
  themeId?: HoloThemeId;
  backgroundId?: StageBackgroundId;
  titleEn: string;
  titleHi: string;
  subtitleEn?: string;
  subtitleHi?: string;
  heroMessageEn?: string;
  heroMessageHi?: string;
  wishes: WishPreset[];
}

export const DEFAULT_WISH_PAGES: WishPage[] = [
  {
    id: 'main-2027',
    slug: 'main',
    recipientName: '',
    themeId: 'sapphire',
    backgroundId: 'midnight',
    titleEn: 'Wishes for the Year Ahead',
    titleHi: 'दिल से चुनी हुई शुभकामनाएँ',
    subtitleEn: 'Select any blessing below to project it onto the holographic stage and greeting card.',
    subtitleHi: 'किसी भी संदेश पर क्लिक करें ताकि वह सीधे आपके होलोग्राफिक मंच और कार्ड में जुड़ जाए।',
    wishes: WISH_PRESETS,
  },
];

export type GreetingAudience = 'love' | 'family' | 'friends' | 'relatives';

export const GREETING_AUDIENCE_META: Record<
  GreetingAudience,
  { labelEn: string; labelHi: string }
> = {
  love: { labelEn: 'Love', labelHi: 'प्रेम' },
  family: { labelEn: 'Family', labelHi: 'परिवार' },
  friends: { labelEn: 'Friends', labelHi: 'दोस्त' },
  relatives: { labelEn: 'Relatives', labelHi: 'रिश्तेदार' },
};

export interface LiveGreetingCard {
  id: string;
  category?: GreetingAudience;
  recipient: string;
  sender: string;
  message: string;
  theme: HoloThemeId;
  backgroundId: StageBackgroundId;
  dressId: DressId;
  lang: Language;
  featured?: boolean;
  createdAt: number;
}

export const DEFAULT_LIVE_CARDS: LiveGreetingCard[] = [
  {
    id: 'live-family-2027',
    category: 'family',
    recipient: 'प्रिय परिवार',
    sender: 'गौतम',
    message:
      'यह नया साल हमारे परिवार के हर सदस्य के जीवन में उत्तम स्वास्थ्य, सुख-शांति और अनगिनत खुशियाँ लेकर आए।',
    theme: 'champagne',
    backgroundId: 'royal-gold',
    dressId: 'golden-saree',
    lang: 'hi',
    featured: true,
    createdAt: 1700000000008,
  },
  {
    id: 'live-love-2027',
    category: 'love',
    recipient: 'My Special One',
    sender: 'With Love',
    message:
      'नए साल का हर दिन आपकी मुस्कान की तरह रोशन और खुशबूदार रहे। जीवन भर यूँ ही सदा साथ रहें!',
    theme: 'crimson',
    backgroundId: 'rose-velvet',
    dressId: 'crimson',
    lang: 'hi',
    featured: true,
    createdAt: 1700000000007,
  },
  {
    id: 'live-friends-2027',
    category: 'friends',
    recipient: 'Best Friends',
    sender: 'Gautam',
    message:
      'Cheers to late-night laughs, bold new dreams, and unforgettable memories together in 2027!',
    theme: 'aurora',
    backgroundId: 'nebula',
    dressId: 'diamond',
    lang: 'en',
    featured: true,
    createdAt: 1700000000006,
  },
  {
    id: 'live-relatives-2027',
    category: 'relatives',
    recipient: 'प्रिय रिश्तेदार व बुजुर्ग',
    sender: 'सपरिवार स्नेह',
    message:
      'आपका आशीर्वाद और स्नेह यूँ ही बना रहे। आप सभी को पूरे परिवार की ओर से नव वर्ष की मंगलकामनाएँ!',
    theme: 'champagne',
    backgroundId: 'golden-shimmer',
    dressId: 'maroon-royal',
    lang: 'hi',
    featured: true,
    createdAt: 1700000000005,
  },
  {
    id: 'live-love-forever-2027',
    category: 'love',
    recipient: 'My Forever Love',
    sender: 'Yours Always',
    message:
      'Every moment beside you feels like magic. Here is to another luminous year of laughter, warmth, and endless love.',
    theme: 'crimson',
    backgroundId: 'prism-drift',
    dressId: 'rosegold-lehenga',
    lang: 'en',
    featured: false,
    createdAt: 1700000000004,
  },
  {
    id: 'live-family-parents-2027',
    category: 'family',
    recipient: 'Mom & Dad',
    sender: 'With Gratitude',
    message:
      'Thank you for lighting up our home with love and wisdom. Wishing you both a peaceful, joyful, and healthy New Year!',
    theme: 'emerald',
    backgroundId: 'emerald-forest',
    dressId: 'emerald',
    lang: 'en',
    featured: false,
    createdAt: 1700000000003,
  },
  {
    id: 'live-friends-squad-2027',
    category: 'friends',
    recipient: 'सच्चे दोस्त',
    sender: 'तुम्हारा यार',
    message:
      'दोस्ती का यह सिलसिला यूँ ही कायम रहे, नया साल हर महफ़िल को हँसी और कामयाबी से सजा दे!',
    theme: 'sapphire',
    backgroundId: 'aurora-wave',
    dressId: 'sequin-affair',
    lang: 'hi',
    featured: false,
    createdAt: 1700000000002,
  },
  {
    id: 'live-relatives-cousins-2027',
    category: 'relatives',
    recipient: 'Dear Relatives & Cousins',
    sender: 'Warm Regards',
    message:
      'Sending heartfelt New Year wishes across every mile—may our family bond grow stronger and brighter every season!',
    theme: 'sunset',
    backgroundId: 'starlight-pulse',
    dressId: 'sapphire',
    lang: 'en',
    featured: false,
    createdAt: 1700000000001,
  },
];

export type ReelFormatId = 'reels' | 'widescreen' | 'square';

export interface AdminControlConfig {
  /** When true, only Admin can change dresses or upload custom portraits from the stage/dress book. */
  lockDress: boolean;
  /** When true, strips the dark glow backdrop behind the portrait for a clean cutout look. */
  removeBackground: boolean;
  /** When true, locks music track/volume/SFX/upload to Admin's fixed defaults. */
  lockMusic: boolean;
  /** When true, locks Reel export format, duration, and soundtrack to Admin's fixed settings. */
  lockReels: boolean;
  fixedTrackId: TrackId;
  fixedVolume: number;
  fixedSfxEnabled: boolean;
  fixedReelFormat: ReelFormatId;
  fixedReelDurationSec: 4 | 6 | 8;
  fixedReelIncludeAudio: boolean;
  fixedReelTrackId: TrackId;
  activeWishPageId: string;
  backgroundId: StageBackgroundId;
  /** Optional direct HTTPS background image URL synced across all devices. */
  customBgUrl?: string;
}

export const DEFAULT_ADMIN_CONTROLS: AdminControlConfig = {
  lockDress: true,
  removeBackground: false,
  lockMusic: false,
  lockReels: false,
  fixedTrackId: 'auld',
  fixedVolume: 0.65,
  fixedSfxEnabled: true,
  fixedReelFormat: 'reels',
  fixedReelDurationSec: 6,
  fixedReelIncludeAudio: true,
  fixedReelTrackId: 'midnight',
  activeWishPageId: 'main-2027',
  backgroundId: 'midnight',
  customBgUrl: '',
};

export type CardReactionType = 'heart' | 'sparkle' | 'champagne' | 'blessing';

export const CARD_REACTIONS: Array<{
  id: CardReactionType;
  labelEn: string;
  labelHi: string;
}> = [
  { id: 'heart', labelEn: 'Love', labelHi: 'प्रेम' },
  { id: 'sparkle', labelEn: 'Shine', labelHi: 'चमक' },
  { id: 'champagne', labelEn: 'Cheers', labelHi: 'चीयर्स' },
  { id: 'blessing', labelEn: 'Blessing', labelHi: 'आशीर्वाद' },
];

export interface CardReactionItem {
  id: string;
  cardId: string;
  ownerId: string;
  reaction: CardReactionType;
  createdAt: number;
  updatedAt: number;
}

export interface CardReplyItem {
  id: string;
  cardId: string;
  ownerId: string;
  authorName: string;
  relation?: string;
  message: string;
  createdAt: number;
  localOnly?: boolean;
}


