import { useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DRESS_PRESETS,
  getDressById,
  getStageBackgroundById,
  GREETING_AUDIENCE_META,
  HOLO_THEMES,
  STAGE_BACKGROUNDS,
  type DressId,
  type GreetingAudience,
  type HoloTheme,
  type HoloThemeId,
  type Language,
  type LiveGreetingCard,
  type StageBackgroundId,
} from '../../types';

interface AdminLiveCardsPanelProps {
  theme: HoloTheme;
  isHi: boolean;
  liveCards: LiveGreetingCard[];
  cloudUserExists: boolean;
  isCloudAdmin: boolean;
  cloudBusy: boolean;
  onUpdateLiveCards: (next: LiveGreetingCard[]) => void;
  onPublishLiveCard?: (card: LiveGreetingCard) => void;
  onDeleteLiveCardCloud?: (id: string) => void;
  onLoadLiveCardToStage: (card: LiveGreetingCard) => void;
  onFlashNote: (msg: string) => void;
}

export function AdminLiveCardsPanel({
  theme,
  isHi,
  liveCards,
  cloudUserExists,
  isCloudAdmin,
  cloudBusy,
  onUpdateLiveCards,
  onPublishLiveCard,
  onDeleteLiveCardCloud,
  onLoadLiveCardToStage,
  onFlashNote,
}: AdminLiveCardsPanelProps) {
  const [selectedId, setSelectedId] = useState<string>(liveCards[0]?.id ?? '');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeCard = liveCards.find((c) => c.id === selectedId) ?? liveCards[0];

  const updateCard = (id: string, patch: Partial<LiveGreetingCard>) => {
    onUpdateLiveCards(liveCards.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleCreate = () => {
    const id = `live-${Date.now().toString(36)}`;
    const next: LiveGreetingCard = {
      id,
      category: 'family',
      recipient: isHi ? 'प्रिय मित्र' : 'Dear Friend',
      sender: '',
      message: isHi
        ? 'आपको और आपके परिवार को नव वर्ष की हार्दिक शुभकामनाएँ!'
        : 'Wishing you and your family a joyful and prosperous New Year!',
      theme: 'sapphire',
      backgroundId: 'midnight',
      dressId: 'sapphire',
      lang: isHi ? 'hi' : 'en',
      featured: false,
      createdAt: Date.now(),
    };
    onUpdateLiveCards([next, ...liveCards]);
    setSelectedId(id);
    onFlashNote(isHi ? 'नया लाइव कार्ड बन गया!' : 'New live card created!');
  };

  const handleDuplicate = (source: LiveGreetingCard) => {
    const id = `live-${Date.now().toString(36)}`;
    const copy: LiveGreetingCard = {
      ...source,
      id,
      recipient: `${source.recipient} (Copy)`.slice(0, 64),
      createdAt: Date.now(),
    };
    onUpdateLiveCards([copy, ...liveCards]);
    setSelectedId(id);
    onFlashNote(isHi ? 'कार्ड डुप्लीकेट हो गया!' : 'Card duplicated!');
  };

  const handleDelete = (id: string) => {
    const next = liveCards.filter((c) => c.id !== id);
    onUpdateLiveCards(next);
    onDeleteLiveCardCloud?.(id);
    if (selectedId === id) setSelectedId(next[0]?.id ?? '');
    onFlashNote(isHi ? 'लाइव कार्ड हट गया' : 'Live card deleted');
  };

  const handleCopyLink = async (c: LiveGreetingCard) => {
    const params = new URLSearchParams();
    if (c.recipient.trim()) params.set('to', c.recipient.trim());
    if (c.sender.trim()) params.set('from', c.sender.trim());
    if (c.message.trim()) params.set('msg', c.message.trim());
    params.set('theme', c.theme);
    params.set('bg', c.backgroundId);
    params.set('dress', c.dressId);
    params.set('lang', c.lang);
    params.set('gift', '1');
    const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore clipboard failure
    }
    setCopiedId(c.id);
    window.setTimeout(() => setCopiedId((cur) => (cur === c.id ? null : cur)), 1800);
    onFlashNote(isHi ? 'शेयर लिंक कॉपी हो गया!' : 'Share link copied!');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-white">
            {isHi ? `मल्टीपल लाइव ग्रीटिंग कार्ड्स (${liveCards.length})` : `Multiple Live Greeting Cards (${liveCards.length})`}
          </h3>
          <p className="text-xs text-slate-400">
            {isHi
              ? 'अलग-अलग थीम, बैकग्राउंड और ड्रेस के साथ कई लाइव कार्ड बनाएँ जो मुख्य पेज पर गैलरी में दिखें।'
              : 'Create multiple live cards with custom themes, backgrounds, and outfits shown in the public gallery.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCreate}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#02050c]"
            style={{ backgroundColor: theme.accent }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isHi ? 'नया लाइव कार्ड' : 'New Live Card'}</span>
          </button>
          {cloudUserExists && isCloudAdmin && activeCard && onPublishLiveCard && (
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => onPublishLiveCard(activeCard)}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-400/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{isHi ? 'क्लाउड पर पब्लिश' : 'Publish Live'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Cards strip */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {liveCards.map((c) => {
          const ct = HOLO_THEMES[c.theme] ?? HOLO_THEMES.sapphire;
          const cb = getStageBackgroundById(c.backgroundId);
          const selected = activeCard?.id === c.id;
          return (
            <div
              key={c.id}
              className={`overflow-hidden rounded-xl border transition-colors ${
                selected ? 'border-white/55' : 'border-white/12'
              }`}
              style={{ background: cb.cssBackground }}
            >
              <button
                type="button"
                onClick={() => setSelectedId(c.id)}
                className="w-full cursor-pointer p-3 text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-white">
                    {c.recipient || (isHi ? 'बिना नाम' : 'Untitled')}
                  </span>
                  {c.featured && (
                    <Star className="h-3.5 w-3.5 shrink-0 fill-amber-300 text-amber-300" />
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-200/85">{c.message}</p>
                <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-300">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ct.accent }} />
                  <span>
                    {c.category && GREETING_AUDIENCE_META[c.category]
                      ? isHi
                        ? GREETING_AUDIENCE_META[c.category].labelHi
                        : GREETING_AUDIENCE_META[c.category].labelEn
                      : isHi
                        ? 'परिवार'
                        : 'Family'}
                  </span>
                  <span>·</span>
                  <span>{isHi ? ct.labelHi : ct.labelEn}</span>
                  <span>·</span>
                  <span className="truncate">{isHi ? cb.labelHi : cb.labelEn}</span>
                </div>
              </button>
              <div className="flex items-center gap-1 border-t border-white/10 bg-black/35 px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => onLoadLiveCardToStage(c)}
                  className="cursor-pointer rounded bg-white/12 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-white/20"
                >
                  {isHi ? 'स्टेज' : 'Load'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyLink(c)}
                  className="flex cursor-pointer items-center gap-0.5 rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-slate-200"
                >
                  {copiedId === c.id ? <Check className="h-2.5 w-2.5 text-emerald-300" /> : <Link2 className="h-2.5 w-2.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(c)}
                  className="cursor-pointer rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-slate-200"
                >
                  <Copy className="h-2.5 w-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(c.id)}
                  className="ml-auto cursor-pointer rounded border border-rose-400/35 px-1.5 py-0.5 text-[10px] text-rose-300"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Card Editor + Live Preview */}
      {activeCard && (() => {
        const previewTheme = HOLO_THEMES[activeCard.theme] ?? HOLO_THEMES.sapphire;
        const previewBg = getStageBackgroundById(activeCard.backgroundId);
        const previewDress = getDressById(activeCard.dressId);
        return (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="rounded-2xl border border-white/12 bg-[#070e1d]/85 p-5 space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-white">
                  {isHi ? 'कार्ड संपादित करें' : 'Edit Selected Live Card'}
                </h4>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateCard(activeCard.id, { featured: !activeCard.featured })}
                    className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                      activeCard.featured
                        ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                        : 'border-white/15 text-slate-300'
                    }`}
                  >
                    <Star className={`h-3 w-3 ${activeCard.featured ? 'fill-current' : ''}`} />
                    <span>{isHi ? 'फ़ीचर्ड' : 'Featured'}</span>
                  </button>
                  {(['hi', 'en'] as Language[]).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => updateCard(activeCard.id, { lang: l })}
                      className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] ${
                        activeCard.lang === l
                          ? 'border-white/45 bg-white/15 text-white'
                          : 'border-white/10 text-slate-400'
                      }`}
                    >
                      {l === 'hi' ? 'HI' : 'EN'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Relationship Audience Category */}
              <div className="space-y-1.5">
                <span className="text-xs text-slate-400">
                  {isHi ? 'रिश्ता / वर्ग (Audience):' : 'Relationship Audience:'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(['love', 'family', 'friends', 'relatives'] as GreetingAudience[]).map((aud) => {
                    const meta = GREETING_AUDIENCE_META[aud];
                    const active = (activeCard.category ?? 'family') === aud;
                    return (
                      <button
                        key={aud}
                        type="button"
                        onClick={() => updateCard(activeCard.id, { category: aud })}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          active
                            ? 'border-white/55 bg-white/14 text-white'
                            : 'border-white/10 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {isHi ? meta.labelHi : meta.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs text-slate-300">
                  <span>{isHi ? 'किसके लिए (To)' : 'Recipient (To)'}</span>
                  <input
                    type="text"
                    value={activeCard.recipient}
                    onChange={(e) => updateCard(activeCard.id, { recipient: e.target.value })}
                    className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-slate-300">
                  <span>{isHi ? 'किसकी ओर से (From)' : 'Sender (From)'}</span>
                  <input
                    type="text"
                    value={activeCard.sender}
                    onChange={(e) => updateCard(activeCard.id, { sender: e.target.value })}
                    className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <span>{isHi ? 'शुभकामना संदेश' : 'Message'}</span>
                <textarea
                  rows={3}
                  value={activeCard.message}
                  onChange={(e) => updateCard(activeCard.id, { message: e.target.value })}
                  className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                />
              </label>

              {/* 6 Themes */}
              <div className="space-y-1.5">
                <span className="text-xs text-slate-400">{isHi ? 'थीम चुनें:' : 'Theme:'}</span>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(HOLO_THEMES) as HoloThemeId[]).map((tid) => {
                    const t = HOLO_THEMES[tid];
                    const active = activeCard.theme === tid;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => updateCard(activeCard.id, { theme: tid })}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
                          active ? 'border-white/55 bg-white/12 text-white' : 'border-white/10 text-slate-400'
                        }`}
                      >
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.accent }} />
                        <span>{isHi ? t.labelHi : t.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 8 Backgrounds */}
              <div className="space-y-1.5">
                <span className="text-xs text-slate-400">{isHi ? 'बैकग्राउंड चुनें:' : 'Background:'}</span>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {STAGE_BACKGROUNDS.map((bg) => {
                    const active = activeCard.backgroundId === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => updateCard(activeCard.id, { backgroundId: bg.id as StageBackgroundId })}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] ${
                          active ? 'border-white/60 bg-white/12 text-white' : 'border-white/10 text-slate-400'
                        }`}
                      >
                        <span className="h-3.5 w-3.5 shrink-0 rounded border border-white/20" style={{ background: bg.swatch }} />
                        <span className="truncate">{isHi ? bg.labelHi : bg.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dress selector */}
              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <span>{isHi ? 'कार्ड ड्रेस:' : 'Card Outfit:'}</span>
                <select
                  value={activeCard.dressId}
                  onChange={(e) => updateCard(activeCard.id, { dressId: e.target.value as DressId })}
                  className="rounded-xl border border-white/15 bg-[#070e1d] px-3 py-2 text-xs text-white focus:outline-none"
                >
                  {DRESS_PRESETS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {isHi ? d.labelHi : d.labelEn}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Live Card Preview */}
            <div className="flex flex-col gap-3 rounded-2xl border border-white/12 bg-[#070e1d]/85 p-5 lg:col-span-5">
              <h4 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4" style={{ color: previewTheme.accent }} />
                <span>{isHi ? 'कार्ड लाइव प्रीव्यू' : 'Live Card Preview'}</span>
              </h4>
              <div
                className="flex flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-white/20 p-5"
                style={{
                  background: previewBg.cssBackground,
                  boxShadow: `0 18px 40px -20px rgba(${previewTheme.glowRgb}, 0.6)`,
                }}
              >
                <div className="flex items-start gap-4">
                  <div className="h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-black/35">
                    <img src={previewDress.imagePath} alt={previewDress.labelEn} className="h-full w-full object-contain" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span
                      className="inline-block rounded px-2 py-0.5 text-[10px] font-semibold text-[#02050c]"
                      style={{ backgroundColor: previewTheme.accent }}
                    >
                      {activeCard.recipient || (isHi ? 'नव वर्ष 2027' : 'New Year 2027')}
                    </span>
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-100">{activeCard.message}</p>
                    {activeCard.sender && (
                      <p className="mt-2 text-[11px] font-medium" style={{ color: previewTheme.accentSoft }}>
                        — {activeCard.sender}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-[11px]">
                  <span className="text-slate-300">
                    {activeCard.category && GREETING_AUDIENCE_META[activeCard.category]
                      ? `${isHi ? GREETING_AUDIENCE_META[activeCard.category].labelHi : GREETING_AUDIENCE_META[activeCard.category].labelEn} · `
                      : ''}
                    {isHi ? previewBg.labelHi : previewBg.labelEn}
                  </span>
                  <button
                    type="button"
                    onClick={() => onLoadLiveCardToStage(activeCard)}
                    className="cursor-pointer rounded-lg px-3 py-1 font-semibold text-[#02050c]"
                    style={{ backgroundColor: previewTheme.accent }}
                  >
                    {isHi ? 'स्टेज पर दिखाएँ' : 'Show on Stage'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
