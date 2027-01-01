import { useState } from 'react';
import { Monitor, Smartphone, Sparkles, User } from 'lucide-react';
import {
  getStageBackgroundById,
  HOLO_THEMES,
  type WishPage,
} from '../../types';

interface AdminWishPagePreviewProps {
  page: WishPage;
  isHi: boolean;
}

export function AdminWishPagePreview({ page, isHi }: AdminWishPagePreviewProps) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const pageTheme = HOLO_THEMES[page.themeId ?? 'sapphire'] ?? HOLO_THEMES.sapphire;
  const pageBg = getStageBackgroundById(page.backgroundId);

  return (
    <div className="rounded-2xl border border-white/12 bg-[#070e1d]/85 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4" style={{ color: pageTheme.accent }} />
            <span>{isHi ? 'लाइव पेज प्रीव्यू' : 'Live Page Preview'}</span>
          </h4>
          <p className="text-[11px] text-slate-400">
            ?page={page.slug} · {isHi ? pageTheme.labelHi : pageTheme.labelEn} ·{' '}
            {isHi ? pageBg.labelHi : pageBg.labelEn}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-black/35 p-0.5">
          <button
            type="button"
            onClick={() => setDevice('desktop')}
            className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium ${
              device === 'desktop' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Monitor className="h-3 w-3" />
            <span>Desktop</span>
          </button>
          <button
            type="button"
            onClick={() => setDevice('mobile')}
            className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium ${
              device === 'mobile' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Smartphone className="h-3 w-3" />
            <span>Mobile</span>
          </button>
        </div>
      </div>

      <div className="flex justify-center rounded-xl border border-white/10 bg-black/40 p-3">
        <div
          className={`overflow-hidden rounded-2xl border border-white/15 p-5 transition-all duration-200 ${
            device === 'mobile' ? 'w-full max-w-[320px]' : 'w-full'
          }`}
          style={{
            background: pageBg.cssBackground,
            boxShadow: `0 0 40px -20px rgba(${pageTheme.glowRgb}, 0.55)`,
          }}
        >
          {page.recipientName?.trim() && (
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/35 px-2.5 py-1 text-[11px] font-semibold text-white">
              <User className="h-3 w-3" style={{ color: pageTheme.accent }} />
              <span>
                {isHi ? `विशेष: ${page.recipientName.trim()} के लिए` : `Dedicated to ${page.recipientName.trim()}`}
              </span>
            </div>
          )}

          <h5
            className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl"
            style={{ textShadow: `0 0 24px rgba(${pageTheme.glowRgb}, 0.35)` }}
          >
            {isHi ? page.titleHi : page.titleEn}
          </h5>
          {(page.subtitleHi || page.subtitleEn) && (
            <p className="mt-1 text-xs leading-relaxed text-slate-200/85">
              {isHi ? page.subtitleHi || page.subtitleEn : page.subtitleEn || page.subtitleHi}
            </p>
          )}

          <div
            className={`mt-4 grid gap-2.5 ${
              device === 'mobile' ? 'grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {page.wishes.slice(0, 6).map((w) => (
              <div
                key={w.id}
                className="rounded-xl border border-white/12 bg-black/35 p-3 backdrop-blur-sm"
                style={{ borderTopColor: `${pageTheme.accent}88` }}
              >
                <p className="text-[11px] font-semibold" style={{ color: pageTheme.accentSoft }}>
                  {isHi ? w.titleHi : w.titleEn}
                </p>
                <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-slate-200/90">
                  {isHi ? w.bodyHi : w.bodyEn}
                </p>
              </div>
            ))}
          </div>

          {page.wishes.length === 0 && (
            <p className="mt-4 text-xs text-slate-400">
              {isHi ? 'इस पेज में अभी कोई संदेश नहीं है।' : 'Add a wish below to preview it here.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
