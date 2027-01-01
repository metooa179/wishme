import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Eraser,
  ImagePlus,
  Link2,
  MoveHorizontal,
  Pencil,
  Plus,
  ScanLine,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  buildDressImageFilter,
  clampDressShade,
  DRESS_PRESETS,
  FABRIC_FINISHES,
  getDressById,
  getFabricFinishById,
  type DressId,
  type DressShadeConfig,
  type FabricFinishId,
  type GreetingCardData,
  type HoloTheme,
} from '../../types';
import {
  compressDressFileToDataUrl,
  type CustomDressItem,
} from '../../utils/customDressStore';
import { removeImageBackground } from '../../utils/removeBackground';

interface AdminClothesSwapPanelProps {
  theme: HoloTheme;
  card: GreetingCardData;
  isHi: boolean;
  customPhotoUrl: string | null;
  customDresses: CustomDressItem[];
  onAddCustomDress: (item: CustomDressItem) => Promise<void>;
  onUpdateCustomDress?: (item: CustomDressItem) => Promise<void>;
  onReorderCustomDresses?: (next: CustomDressItem[]) => Promise<void>;
  onDeleteCustomDress: (id: string) => Promise<void>;
  onApplyCustomDress: (item: CustomDressItem) => void;
  onUpdateCard: (next: GreetingCardData) => void;
  onClearCustomPhoto: () => void;
  onFlashNote: (msg: string) => void;
  cloudSyncEnabled?: boolean;
  cloudBusy?: boolean;
  onSyncAllDressesToCloud?: () => Promise<void>;
}

type SwappableChoice =
  | { kind: 'builtin'; id: DressId; label: string; imagePath: string; accentHex: string; category: 'western' | 'traditional' }
  | { kind: 'custom'; id: string; label: string; imagePath: string; accentHex: string; category: 'western' | 'traditional'; item: CustomDressItem };

export function AdminClothesSwapPanel({
  theme,
  card,
  isHi,
  customPhotoUrl,
  customDresses,
  onAddCustomDress,
  onUpdateCustomDress,
  onReorderCustomDresses,
  onDeleteCustomDress,
  onApplyCustomDress,
  onUpdateCard,
  onClearCustomPhoto,
  onFlashNote,
  cloudSyncEnabled = false,
  cloudBusy = false,
  onSyncAllDressesToCloud,
}: AdminClothesSwapPanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [labelEn, setLabelEn] = useState('');
  const [labelHi, setLabelHi] = useState('');
  const [category, setCategory] = useState<'western' | 'traditional'>('western');
  const [accentHex, setAccentHex] = useState('#38bdf8');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [autoCutout, setAutoCutout] = useState(false);
  const [adding, setAdding] = useState(false);

  // Inline edit / re-cutout state
  const [editingDressId, setEditingDressId] = useState<string | null>(null);
  const [editLabelEn, setEditLabelEn] = useState('');
  const [editLabelHi, setEditLabelHi] = useState('');
  const [editCategory, setEditCategory] = useState<'western' | 'traditional'>('western');
  const [editAccentHex, setEditAccentHex] = useState('#38bdf8');
  const [editPreviewImg, setEditPreviewImg] = useState<string | null>(null);
  const [editHasCutout, setEditHasCutout] = useState(false);
  const [editTolerance, setEditTolerance] = useState(34);
  const [editRecutting, setEditRecutting] = useState(false);
  const [editSaving, setEditSaving] = useState(false);

  const [splitPos, setSplitPos] = useState(50);
  const [isScanning, setIsScanning] = useState(false);
  const [targetKey, setTargetKey] = useState<string>(() => {
    const first = DRESS_PRESETS.find((d) => d.id !== card.dress) ?? DRESS_PRESETS[0];
    return `builtin:${first.id}`;
  });
  const [swapHue, setSwapHue] = useState(clampDressShade(card.dressShade).hue);
  const [swapSat, setSwapSat] = useState(clampDressShade(card.dressShade).saturation);
  const [swapFinish, setSwapFinish] = useState<FabricFinishId>(card.fabricFinish ?? 'sequin');

  const allChoices = useMemo<SwappableChoice[]>(() => {
    const customList: SwappableChoice[] = customDresses.map((c) => ({
      kind: 'custom',
      id: c.id,
      label: isHi ? c.labelHi : c.labelEn,
      imagePath: c.imageDataUrl,
      accentHex: c.accentHex,
      category: c.category,
      item: c,
    }));
    const builtinList: SwappableChoice[] = DRESS_PRESETS.map((d) => ({
      kind: 'builtin',
      id: d.id,
      label: isHi ? d.labelHi : d.labelEn,
      imagePath: d.imagePath,
      accentHex: d.accentHex,
      category: d.category,
    }));
    return [...customList, ...builtinList];
  }, [customDresses, isHi]);

  const currentDress = getDressById(card.dress);
  const beforeImage = customPhotoUrl || currentDress.imagePath;
  const selectedTarget =
    allChoices.find((c) => `${c.kind}:${c.id}` === targetKey) ?? allChoices[0];
  const finishObj = getFabricFinishById(swapFinish);
  const swapFilter = buildDressImageFilter(finishObj.cssFilter, {
    hue: swapHue,
    saturation: swapSat,
  });

  const handlePickFile = async (file: File) => {
    try {
      const dataUrl = await compressDressFileToDataUrl(file, 960);
      setPendingPreview(dataUrl);
      if (!labelEn.trim()) {
        const clean = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 40);
        setLabelEn(clean || 'Custom Dress');
      }
      onFlashNote(isHi ? 'ड्रेस इमेज लोड हो गई' : 'Dress image loaded');
    } catch {
      onFlashNote(isHi ? 'इमेज पढ़ी नहीं जा सकी' : 'Could not read image file');
    }
  };

  const handleAddDress = async () => {
    const source = pendingPreview || imageUrlInput.trim();
    if (!source) {
      onFlashNote(isHi ? 'पहले फ़ोटो अपलोड करें या लिंक डालें' : 'Upload an image or paste an image URL');
      return;
    }
    setAdding(true);
    try {
      let finalImg = source;
      let hasCutout = false;
      if (autoCutout) {
        try {
          finalImg = await removeImageBackground(source, { tolerance: 34, feather: 14, maxSize: 960 });
          hasCutout = true;
        } catch {
          // Keep original if CORS blocks canvas readback
          finalImg = source;
        }
      }
      const id = `cdress-${Date.now().toString(36)}`;
      const nameEn = (labelEn.trim() || labelHi.trim() || `Custom Dress ${customDresses.length + 1}`).slice(0, 48);
      const nameHi = (labelHi.trim() || nameEn).slice(0, 48);
      const item: CustomDressItem = {
        id,
        labelEn: nameEn,
        labelHi: nameHi,
        styleEn: category === 'traditional' ? 'Traditional Custom' : 'Western Custom',
        styleHi: category === 'traditional' ? 'कस्टम ट्रेडिशनल' : 'कस्टम वेस्टर्न',
        category,
        accentHex,
        imageDataUrl: finalImg,
        hasCutout,
        sortOrder: 0,
        createdAt: Date.now(),
      };
      await onAddCustomDress(item);
      setTargetKey(`custom:${id}`);
      setLabelEn('');
      setLabelHi('');
      setImageUrlInput('');
      setPendingPreview(null);
      onFlashNote(isHi ? 'नई ड्रेस अनलिमिटेड वार्डरोब में जुड़ गई!' : 'Custom dress added to unlimited wardrobe!');
    } finally {
      setAdding(false);
    }
  };

  const openDressEditor = (cd: CustomDressItem) => {
    setEditingDressId(cd.id);
    setEditLabelEn(cd.labelEn);
    setEditLabelHi(cd.labelHi);
    setEditCategory(cd.category);
    setEditAccentHex(cd.accentHex);
    setEditPreviewImg(cd.imageDataUrl);
    setEditHasCutout(Boolean(cd.hasCutout));
    setEditTolerance(34);
  };

  const closeDressEditor = () => {
    setEditingDressId(null);
    setEditPreviewImg(null);
    setEditRecutting(false);
    setEditSaving(false);
  };

  const handleRecutoutEditingDress = async () => {
    const editingItem = customDresses.find((d) => d.id === editingDressId);
    if (!editingItem) return;
    setEditRecutting(true);
    try {
      const cutout = await removeImageBackground(editPreviewImg || editingItem.imageDataUrl, {
        tolerance: editTolerance,
        feather: 14,
        maxSize: 960,
      });
      setEditPreviewImg(cutout);
      setEditHasCutout(true);
      onFlashNote(isHi ? 'बैकग्राउंड दोबारा हट गया! सेव करें।' : 'Background re-cutout ready — press Save.');
    } catch {
      onFlashNote(
        isHi ? 'इस इमेज पर बैकग्राउंड रिमूवर काम नहीं कर पाया' : 'Could not re-cutout this image'
      );
    } finally {
      setEditRecutting(false);
    }
  };

  const handleSaveDressEdits = async () => {
    if (!editingDressId || !onUpdateCustomDress) return;
    const orig = customDresses.find((d) => d.id === editingDressId);
    if (!orig) return;
    setEditSaving(true);
    try {
      const nextEn = (editLabelEn.trim() || editLabelHi.trim() || orig.labelEn).slice(0, 48);
      const nextHi = (editLabelHi.trim() || nextEn).slice(0, 48);
      const updated: CustomDressItem = {
        ...orig,
        labelEn: nextEn,
        labelHi: nextHi,
        category: editCategory,
        styleEn: editCategory === 'traditional' ? 'Traditional Custom' : 'Western Custom',
        styleHi: editCategory === 'traditional' ? 'कस्टम ट्रेडिशनल' : 'कस्टम वेस्टर्न',
        accentHex: editAccentHex,
        imageDataUrl: editPreviewImg || orig.imageDataUrl,
        hasCutout: editHasCutout,
      };
      await onUpdateCustomDress(updated);
      closeDressEditor();
      onFlashNote(isHi ? `"${nextHi}" अपडेट हो गई!` : `Updated "${nextEn}"!`);
    } finally {
      setEditSaving(false);
    }
  };

  const handleMoveCustomDress = async (index: number, delta: -1 | 1) => {
    if (!onReorderCustomDresses) return;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= customDresses.length) return;
    const reordered = [...customDresses];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(nextIdx, 0, moved);
    const indexed = reordered.map((d, i) => ({ ...d, sortOrder: i }));
    await onReorderCustomDresses(indexed);
    onFlashNote(isHi ? 'ड्रेस क्रम अपडेट हो गया!' : 'Dress order updated!');
  };

  const handleRunScanSwap = () => {
    setIsScanning(true);
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      const pct = Math.min(100, step * 5);
      setSplitPos(pct);
      if (pct >= 100) {
        window.clearInterval(timer);
        setIsScanning(false);
        setSplitPos(100);
        onFlashNote(isHi ? 'स्कैन स्वैप प्रीव्यू पूरा!' : 'Scan swap preview complete!');
      }
    }, 28);
  };

  const handleApplyToStage = () => {
    if (!selectedTarget) return;
    const shade: DressShadeConfig = clampDressShade({ hue: swapHue, saturation: swapSat });
    if (selectedTarget.kind === 'custom') {
      onApplyCustomDress(selectedTarget.item);
      onUpdateCard({
        ...card,
        dressShade: shade,
        fabricFinish: swapFinish,
      });
      onFlashNote(isHi ? `"${selectedTarget.label}" स्टेज पर स्वैप हो गई!` : `Swapped "${selectedTarget.label}" onto live stage!`);
    } else {
      onClearCustomPhoto();
      onUpdateCard({
        ...card,
        dress: selectedTarget.id,
        dressShade: shade,
        fabricFinish: swapFinish,
      });
      onFlashNote(isHi ? `"${selectedTarget.label}" स्टेज पर लागू हो गई!` : `Applied "${selectedTarget.label}" onto live stage!`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Unlimited Custom Dresses */}
      <div className="rounded-2xl border border-sky-400/25 bg-[#070e1d]/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Wand2 className="h-4 w-4" style={{ color: theme.accent }} />
              <span>
                {isHi
                  ? `क्लॉथ्स स्वैप और अनलिमिटेड ड्रेस (${customDresses.length} कस्टम + ${DRESS_PRESETS.length})`
                  : `Clothes Swap & Unlimited Dresses (${customDresses.length} Custom + ${DRESS_PRESETS.length})`}
              </span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {isHi
                ? 'जितनी चाहें उतनी ड्रेस फ़ोटो अपलोड करें (IndexedDB में सेव, कोई 5MB सीमा नहीं) और तुरंत स्वैप करें।'
                : 'Upload unlimited dress cutouts (stored in IndexedDB with no 5MB cap) and swap them onto the stage.'}
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Preview / Upload box */}
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/20 bg-black/30 p-3 lg:col-span-3">
            <div className="h-32 w-24 overflow-hidden rounded-lg border border-white/15 bg-[#02050c]">
              {pendingPreview || imageUrlInput.trim() ? (
                <img
                  src={pendingPreview || imageUrlInput.trim()}
                  alt="New dress preview"
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-center text-[10px] text-slate-500">
                  <ImagePlus className="h-5 w-5" />
                  <span>{isHi ? 'प्रीव्यू' : 'Preview'}</span>
                </div>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handlePickFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full cursor-pointer rounded-lg border border-white/20 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-white hover:border-white/40"
            >
              {isHi ? 'फ़ाइल चुनें' : 'Choose Image'}
            </button>
          </div>

          {/* Form fields */}
          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-9">
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              <span>{isHi ? 'ड्रेस नाम (हिंदी)' : 'Dress Label (Hindi)'}</span>
              <input
                type="text"
                value={labelHi}
                onChange={(e) => setLabelHi(e.target.value)}
                placeholder={isHi ? 'जैसे: रॉयल नीला लहंगा' : 'e.g. रॉयल नीला लहंगा'}
                className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              <span>{isHi ? 'ड्रेस नाम (English)' : 'Dress Label (English)'}</span>
              <input
                type="text"
                value={labelEn}
                onChange={(e) => setLabelEn(e.target.value)}
                placeholder={isHi ? 'e.g. Royal Blue Lehenga' : 'e.g. Royal Blue Lehenga'}
                className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300 sm:col-span-2">
              <span className="flex items-center gap-1">
                <Link2 className="h-3 w-3 text-slate-400" />
                <span>{isHi ? 'या सीधे इमेज URL पेस्ट करें' : 'Or paste direct image URL'}</span>
              </span>
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => {
                  setImageUrlInput(e.target.value);
                  if (e.target.value.trim()) setPendingPreview(null);
                }}
                placeholder="https://..."
                className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'western' | 'traditional')}
                className="rounded-lg border border-white/15 bg-[#070e1d] px-3 py-1.5 text-xs text-white focus:outline-none"
              >
                <option value="western">{isHi ? 'वेस्टर्न (Western)' : 'Western'}</option>
                <option value="traditional">{isHi ? 'ट्रेडिशनल (Traditional)' : 'Traditional'}</option>
              </select>

              <label className="flex items-center gap-1.5 text-xs text-slate-300">
                <span>{isHi ? 'रंग:' : 'Accent:'}</span>
                <input
                  type="color"
                  value={accentHex}
                  onChange={(e) => setAccentHex(e.target.value)}
                  className="h-6 w-8 cursor-pointer rounded border border-white/20 bg-transparent"
                />
              </label>

              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={autoCutout}
                  onChange={(e) => setAutoCutout(e.target.checked)}
                  className="accent-sky-400"
                />
                <Eraser className="h-3.5 w-3.5 text-sky-300" />
                <span>{isHi ? 'ऑटो बैकग्राउंड हटाएँ' : 'Auto BG Cutout'}</span>
              </label>

              <button
                type="button"
                disabled={adding}
                onClick={() => void handleAddDress()}
                className="ml-auto flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-[#02050c] disabled:opacity-50"
                style={{ backgroundColor: theme.accent }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {adding
                    ? isHi ? 'जोड़ रहे हैं...' : 'Adding...'
                    : isHi ? 'ड्रेस जोड़ें' : 'Add Unlimited Dress'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Custom Dresses Library */}
        {customDresses.length > 0 && (
          <div className="border-t border-white/10 pt-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-200">
                {isHi ? `आपकी जोड़ी गई ड्रेसेज़ (${customDresses.length})` : `Your Custom Dresses (${customDresses.length})`}
              </p>
              {cloudSyncEnabled && onSyncAllDressesToCloud && customDresses.some((d) => !d.cloudSynced) && (
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void onSyncAllDressesToCloud()}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-400/12 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-400/20 disabled:opacity-50"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span>
                    {cloudBusy
                      ? isHi ? 'सिंक हो रहा है...' : 'Syncing...'
                      : isHi ? 'सभी क्लाउड पर सिंक करें' : 'Sync All to Cloud'}
                  </span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
              {customDresses.map((cd, idx) => {
                const isTarget = targetKey === `custom:${cd.id}`;
                const isEditing = editingDressId === cd.id;
                return (
                  <div
                    key={cd.id}
                    className={`relative overflow-hidden rounded-xl border bg-black/35 ${
                      isEditing || isTarget ? 'border-white/65' : 'border-white/12'
                    }`}
                    style={isEditing || isTarget ? { borderColor: cd.accentHex } : undefined}
                  >
                    {cd.cloudSynced && (
                      <span
                        title={isHi ? 'क्लाउड सिंक है' : 'Synced across devices'}
                        className="absolute right-1 top-1 z-10 rounded bg-emerald-500/85 p-0.5 text-[#02050c]"
                      >
                        <Cloud className="h-2.5 w-2.5" />
                      </span>
                    )}
                    <span className="absolute left-1 top-1 z-10 rounded bg-black/70 px-1 py-0.5 font-mono text-[9px] text-slate-200">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setTargetKey(`custom:${cd.id}`);
                        setSplitPos(50);
                      }}
                      className="block w-full cursor-pointer"
                    >
                      <div className="aspect-[3/4] w-full bg-[#02050c]">
                        <img
                          src={cd.imageDataUrl}
                          alt={cd.labelEn}
                          className="h-full w-full object-contain"
                        />
                      </div>
                    </button>
                    <div className="p-1.5 space-y-1">
                      <p className="truncate text-[10px] font-medium text-white">
                        {isHi ? cd.labelHi : cd.labelEn}
                      </p>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            onApplyCustomDress(cd);
                            onFlashNote(isHi ? `"${cd.labelHi}" स्टेज पर लगी!` : `Applied "${cd.labelEn}"`);
                          }}
                          className="flex-1 cursor-pointer rounded bg-white/12 py-0.5 text-[10px] font-semibold text-white hover:bg-white/22"
                        >
                          {isHi ? 'स्वैप' : 'Swap'}
                        </button>
                        {onUpdateCustomDress && (
                          <button
                            type="button"
                            onClick={() => (isEditing ? closeDressEditor() : openDressEditor(cd))}
                            title={isHi ? 'संपादित करें / कटआउट' : 'Edit / Re-cutout'}
                            aria-label="Edit custom dress"
                            className={`cursor-pointer rounded p-0.5 ${
                              isEditing ? 'bg-sky-400/25 text-sky-200' : 'text-sky-300 hover:bg-sky-500/20'
                            }`}
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) closeDressEditor();
                            void onDeleteCustomDress(cd.id);
                          }}
                          aria-label="Delete custom dress"
                          className="cursor-pointer rounded p-0.5 text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      {onReorderCustomDresses && customDresses.length > 1 && (
                        <div className="flex items-center justify-between gap-1 border-t border-white/10 pt-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void handleMoveCustomDress(idx, -1)}
                            title={isHi ? 'बाएँ ले जाएँ' : 'Move Left'}
                            aria-label="Move dress left"
                            className="flex flex-1 cursor-pointer items-center justify-center rounded border border-white/10 py-0.5 text-slate-300 hover:border-white/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <ChevronLeft className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === customDresses.length - 1}
                            onClick={() => void handleMoveCustomDress(idx, 1)}
                            title={isHi ? 'दाएँ ले जाएँ' : 'Move Right'}
                            aria-label="Move dress right"
                            className="flex flex-1 cursor-pointer items-center justify-center rounded border border-white/10 py-0.5 text-slate-300 hover:border-white/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <ChevronRight className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Inline Custom Dress Edit & Re-cutout Drawer */}
            {editingDressId && onUpdateCustomDress && (() => {
              const orig = customDresses.find((d) => d.id === editingDressId);
              if (!orig) return null;
              return (
                <div className="mt-4 rounded-xl border border-sky-400/35 bg-[#040a16] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Pencil className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                      <span>{isHi ? 'ड्रेस संपादित करें व बैकग्राउंड री-कटआउट' : 'Edit Dress & Re-run BG Cutout'}</span>
                    </h4>
                    <button
                      type="button"
                      onClick={closeDressEditor}
                      className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                      aria-label="Cancel dress edit"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-12">
                    <div className="flex flex-col items-center gap-2 sm:col-span-3">
                      <div className="h-28 w-22 overflow-hidden rounded-lg border border-white/20 bg-[#02050c]">
                        <img
                          src={editPreviewImg || orig.imageDataUrl}
                          alt="Editing dress preview"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <label className="w-full space-y-1 text-[10px] text-slate-300">
                        <div className="flex justify-between">
                          <span>{isHi ? 'टॉलरेंस' : 'Tolerance'}</span>
                          <span className="font-mono text-slate-400">{editTolerance}</span>
                        </div>
                        <input
                          type="range"
                          min={12}
                          max={90}
                          value={editTolerance}
                          onChange={(e) => setEditTolerance(Number(e.target.value))}
                          className="h-1.5 w-full cursor-pointer accent-sky-400"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={editRecutting}
                        onClick={() => void handleRecutoutEditingDress()}
                        className="flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg border border-sky-400/35 bg-sky-400/12 px-2 py-1 text-[10px] font-medium text-sky-200 hover:bg-sky-400/20 disabled:opacity-50"
                      >
                        <Eraser className="h-3 w-3" />
                        <span>{editRecutting ? (isHi ? 'हटा रहे हैं...' : 'Cutting...') : (isHi ? 'BG री-कटआउट' : 'Re-cutout BG')}</span>
                      </button>
                    </div>

                    <div className="grid gap-3 sm:col-span-9 sm:grid-cols-2">
                      <label className="flex flex-col gap-1 text-xs text-slate-300">
                        <span>{isHi ? 'नाम (हिंदी)' : 'Hindi Label'}</span>
                        <input
                          type="text"
                          value={editLabelHi}
                          onChange={(e) => setEditLabelHi(e.target.value)}
                          className="rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-slate-300">
                        <span>{isHi ? 'नाम (English)' : 'English Label'}</span>
                        <input
                          type="text"
                          value={editLabelEn}
                          onChange={(e) => setEditLabelEn(e.target.value)}
                          className="rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                        />
                      </label>
                      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as 'western' | 'traditional')}
                          className="rounded-lg border border-white/15 bg-[#070e1d] px-2.5 py-1.5 text-xs text-white focus:outline-none"
                        >
                          <option value="western">{isHi ? 'वेस्टर्न (Western)' : 'Western'}</option>
                          <option value="traditional">{isHi ? 'ट्रेडिशनल (Traditional)' : 'Traditional'}</option>
                        </select>
                        <label className="flex items-center gap-1.5 text-xs text-slate-300">
                          <span>{isHi ? 'रंग:' : 'Accent:'}</span>
                          <input
                            type="color"
                            value={editAccentHex}
                            onChange={(e) => setEditAccentHex(e.target.value)}
                            className="h-6 w-8 cursor-pointer rounded border border-white/20 bg-transparent"
                          />
                        </label>
                        {editPreviewImg !== orig.imageDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditPreviewImg(orig.imageDataUrl);
                              setEditHasCutout(Boolean(orig.hasCutout));
                            }}
                            className="cursor-pointer rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
                          >
                            {isHi ? 'मूल इमेज' : 'Revert Image'}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center justify-end gap-2 sm:col-span-2">
                        <button
                          type="button"
                          onClick={closeDressEditor}
                          className="cursor-pointer rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                        >
                          {isHi ? 'रद्द करें' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={editSaving}
                          onClick={() => void handleSaveDressEdits()}
                          className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-[#02050c] disabled:opacity-50"
                          style={{ backgroundColor: theme.accent }}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{editSaving ? (isHi ? 'सेव हो रहा है...' : 'Saving...') : (isHi ? 'बदलाव सेव करें' : 'Save Changes')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Interactive Before / After Clothes Swap Split-Slider */}
      <div className="rounded-2xl border border-white/12 bg-[#070e1d]/85 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <MoveHorizontal className="h-4 w-4" style={{ color: theme.accent }} />
              <span>{isHi ? 'लाइव क्लॉथ्स स्वैप प्रीव्यू (Before / After)' : 'Live Clothes Swap Compare (Before / After)'}</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              {isHi ? 'स्लाइडर खींचकर पुरानी और नई ड्रेस की तुलना करें और एक क्लिक में स्वैप करें।' : 'Drag the divider to compare active vs target outfit, then swap onto live stage.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isScanning}
              onClick={handleRunScanSwap}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white hover:border-white/40 disabled:opacity-50"
            >
              <ScanLine className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              <span>{isHi ? 'ऑटो स्कैन स्वैप' : 'Auto Scan'}</span>
            </button>
            <button
              type="button"
              onClick={handleApplyToStage}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-[#02050c]"
              style={{ backgroundColor: theme.accent }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{isHi ? 'लाइव स्टेज पर स्वैप करें' : 'Swap onto Live Stage'}</span>
            </button>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Split viewport */}
          <div className="lg:col-span-5">
            <div className="relative mx-auto aspect-[3/4] max-w-[300px] overflow-hidden rounded-2xl border border-white/20 bg-[#02050c]">
              {/* Before (current active) */}
              <img
                src={beforeImage}
                alt="Before outfit"
                className="absolute inset-0 h-full w-full object-contain"
              />
              {/* After (target outfit clipped) */}
              {selectedTarget && (
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                >
                  <img
                    src={selectedTarget.imagePath}
                    alt={selectedTarget.label}
                    className="h-full w-full object-contain"
                    style={{ filter: swapFilter }}
                  />
                </div>
              )}
              {/* Divider line */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-0.5"
                style={{
                  left: `${splitPos}%`,
                  backgroundColor: theme.accent,
                  boxShadow: `0 0 12px ${theme.accent}`,
                }}
              />
              <span className="absolute left-2 top-2 rounded bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
                {isHi ? 'नई ड्रेस' : 'After'}
              </span>
              <span className="absolute right-2 top-2 rounded bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                {isHi ? 'वर्तमान' : 'Before'}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={splitPos}
                aria-label="Swap comparison slider"
                onChange={(e) => setSplitPos(Number(e.target.value))}
                className="absolute inset-x-3 bottom-3 cursor-pointer accent-sky-400"
              />
            </div>
          </div>

          {/* Target picker + fine tuning */}
          <div className="space-y-4 lg:col-span-7">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-300">
                {isHi ? 'स्वैप के लिए टारगेट ड्रेस चुनें' : 'Select Target Outfit to Swap'}
              </p>
              <div className="grid max-h-48 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
                {allChoices.map((choice) => {
                  const key = `${choice.kind}:${choice.id}`;
                  const active = key === targetKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTargetKey(key)}
                      className={`cursor-pointer overflow-hidden rounded-lg border text-left ${
                        active ? 'border-white/70 bg-white/12' : 'border-white/10 bg-black/30 hover:border-white/30'
                      }`}
                      style={active ? { borderColor: choice.accentHex } : undefined}
                    >
                      <div className="aspect-[3/4] w-full bg-[#02050c]">
                        <img src={choice.imagePath} alt={choice.label} className="h-full w-full object-contain" />
                      </div>
                      <p className="truncate px-1 py-0.5 text-[9px] text-white">{choice.label}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span>{isHi ? 'रंग (Hue)' : 'Swap Hue'}</span>
                  <span className="font-mono text-slate-400">{swapHue}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={swapHue}
                  onChange={(e) => setSwapHue(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-sky-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span>{isHi ? 'गहराई (Saturation)' : 'Saturation'}</span>
                  <span className="font-mono text-slate-400">{swapSat}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={swapSat}
                  onChange={(e) => setSwapSat(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-sky-400"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400 mr-1">{isHi ? 'फ़िनिश:' : 'Finish:'}</span>
              {FABRIC_FINISHES.map((fin) => (
                <button
                  key={fin.id}
                  type="button"
                  onClick={() => setSwapFinish(fin.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs ${
                    swapFinish === fin.id
                      ? 'border-white/50 bg-white/15 text-white'
                      : 'border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {isHi ? fin.labelHi : fin.labelEn}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
