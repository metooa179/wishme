import { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Edit3,
  Globe,
  Link2,
  MailOpen,
  Sparkles,
  SunMedium,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildDressImageFilter,
  BUILTIN_LOOK_PRESETS,
  clampDressShade,
  getDressById,
  getFabricFinishById,
  HOLO_THEMES,
  type DressId,
  type DressShadeConfig,
  type FabricFinishId,
  type HoloTheme,
  type HoloThemeId,
  type Language,
  type SavedGreetingCard,
  type SavedLookPreset,
  type StudioLightConfig,
} from '../types';

interface LookbookSectionProps {
  lang: Language;
  theme: HoloTheme;
  currentDressId: DressId;
  currentShade: DressShadeConfig;
  currentFinish: FabricFinishId;
  currentThemeId: HoloThemeId;
  currentLight: StudioLightConfig;
  customPhotoUrl?: string | null;
  savedLooks: SavedLookPreset[];
  savedCards: SavedGreetingCard[];
  onSaveCurrentLook: (name: string) => void;
  onApplyLook: (preset: SavedLookPreset) => void;
  onRenameLook: (id: string, name: string) => void;
  onDeleteLook: (id: string) => void;
  onOpenLookInVR: (preset: SavedLookPreset) => void;
  onSaveCurrentCard: () => void;
  onLoadSavedCard: (entry: SavedGreetingCard) => void;
  onDeleteSavedCard: (id: string) => void;
}

type LookbookTab = 'looks' | 'cards';

function buildShortShareUrl(entry: SavedGreetingCard): string {
  const { card } = entry;
  const params = new URLSearchParams();
  if (card.recipient.trim()) params.set('to', card.recipient.trim());
  if (card.sender.trim()) params.set('from', card.sender.trim());
  if (card.message.trim()) params.set('msg', card.message.trim());
  params.set('theme', card.theme);
  params.set('lang', card.lang);
  if (card.dress && card.dress !== 'sapphire') params.set('dress', card.dress);
  const shade = clampDressShade(card.dressShade);
  if (shade.hue !== 0) params.set('hue', String(shade.hue));
  if (shade.saturation !== 100) params.set('sat', String(shade.saturation));
  params.set('gift', '1');
  if (typeof window === 'undefined') return `?${params.toString()}`;
  return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
}

export function LookbookSection({
  lang,
  theme,
  currentDressId,
  currentShade,
  currentFinish,
  currentThemeId,
  currentLight,
  customPhotoUrl,
  savedLooks,
  savedCards,
  onSaveCurrentLook,
  onApplyLook,
  onRenameLook,
  onDeleteLook,
  onOpenLookInVR,
  onSaveCurrentCard,
  onLoadSavedCard,
  onDeleteSavedCard,
}: LookbookSectionProps) {
  const isHi = lang === 'hi';
  const [activeTab, setActiveTab] = useState<LookbookTab>('looks');
  const [lookName, setLookName] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const [cardSavedFlash, setCardSavedFlash] = useState(false);
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [appliedId, setAppliedId] = useState<string | null>(null);

  const activeDress = getDressById(currentDressId);
  const activeFinish = getFabricFinishById(currentFinish);
  const activeFilter = buildDressImageFilter(activeFinish.cssFilter, currentShade);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackName = isHi
      ? `${activeDress.labelHi} · ${activeFinish.labelHi}`
      : `${activeDress.labelEn} · ${activeFinish.labelEn}`;
    onSaveCurrentLook(lookName.trim() || fallbackName);
    setLookName('');
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const handleApply = (preset: SavedLookPreset) => {
    onApplyLook(preset);
    setAppliedId(preset.id);
    window.setTimeout(() => setAppliedId((cur) => (cur === preset.id ? null : cur)), 1400);
  };

  const handleCopyCardLink = async (entry: SavedGreetingCard) => {
    const url = buildShortShareUrl(entry);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore clipboard failure silently
    }
    setCopiedCardId(entry.id);
    window.setTimeout(() => setCopiedCardId((cur) => (cur === entry.id ? null : cur)), 1800);
  };

  const isCurrentMatch = (p: SavedLookPreset) =>
    p.dressId === currentDressId &&
    p.fabricFinish === currentFinish &&
    p.themeId === currentThemeId &&
    p.dressShade.hue === currentShade.hue &&
    p.dressShade.saturation === currentShade.saturation &&
    Math.round(p.light.azimuth) === Math.round(currentLight.azimuth) &&
    p.light.keyHex.toLowerCase() === currentLight.keyHex.toLowerCase();

  const renderPresetCard = (preset: SavedLookPreset) => {
    const dress = getDressById(preset.dressId);
    const finish = getFabricFinishById(preset.fabricFinish);
    const presetTheme = HOLO_THEMES[preset.themeId] ?? theme;
    const filter = buildDressImageFilter(finish.cssFilter, preset.dressShade);
    const matched = isCurrentMatch(preset);
    const isEditing = editingId === preset.id;

    return (
      <div
        key={preset.id}
        className={`group flex flex-col overflow-hidden rounded-2xl border bg-[#060c1a]/88 transition-colors ${
          matched ? 'border-white/50 shadow-lg' : 'border-white/12 hover:border-white/30'
        }`}
        style={
          matched
            ? { borderColor: preset.light.keyHex, boxShadow: `0 0 28px -10px ${preset.light.keyHex}88` }
            : undefined
        }
      >
        <div
          className="relative flex aspect-[4/4.6] w-full items-center justify-center overflow-hidden bg-[#02050c]"
          style={{
            backgroundImage: `radial-gradient(circle at ${50 + Math.sin((preset.light.azimuth * Math.PI) / 180) * 32}% ${55 - (preset.light.elevation / 90) * 26}%, ${preset.light.keyHex}2b 0%, transparent 58%), radial-gradient(circle at 80% 82%, ${preset.light.rimHex}1e 0%, transparent 52%)`,
          }}
        >
          <img
            src={dress.imagePath}
            alt={preset.name}
            draggable={false}
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
            style={{ filter }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ backgroundImage: finish.overlayStyle }}
          />

          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-md border border-white/15 bg-[#02050c]/82 px-2 py-0.5 text-[10px] font-medium text-slate-200">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: preset.light.keyHex }} />
            <span>{preset.builtin ? (isHi ? 'सिग्नेचर' : 'Signature') : isHi ? 'सेव किया गया' : 'Saved'}</span>
          </div>

          {!preset.builtin && (
            <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
              <button
                type="button"
                aria-label={isHi ? 'नाम बदलें' : 'Rename preset'}
                onClick={() => {
                  setEditingId(preset.id);
                  setEditingText(preset.name);
                }}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-[#02050c]/85 text-slate-300 hover:border-white/40 hover:text-white"
              >
                <Edit3 className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label={isHi ? 'हटाएँ' : 'Delete preset'}
                onClick={() => onDeleteLook(preset.id)}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-[#02050c]/85 text-slate-300 hover:border-rose-400/60 hover:text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}

          <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between rounded-md border border-white/10 bg-[#02050c]/84 px-2 py-1 text-[10px] text-slate-300">
            <span className="truncate">{isHi ? finish.labelHi : finish.labelEn}</span>
            <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-slate-400">
              <SunMedium className="h-2.5 w-2.5" style={{ color: preset.light.keyHex }} />
              {Math.round(preset.light.azimuth)}°/{Math.round(preset.light.elevation)}°
            </span>
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
          <div>
            {isEditing ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={editingText}
                  autoFocus
                  maxLength={36}
                  onChange={(e) => setEditingText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && editingText.trim()) {
                      onRenameLook(preset.id, editingText.trim());
                      setEditingId(null);
                    } else if (e.key === 'Escape') {
                      setEditingId(null);
                    }
                  }}
                  className="w-full rounded-md border border-white/25 bg-black/40 px-2 py-1 text-xs text-white focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (editingText.trim()) onRenameLook(preset.id, editingText.trim());
                    setEditingId(null);
                  }}
                  className="cursor-pointer rounded-md bg-white/15 p-1 text-white hover:bg-white/25"
                  aria-label="Save name"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="cursor-pointer rounded-md bg-white/10 p-1 text-slate-300 hover:text-white"
                  aria-label="Cancel"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <h3 className="truncate text-sm font-semibold text-white">{preset.name}</h3>
            )}

            <p className="mt-1 truncate text-[11px] text-slate-400">
              {isHi ? dress.labelHi : dress.labelEn} · H{preset.dressShade.hue > 0 ? `+${preset.dressShade.hue}` : preset.dressShade.hue}° · S{preset.dressShade.saturation}%
            </p>

            <div className="mt-2 flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: preset.light.keyHex }} />
              <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: preset.light.rimHex }} />
              <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: presetTheme.accent }} />
              <span className="ml-1 text-[10px] text-slate-500">
                {isHi ? presetTheme.labelHi : presetTheme.labelEn}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleApply(preset)}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#02050c] whitespace-nowrap transition-opacity hover:opacity-90"
              style={{
                backgroundColor: appliedId === preset.id || matched ? preset.light.keyHex : theme.accent,
              }}
            >
              {appliedId === preset.id || matched ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>
                {appliedId === preset.id
                  ? isHi
                    ? 'लागू हुआ!'
                    : 'Applied!'
                  : matched
                    ? isHi
                      ? 'सक्रिय लुक'
                      : 'Active'
                    : isHi
                      ? 'सभी जगह लागू करें'
                      : 'Apply Look'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLookInVR(preset)}
              title={isHi ? 'VR स्टूडियो में खोलें' : 'Open in VR Studio'}
              className="flex cursor-pointer items-center justify-center rounded-lg border border-white/18 bg-white/[0.06] px-2 py-1.5 text-slate-200 transition-colors hover:border-white/45 hover:text-white"
            >
              <Globe className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      id="lookbook"
      className="relative mx-auto w-full max-w-[1160px] border-t border-white/[0.08] px-6 py-20 lg:px-10"
    >
      <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-slate-400">
            {isHi ? '04. लुकबुक और कार्ड हिस्ट्री' : '04. Lookbook & Saved Cards'}
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {isHi ? 'पसंदीदा लुक और शुभकामना कार्ड सहेजें' : 'Saved Looks & Greeting Card History'}
          </h2>
        </div>

        {/* Clean underline tabs */}
        <div role="tablist" className="flex items-center gap-5 border-b border-white/12">
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'looks'}
            onClick={() => setActiveTab('looks')}
            className={`relative -mb-px flex cursor-pointer items-center gap-2 border-b-2 pb-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
              activeTab === 'looks' ? 'text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
            style={activeTab === 'looks' ? { borderBottomColor: theme.accent } : undefined}
          >
            <Sparkles className="h-3.5 w-3.5" style={{ color: activeTab === 'looks' ? theme.accent : '#64748b' }} />
            <span>{isHi ? 'लुक व प्रीसेट्स' : 'Looks & Presets'}</span>
            <span className="font-mono text-[11px] text-slate-500">{savedLooks.length + BUILTIN_LOOK_PRESETS.length}</span>
          </button>

          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'cards'}
            onClick={() => setActiveTab('cards')}
            className={`relative -mb-px flex cursor-pointer items-center gap-2 border-b-2 pb-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
              activeTab === 'cards' ? 'text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
            style={activeTab === 'cards' ? { borderBottomColor: theme.accent } : undefined}
          >
            <MailOpen className="h-3.5 w-3.5" style={{ color: activeTab === 'cards' ? theme.accent : '#64748b' }} />
            <span>{isHi ? 'सेव कार्ड्स' : 'Saved Cards'}</span>
            <span className="font-mono text-[11px] text-slate-500">{savedCards.length}</span>
          </button>
        </div>
      </div>

      {activeTab === 'looks' ? (
        <>
          <form
            onSubmit={handleSave}
            className="mb-10 flex flex-col gap-4 rounded-2xl border border-white/15 bg-[#070e1d]/85 p-4 sm:flex-row sm:items-center sm:p-5"
          >
            <div className="flex items-center gap-3.5 sm:min-w-0 sm:flex-1">
              <div
                className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-white/20 bg-[#02050c]"
                style={{
                  backgroundImage: `radial-gradient(circle at 50% 42%, ${currentLight.keyHex}35, transparent 70%)`,
                }}
              >
                <img
                  src={customPhotoUrl || activeDress.imagePath}
                  alt={activeDress.labelEn}
                  className="h-full w-full object-contain"
                  style={{ filter: activeFilter }}
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {isHi ? 'अभी का सिंक्ड लुक' : 'Current Synced Look'}
                </p>
                <p className="truncate text-sm font-semibold text-white">
                  {isHi ? activeDress.labelHi : activeDress.labelEn} · {isHi ? activeFinish.labelHi : activeFinish.labelEn}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <span className="font-mono">
                    H{currentShade.hue > 0 ? `+${currentShade.hue}` : currentShade.hue}° S{currentShade.saturation}%
                  </span>
                  <span className="flex items-center gap-1 font-mono">
                    <span className="h-2.5 w-2.5 rounded-full border border-white/30" style={{ backgroundColor: currentLight.keyHex }} />
                    {Math.round(currentLight.azimuth)}° / {Math.round(currentLight.elevation)}°
                  </span>
                </div>
              </div>
            </div>

            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <input
                type="text"
                value={lookName}
                maxLength={36}
                onChange={(e) => setLookName(e.target.value)}
                placeholder={isHi ? 'लुक को नाम दें (जैसे: पार्टी गोल्ड)...' : 'Name this look (e.g. Gala Gold)...'}
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none sm:w-60"
              />
              <button
                type="submit"
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-opacity hover:opacity-90"
                style={{ backgroundColor: theme.accent }}
              >
                {justSaved ? <Check className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />}
                <span>
                  {justSaved
                    ? isHi
                      ? 'लुकबुक में सेव हुआ!'
                      : 'Saved to Lookbook!'
                    : isHi
                      ? 'यह लुक सेव करें'
                      : 'Save Current Look'}
                </span>
              </button>
            </div>
          </form>

          {savedLooks.length > 0 && (
            <div className="mb-10">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  {isHi ? `आपके सेव किए गए लुक (${savedLooks.length})` : `Your Saved Looks (${savedLooks.length})`}
                </h3>
                <span className="text-[11px] text-slate-400">
                  {isHi ? 'इस डिवाइस पर सुरक्षित' : 'Stored locally on this device'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {savedLooks.map(renderPresetCard)}
              </div>
            </div>
          )}

          <div>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                {isHi ? 'सिग्नेचर सेलिब्रेशन प्रीसेट्स' : 'Signature Celebration Presets'}
              </h3>
              <span className="text-[11px] text-slate-400">
                {isHi ? 'एक क्लिक में पूरा स्टेज बदलें' : 'One tap transforms the whole stage'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {BUILTIN_LOOK_PRESETS.map(renderPresetCard)}
            </div>
          </div>
        </>
      ) : (
        <div>
          <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-white/15 bg-[#070e1d]/85 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h3 className="text-sm font-semibold text-white">
                {isHi ? 'अपना मौजूदा ग्रीटिंग कार्ड सहेजें' : 'Save Current Greeting Card'}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {isHi
                  ? 'नाम, संदेश, ड्रेस और रंग आपके ब्राउज़र में तुरंत सेव रहते हैं — कभी भी वापस खोलें या शेयर लिंक कॉपी करें।'
                  : 'Recipient, sender, message, dress, and shade stay saved locally — reload anytime or copy its short share link.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onSaveCurrentCard();
                setCardSavedFlash(true);
                window.setTimeout(() => setCardSavedFlash(false), 1800);
              }}
              className="flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-opacity hover:opacity-90"
              style={{ backgroundColor: theme.accent }}
            >
              {cardSavedFlash ? <Check className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />}
              <span>
                {cardSavedFlash
                  ? isHi
                    ? 'हिस्ट्री में सेव हुआ!'
                    : 'Saved to History!'
                  : isHi
                    ? 'वर्तमान कार्ड सेव करें'
                    : 'Save Current Card'}
              </span>
            </button>
          </div>

          {savedCards.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-black/20 px-6 py-12 text-center">
              <MailOpen className="mx-auto h-8 w-8 text-slate-500" />
              <p className="mt-3 text-sm font-medium text-slate-200">
                {isHi ? 'अभी कोई ग्रीटिंग कार्ड सेव नहीं है' : 'No saved greeting cards yet'}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {isHi
                  ? 'ऊपर से "वर्तमान कार्ड सेव करें" या कार्ड क्रिएटर में सेव बटन दबाएँ।'
                  : 'Click "Save Current Card" above or save from the Card Creator below.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {savedCards.map((entry) => {
                const c = entry.card;
                const entryTheme = HOLO_THEMES[c.theme] ?? theme;
                const dress = getDressById(c.dress);
                const filter = buildDressImageFilter(
                  dress.id === 'sapphire' ? entryTheme.imageFilter : 'none',
                  c.dressShade
                );
                const dateLabel = new Date(entry.createdAt).toLocaleDateString(
                  isHi ? 'hi-IN' : 'en-IN',
                  { month: 'short', day: 'numeric' }
                );
                return (
                  <div
                    key={entry.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-white/12 bg-[#060c1a]/88 p-4 transition-colors hover:border-white/30"
                  >
                    <div className="flex items-start gap-3">
                      <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-[#02050c]">
                        <img
                          src={dress.imagePath}
                          alt={dress.labelEn}
                          className="h-full w-full object-contain"
                          style={{ filter }}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-white">
                            {c.recipient.trim() || (isHi ? 'प्रिय मित्र' : 'New Year Greeting')}
                          </p>
                          <span className="shrink-0 font-mono text-[10px] text-slate-500">{dateLabel}</span>
                        </div>
                        {c.sender.trim() && (
                          <p className="truncate text-[11px] text-slate-400">
                            {isHi ? `प्रेषक: ${c.sender.trim()}` : `From: ${c.sender.trim()}`}
                          </p>
                        )}
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-300/90">
                          {c.message}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: entryTheme.accent }}
                        />
                        <span className="text-[10px] text-slate-400">
                          {isHi ? dress.labelHi : dress.labelEn}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadSavedCard(entry)}
                          className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#02050c] hover:opacity-90"
                          style={{ backgroundColor: entryTheme.accent }}
                        >
                          {isHi ? 'लोड करें' : 'Load'}
                        </button>
                        <button
                          type="button"
                          title={isHi ? 'शॉर्ट लिंक कॉपी करें' : 'Copy short link'}
                          onClick={() => handleCopyCardLink(entry)}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-slate-200 hover:border-white/40 hover:text-white"
                        >
                          {copiedCardId === entry.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                          ) : (
                            <Link2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          title={isHi ? 'हटाएँ' : 'Delete card'}
                          onClick={() => onDeleteSavedCard(entry.id)}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-slate-300 hover:border-rose-400/60 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
