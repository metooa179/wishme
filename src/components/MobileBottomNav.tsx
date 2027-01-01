import { useEffect, useState } from 'react';
import { Heart, Pause, Play, Sparkles, SquarePen, Wand2 } from 'lucide-react';
import type { HoloTheme, Language } from '../types';

interface MobileBottomNavProps {
  theme: HoloTheme;
  lang: Language;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

type SectionId = 'stage' | 'wishes' | 'studio' | 'create';

export function MobileBottomNav({
  theme,
  lang,
  isPlaying,
  onTogglePlay,
}: MobileBottomNavProps) {
  const isHi = lang === 'hi';
  const [active, setActive] = useState<SectionId>('stage');

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    const ids: SectionId[] = ['stage', 'wishes', 'studio', 'create'];
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActive(visible[0].target.id as SectionId);
        }
      },
      { rootMargin: '-28% 0px -48% 0px', threshold: [0.1, 0.35, 0.6] }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const navItems: Array<{
    id: SectionId;
    label: string;
    Icon: typeof Sparkles;
  }> = [
    { id: 'stage', label: isHi ? 'मंच' : 'Stage', Icon: Sparkles },
    { id: 'wishes', label: isHi ? 'विश' : 'Wishes', Icon: Heart },
    { id: 'studio', label: isHi ? 'स्टूडियो' : 'Studio', Icon: Wand2 },
    { id: 'create', label: isHi ? 'कार्ड' : 'Card', Icon: SquarePen },
  ];

  const jumpTo = (id: SectionId) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <nav
      aria-label={isHi ? 'मोबाइल नेविगेशन' : 'Mobile navigation'}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#f2e4c7]/16 bg-[#02050c]/94 backdrop-blur-lg md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto grid h-14 max-w-md grid-cols-5 items-center px-1">
        {navItems.slice(0, 2).map(({ id, label, Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => jumpTo(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex h-full cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                isActive ? 'text-[#f7ecd5]' : 'text-slate-400 active:text-slate-200'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2px] w-7 rounded-full"
                  style={{ backgroundColor: '#f2e4c7' }}
                />
              )}
              <Icon
                className="h-[17px] w-[17px]"
                style={isActive ? { color: '#f7ecd5' } : undefined}
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}

        {/* Center thumb action: Play / Pause festive soundtrack */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? (isHi ? 'संगीत रोकें' : 'Pause Music') : (isHi ? 'संगीत चलाएँ' : 'Play Music')}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#02050c] shadow-lg transition-transform active:scale-95"
            style={{
              background: `linear-gradient(135deg, #f7ecd5, ${theme.accentSoft})`,
              boxShadow: `0 0 20px -2px rgba(${theme.glowRgb}, 0.65)`,
            }}
          >
            {isPlaying ? (
              <Pause className="h-[17px] w-[17px] fill-current" />
            ) : (
              <Play className="ml-0.5 h-[17px] w-[17px] fill-current" />
            )}
          </button>
        </div>

        {navItems.slice(2).map(({ id, label, Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => jumpTo(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex h-full cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                isActive ? 'text-[#f7ecd5]' : 'text-slate-400 active:text-slate-200'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2px] w-7 rounded-full"
                  style={{ backgroundColor: '#f2e4c7' }}
                />
              )}
              <Icon
                className="h-[17px] w-[17px]"
                style={isActive ? { color: '#f7ecd5' } : undefined}
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
