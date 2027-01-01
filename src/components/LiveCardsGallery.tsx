import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Eye,
  Film,
  Gift,
  Heart,
  Home,
  Link2,
  Loader2,
  LogIn,
  MailOpen,
  MessageSquareHeart,
  QrCode,
  Search,
  Send,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  addCardReplyInCloud,
  deleteCardReplyFromCloud,
  fetchCardReactionsFromCloud,
  fetchCardRepliesFromCloud,
  toggleCardReactionInCloud,
} from '../services/cloudSync';
import {
  CARD_REACTIONS,
  DEFAULT_ADMIN_CONTROLS,
  getDressById,
  getStageBackgroundById,
  GREETING_AUDIENCE_META,
  HOLO_THEMES,
  type AdminControlConfig,
  type CardReactionItem,
  type CardReactionType,
  type CardReplyItem,
  type GreetingAudience,
  type HoloThemeId,
  type Language,
  type LiveGreetingCard,
  type TrackId,
} from '../types';
import { exportGreetingVideoReel, isVideoReelSupported } from '../utils/videoReelExport';
import { QrShareModal } from './QrShareModal';

type LiveFilterTab = 'all' | GreetingAudience | 'featured';

interface LiveCardsGalleryProps {
  cards: LiveGreetingCard[];
  lang: Language;
  accentColor: string;
  year?: number;
  trackId?: TrackId;
  adminControls?: AdminControlConfig;
  cloudUser?: User | null;
  isAdminSession?: boolean;
  onCloudSignIn?: () => Promise<void> | void;
  onSelectCard: (card: LiveGreetingCard) => void;
  onOpenCardAsGift?: (card: LiveGreetingCard) => void;
}

const LOCAL_REACTIONS_STORAGE_KEY = 'wishme_local_card_reactions_v1';

function readLocalReactions(): Record<string, CardReactionType> {
  try {
    const raw = window.localStorage.getItem(LOCAL_REACTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, CardReactionType> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === 'heart' || v === 'sparkle' || v === 'champagne' || v === 'blessing') {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeLocalReactions(map: Record<string, CardReactionType>) {
  try {
    window.localStorage.setItem(LOCAL_REACTIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues
  }
}

function inferAudience(c: LiveGreetingCard): GreetingAudience {
  if (c.category && c.category in GREETING_AUDIENCE_META) {
    return c.category;
  }
  const text = `${c.id} ${c.recipient} ${c.message}`.toLowerCase();
  if (text.includes('love') || text.includes('special') || text.includes('प्रेम') || text.includes('मुस्कान')) {
    return 'love';
  }
  if (text.includes('friend') || text.includes('दोस्त') || text.includes('यार')) {
    return 'friends';
  }
  if (text.includes('relative') || text.includes('cousin') || text.includes('रिश्तेदार') || text.includes('आशीर्वाद')) {
    return 'relatives';
  }
  return 'family';
}

function buildShareUrl(c: LiveGreetingCard, gift = true): string {
  const params = new URLSearchParams();
  if (c.recipient.trim()) params.set('to', c.recipient.trim());
  if (c.sender.trim()) params.set('from', c.sender.trim());
  if (c.message.trim()) params.set('msg', c.message.trim());
  params.set('theme', c.theme);
  params.set('bg', c.backgroundId);
  params.set('lang', c.lang);
  params.set('dress', c.dressId);
  params.set('gift', gift ? '1' : '0');
  return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
}

function reactionIconFor(kind: CardReactionType) {
  if (kind === 'heart') return Heart;
  if (kind === 'sparkle') return Sparkles;
  if (kind === 'champagne') return Star;
  return Sun;
}

export function LiveCardsGallery({
  cards,
  lang,
  accentColor,
  year = 2027,
  trackId = 'midnight',
  adminControls = DEFAULT_ADMIN_CONTROLS,
  cloudUser = null,
  isAdminSession = false,
  onCloudSignIn,
  onSelectCard,
  onOpenCardAsGift,
}: LiveCardsGalleryProps) {
  const isHi = lang === 'hi';
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filterTab, setFilterTab] = useState<LiveFilterTab>('all');
  const [themeFilter, setThemeFilter] = useState<HoloThemeId | 'all'>('all');
  const [langFilter, setLangFilter] = useState<'all' | 'hi' | 'en'>('all');
  const [reelCardId, setReelCardId] = useState<string | null>(null);
  const [reelPct, setReelPct] = useState(0);
  const [reelDoneId, setReelDoneId] = useState<string | null>(null);
  const [reelError, setReelError] = useState<string | null>(null);

  const [previewCard, setPreviewCard] = useState<LiveGreetingCard | null>(null);
  const [envelopeOpened, setEnvelopeOpened] = useState(false);
  const [qrCard, setQrCard] = useState<LiveGreetingCard | null>(null);

  // Cloud-synced reactions & signed wish replies state
  const [cloudReactions, setCloudReactions] = useState<CardReactionItem[]>([]);
  const [cloudReplies, setCloudReplies] = useState<CardReplyItem[]>([]);
  const [localReactions, setLocalReactions] = useState<Record<string, CardReactionType>>(() =>
    typeof window !== 'undefined' ? readLocalReactions() : {}
  );
  const [reactBusyKey, setReactBusyKey] = useState<string | null>(null);
  const [socialNotice, setSocialNotice] = useState<string | null>(null);

  // Reply composer state
  const [replyAuthor, setReplyAuthor] = useState('');
  const [replyRelation, setReplyRelation] = useState<'Family' | 'Friend' | 'Love' | 'Relative'>('Family');
  const [replyMessage, setReplyMessage] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [deletingReplyId, setDeletingReplyId] = useState<string | null>(null);

  const canExportReel = isVideoReelSupported();
  const isVerifiedUser = Boolean(cloudUser && cloudUser.emailVerified);

  // Keep reply author conveniently seeded from signed-in Google profile if empty
  useEffect(() => {
    if (cloudUser?.displayName && !replyAuthor.trim()) {
      setReplyAuthor(cloudUser.displayName.slice(0, 48));
    }
  }, [cloudUser?.displayName, replyAuthor]);

  // One-time bounded fetch for gallery reaction & wish reply summaries
  useEffect(() => {
    let active = true;
    Promise.all([fetchCardReactionsFromCloud(), fetchCardRepliesFromCloud()])
      .then(([reactions, replies]) => {
        if (!active) return;
        setCloudReactions(reactions);
        setCloudReplies(replies);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [cloudUser?.uid]);

  // Refresh specific card thread cleanly when previewing a virtual card
  useEffect(() => {
    if (!previewCard) return;
    let active = true;
    const targetCardId = previewCard.id;
    Promise.all([
      fetchCardReactionsFromCloud(targetCardId),
      fetchCardRepliesFromCloud(targetCardId),
    ])
      .then(([cardReacts, cardReps]) => {
        if (!active) return;
        setCloudReactions((prev) => [
          ...prev.filter((r) => r.cardId !== targetCardId),
          ...cardReacts,
        ]);
        setCloudReplies((prev) => [
          ...prev.filter((r) => r.cardId !== targetCardId),
          ...cardReps,
        ]);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [previewCard?.id]);

  // Derived per-card reaction counts + current user's active reaction + signed replies list
  const reactionsByCard = useMemo(() => {
    const map = new Map<
      string,
      {
        total: number;
        counts: Record<CardReactionType, number>;
        myReaction: CardReactionType | null;
      }
    >();

    const ensure = (cid: string) => {
      let entry = map.get(cid);
      if (!entry) {
        entry = {
          total: 0,
          counts: { heart: 0, sparkle: 0, champagne: 0, blessing: 0 },
          myReaction: null,
        };
        map.set(cid, entry);
      }
      return entry;
    };

    for (const r of cloudReactions) {
      const entry = ensure(r.cardId);
      entry.counts[r.reaction] += 1;
      entry.total += 1;
      if (cloudUser && r.ownerId === cloudUser.uid) {
        entry.myReaction = r.reaction;
      }
    }

    // Include local guest reactions only when not already backed by a signed-in Firestore record
    if (!isVerifiedUser) {
      for (const [cid, kind] of Object.entries(localReactions)) {
        const entry = ensure(cid);
        entry.counts[kind] += 1;
        entry.total += 1;
        entry.myReaction = kind;
      }
    }

    return map;
  }, [cloudReactions, cloudUser, isVerifiedUser, localReactions]);

  const repliesByCard = useMemo(() => {
    const map = new Map<string, CardReplyItem[]>();
    for (const rep of cloudReplies) {
      const list = map.get(rep.cardId) ?? [];
      list.push(rep);
      map.set(rep.cardId, list);
    }
    return map;
  }, [cloudReplies]);

  const handleToggleReaction = useCallback(
    async (cardId: string, reaction: CardReactionType) => {
      setSocialNotice(null);
      if (!isVerifiedUser) {
        setLocalReactions((prev) => {
          const next = { ...prev };
          if (next[cardId] === reaction) {
            delete next[cardId];
          } else {
            next[cardId] = reaction;
          }
          writeLocalReactions(next);
          return next;
        });
        setSocialNotice(
          isHi
            ? 'आपकी प्रतिक्रिया इस डिवाइस पर सहेजी गई — सबके साथ साझा करने के लिए Google से साइन इन करें।'
            : 'Saved on this device — sign in with Google to share your reaction publicly.'
        );
        return;
      }

      const busyKey = `${cardId}:${reaction}`;
      setReactBusyKey(busyKey);
      try {
        const res = await toggleCardReactionInCloud(cardId, reaction);
        setCloudReactions((prev) => {
          const without = prev.filter((item) => item.id !== res.docId);
          return res.item ? [...without, res.item] : without;
        });
      } catch {
        setSocialNotice(
          isHi
            ? 'प्रतिक्रिया सेव नहीं हो सकी। कृपया पुनः प्रयास करें।'
            : 'Could not sync reaction right now. Please try again.'
        );
      } finally {
        setReactBusyKey(null);
      }
    },
    [isHi, isVerifiedUser]
  );

  const handlePostSignedReply = useCallback(
    async (e: React.FormEvent, cardId: string) => {
      e.preventDefault();
      setSocialNotice(null);
      if (!isVerifiedUser) {
        if (onCloudSignIn) {
          await onCloudSignIn();
        }
        return;
      }
      const author = replyAuthor.trim() || cloudUser?.displayName || '';
      const msg = replyMessage.trim();
      if (!author || !msg) {
        setSocialNotice(
          isHi ? 'कृपया अपना नाम और शुभकामना संदेश लिखें।' : 'Please enter your name and wish message.'
        );
        return;
      }

      setReplyBusy(true);
      try {
        const created = await addCardReplyInCloud(cardId, {
          authorName: author,
          relation: replyRelation,
          message: msg,
        });
        setCloudReplies((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
        setReplyMessage('');
      } catch {
        setSocialNotice(
          isHi ? 'संदेश पोस्ट नहीं हो सका।' : 'Could not post wish reply right now.'
        );
      } finally {
        setReplyBusy(false);
      }
    },
    [cloudUser?.displayName, isHi, isVerifiedUser, onCloudSignIn, replyAuthor, replyMessage, replyRelation]
  );

  const handleDeleteReply = useCallback(
    async (replyId: string) => {
      setDeletingReplyId(replyId);
      try {
        await deleteCardReplyFromCloud(replyId);
        setCloudReplies((prev) => prev.filter((r) => r.id !== replyId));
      } catch {
        setSocialNotice(isHi ? 'संदेश हटाया नहीं जा सका।' : 'Could not remove reply.');
      } finally {
        setDeletingReplyId(null);
      }
    },
    [isHi]
  );

  const audienceCounts = useMemo(() => {
    const counts: Record<GreetingAudience, number> = {
      love: 0,
      family: 0,
      friends: 0,
      relatives: 0,
    };
    for (const c of cards) {
      counts[inferAudience(c)] += 1;
    }
    return counts;
  }, [cards]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...cards]
      .filter((c) => {
        const aud = inferAudience(c);
        if (filterTab === 'featured' && !c.featured) return false;
        if (
          (filterTab === 'love' ||
            filterTab === 'family' ||
            filterTab === 'friends' ||
            filterTab === 'relatives') &&
          aud !== filterTab
        ) {
          return false;
        }
        if (langFilter !== 'all' && c.lang !== langFilter) return false;
        if (themeFilter !== 'all' && c.theme !== themeFilter) return false;
        if (!q) return true;
        return (
          c.recipient.toLowerCase().includes(q) ||
          c.sender.toLowerCase().includes(q) ||
          c.message.toLowerCase().includes(q) ||
          GREETING_AUDIENCE_META[aud].labelEn.toLowerCase().includes(q) ||
          GREETING_AUDIENCE_META[aud].labelHi.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
          b.createdAt - a.createdAt
      );
  }, [cards, query, filterTab, langFilter, themeFilter]);

  if (cards.length === 0) return null;

  const handleCopyShare = async (c: LiveGreetingCard) => {
    const url = buildShareUrl(c, true);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore clipboard failures
    }
    setCopiedId(c.id);
    window.setTimeout(() => setCopiedId((cur) => (cur === c.id ? null : cur)), 1800);
  };

  const handleQuickReel = async (c: LiveGreetingCard) => {
    if (!canExportReel || reelCardId) return;
    setReelError(null);
    setReelCardId(c.id);
    setReelPct(2);
    try {
      const effectiveFormat = adminControls.lockReels ? adminControls.fixedReelFormat : 'reels';
      const effectiveDuration = adminControls.lockReels ? adminControls.fixedReelDurationSec : 4;
      const effectiveAudio = adminControls.lockReels ? adminControls.fixedReelIncludeAudio : true;
      const effectiveTrack: TrackId = adminControls.lockReels
        ? adminControls.fixedReelTrackId
        : trackId === 'custom'
          ? 'midnight'
          : trackId;

      const result = await exportGreetingVideoReel({
        card: {
          recipient: c.recipient,
          sender: c.sender,
          message: c.message,
          theme: c.theme,
          lang: c.lang,
          dress: c.dressId,
        },
        year,
        format: effectiveFormat,
        durationSec: effectiveDuration,
        includeAudio: effectiveAudio,
        trackId: effectiveTrack,
        captionStyle: 'bold-glow',
        enableZoom: true,
        sparkleBursts: true,
        onProgress: (p) => setReelPct(Math.round(p)),
      });

      const file = new File([result.blob], result.filename, {
        type: result.mimeType || 'video/webm',
      });
      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
        try {
          await nav.share({
            files: [file],
            title: `Happy New Year ${year}`,
            text: c.recipient ? `New Year reel for ${c.recipient}` : `Happy New Year ${year}`,
          });
        } catch {
          const dlUrl = URL.createObjectURL(result.blob);
          const a = document.createElement('a');
          a.href = dlUrl;
          a.download = result.filename;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
        }
      } else {
        const dlUrl = URL.createObjectURL(result.blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = result.filename;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
      }
      setReelDoneId(c.id);
      window.setTimeout(() => setReelDoneId((cur) => (cur === c.id ? null : cur)), 2200);
    } catch {
      setReelError(
        isHi ? 'इस ब्राउज़र में रील निर्यात उपलब्ध नहीं हो पाया।' : 'Could not render reel in this browser.'
      );
    } finally {
      setReelCardId(null);
      setReelPct(0);
    }
  };

  const tabItems: Array<{
    id: LiveFilterTab;
    en: string;
    hi: string;
    count: number;
    Icon: typeof Sparkles;
  }> = [
    { id: 'all', en: 'All', hi: 'सभी', count: cards.length, Icon: Sparkles },
    { id: 'love', en: 'Love', hi: 'प्रेम', count: audienceCounts.love, Icon: Heart },
    { id: 'family', en: 'Family', hi: 'परिवार', count: audienceCounts.family, Icon: Home },
    { id: 'friends', en: 'Friends', hi: 'दोस्त', count: audienceCounts.friends, Icon: Users },
    {
      id: 'relatives',
      en: 'Relatives',
      hi: 'रिश्तेदार',
      count: audienceCounts.relatives,
      Icon: Gift,
    },
    {
      id: 'featured',
      en: 'Featured',
      hi: 'फ़ीचर्ड',
      count: cards.filter((c) => c.featured).length,
      Icon: Star,
    },
  ];

  const openVirtualPreview = (c: LiveGreetingCard, openImmediately = false) => {
    setSocialNotice(null);
    setPreviewCard(c);
    setEnvelopeOpened(openImmediately);
  };

  const relationLabels: Array<{ id: 'Family' | 'Friend' | 'Love' | 'Relative'; en: string; hi: string }> = [
    { id: 'Family', en: 'Family', hi: 'परिवार' },
    { id: 'Friend', en: 'Friend', hi: 'दोस्त' },
    { id: 'Love', en: 'Love', hi: 'प्रेम' },
    { id: 'Relative', en: 'Relative', hi: 'रिश्तेदार' },
  ];

  return (
    <section
      id="live-cards"
      className="relative mx-auto w-full max-w-[1160px] scroll-mt-14 border-t border-[#f2e4c7]/12 px-4 py-12 sm:px-6 lg:px-10 lg:py-16"
    >
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.06em] text-[#e6dac3]/75">
            {isHi
              ? 'वर्चुअल ग्रीटिंग कार्ड्स · प्रेम · परिवार · दोस्त · रिश्तेदार'
              : 'Virtual Greeting Cards · Love · Family · Friends · Relatives'}
          </p>
          <h2 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-[#f7ecd5] sm:text-4xl">
            {isHi ? 'अपनों के लिए वर्चुअल ग्रीटिंग कार्ड्स' : 'Virtual Greeting Cards for Loved Ones'}
          </h2>
        </div>
        <p className="max-w-sm text-sm text-slate-300/85">
          {isHi
            ? 'कार्ड खोलें, अपनी प्रतिक्रिया दें और नए साल के शुभकामना संदेश पर हस्ताक्षर करें।'
            : 'Open virtual envelopes to react, leave signed New Year wish replies, or launch directly on stage.'}
        </p>
      </div>

      {/* Mobile-First Obsidian-Champagne Filter Dock */}
      <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-[#f2e4c7]/16 bg-[#060c1a]/82 p-3.5 backdrop-blur-lg">
        <div
          role="tablist"
          aria-label={isHi ? 'रिश्ते के अनुसार कार्ड चुनें' : 'Filter virtual cards by relationship'}
          className="flex flex-wrap items-center gap-1.5"
        >
          {tabItems.map(({ id, en, hi, count, Icon }) => {
            const active = filterTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setFilterTab(id)}
                className={`flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white/[0.12] text-[#f7ecd5]'
                    : 'border-[#f2e4c7]/12 bg-white/[0.02] text-slate-300 hover:border-[#f2e4c7]/30 hover:text-white'
                }`}
                style={active ? { borderColor: '#f2e4c7' } : undefined}
              >
                <Icon
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: active ? '#f7ecd5' : '#94a3b8' }}
                />
                <span>{isHi ? hi : en}</span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[#f2e4c7]/10 pt-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isHi ? 'नाम, रिश्ता या संदेश खोजें...' : 'Search recipient, sender, or wish...'
              }
              className="min-h-[44px] sm:min-h-[38px] w-full rounded-xl border border-[#f2e4c7]/14 bg-black/40 py-1.5 pl-8 pr-8 text-xs text-white placeholder:text-slate-500 focus:border-[#f2e4c7]/60 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value as 'all' | 'hi' | 'en')}
            aria-label={isHi ? 'भाषा चुनें' : 'Filter by language'}
            className="min-h-[44px] sm:min-h-[38px] rounded-xl border border-[#f2e4c7]/14 bg-[#060c1a] px-3 py-1.5 text-xs text-[#e6dac3] focus:outline-none"
          >
            <option value="all">{isHi ? 'सभी भाषाएँ' : 'All Languages'}</option>
            <option value="hi">हिंदी (Hindi)</option>
            <option value="en">English</option>
          </select>

          <select
            value={themeFilter}
            onChange={(e) => setThemeFilter(e.target.value as HoloThemeId | 'all')}
            aria-label={isHi ? 'थीम फ़िल्टर' : 'Filter by theme'}
            className="min-h-[44px] sm:min-h-[38px] rounded-xl border border-[#f2e4c7]/14 bg-[#060c1a] px-3 py-1.5 text-xs text-[#e6dac3] focus:outline-none"
          >
            <option value="all">{isHi ? 'सभी थीम' : 'All Themes'}</option>
            {(Object.keys(HOLO_THEMES) as HoloThemeId[]).map((tid) => (
              <option key={tid} value={tid}>
                {isHi ? HOLO_THEMES[tid].labelHi : HOLO_THEMES[tid].labelEn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {reelError && (
        <p className="mb-4 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
          {reelError}
        </p>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#f2e4c7]/20 bg-black/25 px-6 py-10 text-center">
          <p className="text-sm text-slate-300">
            {isHi ? 'इस श्रेणी में कोई वर्चुअल कार्ड नहीं मिला।' : 'No virtual greeting cards match your filter.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setFilterTab('all');
              setThemeFilter('all');
              setLangFilter('all');
            }}
            className="mt-3 min-h-[44px] cursor-pointer rounded-xl border border-[#f2e4c7]/25 px-4 py-2 text-xs font-medium text-[#f7ecd5] hover:border-[#f2e4c7]/50"
          >
            {isHi ? 'फ़िल्टर रीसेट करें' : 'Reset filters'}
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => {
            const cardTheme = HOLO_THEMES[c.theme] ?? HOLO_THEMES.sapphire;
            const cardBg = getStageBackgroundById(c.backgroundId);
            const dress = getDressById(c.dressId);
            const aud = inferAudience(c);
            const audMeta = GREETING_AUDIENCE_META[aud];
            const copied = copiedId === c.id;
            const renderingThis = reelCardId === c.id;
            const reelDone = reelDoneId === c.id;
            const reactStats = reactionsByCard.get(c.id);
            const cardReplies = repliesByCard.get(c.id) ?? [];

            return (
              <article
                key={c.id}
                className={`group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#f2e4c7]/18 transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#f2e4c7]/38 ${cardBg.animatedClass ?? ''}`}
                style={{
                  background: cardBg.cssBackground,
                  boxShadow: `0 18px 40px -24px rgba(${cardTheme.glowRgb}, 0.55)`,
                }}
              >
                <button
                  type="button"
                  onClick={() => openVirtualPreview(c, false)}
                  className="flex flex-1 cursor-pointer items-start gap-4 p-5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  <div className="h-26 w-19 shrink-0 overflow-hidden rounded-xl border border-[#f2e4c7]/20 bg-black/40">
                    <img
                      src={dress.imagePath}
                      alt={dress.labelEn}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    {/* Unboxed clean typographic metadata */}
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                      <span className="truncate font-medium text-[#f2e4c7]">
                        {isHi ? audMeta.labelHi : audMeta.labelEn}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                        {c.lang === 'hi' ? 'HI' : 'EN'}
                      </span>
                    </div>

                    <h3 className="mt-1 truncate font-display text-xl font-semibold text-white">
                      {c.recipient || (isHi ? 'नव वर्ष कार्ड' : 'New Year Card')}
                    </h3>

                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-100/90">
                      {c.message}
                    </p>

                    {c.sender && (
                      <p className="mt-2 text-[11px] font-medium" style={{ color: cardTheme.accentSoft }}>
                        — {c.sender}
                      </p>
                    )}

                    {/* Quiet unboxed recipient social line */}
                    <p className="mt-2.5 flex items-center gap-2 text-[11px] text-[#e6dac3]/80 tabular-nums">
                      <span>
                        {reactStats?.total ?? 0}{' '}
                        {isHi ? 'प्रतिक्रियाएँ' : reactStats?.total === 1 ? 'reaction' : 'reactions'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {cardReplies.length}{' '}
                        {isHi ? 'हस्ताक्षरित संदेश' : cardReplies.length === 1 ? 'signed wish' : 'signed wishes'}
                      </span>
                    </p>
                  </div>
                </button>

                <div className="flex items-center justify-between gap-2 border-t border-[#f2e4c7]/14 bg-[#050a16]/75 px-3.5 py-2 backdrop-blur-sm">
                  <button
                    type="button"
                    onClick={() => openVirtualPreview(c, true)}
                    className="flex min-h-[44px] sm:min-h-[36px] min-w-0 cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#e6dac3] transition-colors hover:text-white"
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" style={{ color: '#f2e4c7' }} />
                    <span className="truncate">{isHi ? 'खोलें व उत्तर दें' : 'Open & Sign'}</span>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {canExportReel && (
                      <button
                        type="button"
                        disabled={Boolean(reelCardId)}
                        onClick={() => void handleQuickReel(c)}
                        title={isHi ? 'वीडियो रील डाउनलोड करें' : 'Download quick video reel'}
                        className="flex min-h-[44px] sm:min-h-[34px] cursor-pointer items-center gap-1 rounded-xl border border-[#f2e4c7]/18 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-slate-100 whitespace-nowrap hover:border-[#f2e4c7]/40 disabled:opacity-50"
                      >
                        {renderingThis ? (
                          <Loader2 className="h-3 w-3 animate-spin text-sky-300" />
                        ) : reelDone ? (
                          <Check className="h-3 w-3 text-emerald-300" />
                        ) : (
                          <Film className="h-3 w-3" style={{ color: '#f2e4c7' }} />
                        )}
                        <span>
                          {renderingThis
                            ? `${reelPct}%`
                            : reelDone
                              ? isHi
                                ? 'सेव!'
                                : 'Saved'
                              : isHi
                                ? 'रील'
                                : 'Reel'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyShare(c)}
                      title={isHi ? 'शेयर लिंक कॉपी करें' : 'Copy share link'}
                      className="flex min-h-[44px] sm:min-h-[34px] cursor-pointer items-center gap-1 rounded-xl border border-[#f2e4c7]/18 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-slate-100 whitespace-nowrap hover:border-[#f2e4c7]/40"
                    >
                      {copied ? (
                        <Check className="h-3 w-3 text-emerald-300" />
                      ) : (
                        <Link2 className="h-3 w-3" />
                      )}
                      <span className="hidden sm:inline">
                        {copied ? (isHi ? 'कॉपी!' : 'Copied') : isHi ? 'शेयर' : 'Share'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectCard(c)}
                      className="flex min-h-[44px] sm:min-h-[34px] cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-[#02050c] whitespace-nowrap hover:opacity-90"
                      style={{
                        background: `linear-gradient(135deg, #f7ecd5, ${cardTheme.accentSoft || accentColor})`,
                      }}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>{isHi ? 'मंच पर' : 'Open'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Interactive Virtual Greeting Card Envelope, Reactions & Signed Wish Replies Modal */}
      {previewCard && (() => {
        const pTheme = HOLO_THEMES[previewCard.theme] ?? HOLO_THEMES.sapphire;
        const pBg = getStageBackgroundById(previewCard.backgroundId);
        const pDress = getDressById(previewCard.dressId);
        const pAud = GREETING_AUDIENCE_META[inferAudience(previewCard)];
        const cardIsHi = previewCard.lang === 'hi';
        const reactData = reactionsByCard.get(previewCard.id);
        const threadReplies = repliesByCard.get(previewCard.id) ?? [];

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/90 p-3 sm:p-4 backdrop-blur-md"
            onClick={() => setPreviewCard(null)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="virtual-card-modal-title"
          >
            <div
              className={`relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#f2e4c7]/24 p-5 sm:p-6 shadow-2xl ${pBg.animatedClass ?? ''}`}
              style={{
                background: pBg.cssBackground,
                boxShadow: `0 0 90px -24px rgba(${pTheme.glowRgb}, 0.65)`,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setPreviewCard(null)}
                aria-label={isHi ? 'बंद करें' : 'Close card preview'}
                className="absolute right-4 top-4 flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl bg-black/45 text-slate-200 hover:bg-black/70 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              {!envelopeOpened ? (
                <div className="py-6 text-center">
                  <div
                    className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border border-[#f2e4c7]/35 bg-black/40 shadow-xl"
                    style={{ boxShadow: `0 0 36px -8px rgba(${pTheme.glowRgb}, 0.75)` }}
                  >
                    <MailOpen className="h-9 w-9 text-[#f7ecd5]" />
                  </div>

                  <p className="mt-5 text-xs font-medium text-[#e6dac3]">
                    {isHi ? `${pAud.labelHi} · वर्चुअल ग्रीटिंग कार्ड` : `${pAud.labelEn} · Virtual Greeting Card`}
                  </p>

                  <h3
                    id="virtual-card-modal-title"
                    className="mt-2 font-display text-3xl font-semibold text-white sm:text-4xl"
                  >
                    {previewCard.recipient || (cardIsHi ? 'नव वर्ष की शुभकामनाएँ' : `Happy New Year ${year}`)}
                  </h3>

                  {previewCard.sender && (
                    <p className="mt-2 text-xs font-medium" style={{ color: pTheme.accentSoft }}>
                      {isHi ? `प्रेषक: ${previewCard.sender}` : `From ${previewCard.sender}`}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => setEnvelopeOpened(true)}
                    className="mx-auto mt-7 flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-[#02050c] whitespace-nowrap transition-transform hover:scale-[1.02] active:scale-[0.98]"
                    style={{
                      background: `linear-gradient(135deg, #f7ecd5, ${pTheme.accentSoft})`,
                      boxShadow: `0 0 32px -4px rgba(${pTheme.glowRgb}, 0.75)`,
                    }}
                  >
                    <MailOpen className="h-4 w-4" />
                    <span>{isHi ? 'वर्चुअल कार्ड खोलें' : 'Open Virtual Card'}</span>
                  </button>
                </div>
              ) : (
                <div className="animate-dress-reveal pt-2 text-center">
                  <div className="flex items-center justify-center gap-2 text-xs text-[#e6dac3]/90">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: '#f7ecd5' }}
                    />
                    <span>{isHi ? pAud.labelHi : pAud.labelEn}</span>
                    <span aria-hidden="true">·</span>
                    <span>{isHi ? pTheme.labelHi : pTheme.labelEn}</span>
                    <span aria-hidden="true">·</span>
                    <span>{isHi ? pBg.labelHi : pBg.labelEn}</span>
                  </div>

                  <div className="mx-auto mt-4 h-44 w-36 overflow-hidden rounded-2xl border border-[#f2e4c7]/20 bg-black/40 p-2">
                    <img
                      src={pDress.imagePath}
                      alt={pDress.labelEn}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain"
                    />
                  </div>

                  <h3
                    id="virtual-card-modal-title"
                    className="mt-4 font-display text-3xl font-semibold text-white"
                  >
                    {previewCard.recipient || (cardIsHi ? `नव वर्ष ${year}` : `Happy New Year ${year}`)}
                  </h3>

                  <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-100/95">
                    “{previewCard.message}”
                  </p>

                  {previewCard.sender && (
                    <p className="mt-3 text-xs font-semibold text-[#f7ecd5]">
                      {cardIsHi ? `सप्रेम, ${previewCard.sender}` : `With warm wishes, ${previewCard.sender}`}
                    </p>
                  )}

                  {/* Recipient Reactions Bar */}
                  <div className="mt-6 rounded-2xl border border-[#f2e4c7]/18 bg-[#060c1a]/82 p-3.5 text-left">
                    <div className="mb-2.5 flex items-center justify-between text-[11px] text-[#e6dac3]">
                      <span className="font-medium">
                        {isHi ? 'अपनी प्रतिक्रिया चुनें' : 'Send a Reaction'}
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {reactData?.total ?? 0}{' '}
                        {isHi ? 'कुल' : 'total'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {CARD_REACTIONS.map((item) => {
                        const Icon = reactionIconFor(item.id);
                        const count = reactData?.counts[item.id] ?? 0;
                        const active = reactData?.myReaction === item.id;
                        const busy = reactBusyKey === `${previewCard.id}:${item.id}`;

                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={Boolean(reactBusyKey)}
                            aria-pressed={active}
                            onClick={() => void handleToggleReaction(previewCard.id, item.id)}
                            className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-all active:scale-95 disabled:opacity-60 ${
                              active
                                ? 'border-[#f2e4c7]/70 bg-[#f2e4c7]/18 text-[#f7ecd5]'
                                : 'border-[#f2e4c7]/14 bg-white/[0.04] text-slate-200 hover:border-[#f2e4c7]/35'
                            }`}
                          >
                            {busy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#f7ecd5]" />
                            ) : (
                              <Icon
                                className={`h-3.5 w-3.5 shrink-0 ${active ? 'fill-current text-[#f7ecd5]' : 'text-[#e6dac3]'}`}
                              />
                            )}
                            <span>{isHi ? item.labelHi : item.labelEn}</span>
                            <span className="font-mono text-[11px] tabular-nums text-slate-400">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {!isVerifiedUser && onCloudSignIn && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#f2e4c7]/10 pt-2.5 text-[11px] text-slate-300">
                        <span>
                          {isHi
                            ? 'सभी को दिखाने के लिए Google से साइन इन करें'
                            : 'Sign in with Google to sync reactions publicly'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void onCloudSignIn()}
                          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#f2e4c7]/35 bg-[#f2e4c7]/12 px-3 py-1 text-[11px] font-semibold text-[#f7ecd5] hover:bg-[#f2e4c7]/20"
                        >
                          <LogIn className="h-3 w-3" />
                          <span>{isHi ? 'साइन इन' : 'Sign In'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Signed Wish Replies Guestbook */}
                  <div className="mt-4 rounded-2xl border border-[#f2e4c7]/18 bg-[#060c1a]/86 p-4 text-left">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <MessageSquareHeart className="h-4 w-4 text-[#f2e4c7]" />
                        <h4 className="text-xs font-semibold tracking-wide text-[#f7ecd5]">
                          {isHi ? 'हस्ताक्षरित शुभकामना उत्तर' : 'Signed Wish Replies'}
                        </h4>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        {threadReplies.length}
                      </span>
                    </div>

                    <form onSubmit={(e) => void handlePostSignedReply(e, previewCard.id)} className="space-y-2.5">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={replyAuthor}
                          onChange={(e) => setReplyAuthor(e.target.value)}
                          maxLength={48}
                          placeholder={isHi ? 'आपका नाम (हस्ताक्षर)' : 'Your signature name'}
                          className="min-h-[44px] w-full rounded-xl border border-[#f2e4c7]/16 bg-black/45 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#f2e4c7]/60 focus:outline-none"
                        />
                        <select
                          value={replyRelation}
                          onChange={(e) =>
                            setReplyRelation(e.target.value as 'Family' | 'Friend' | 'Love' | 'Relative')
                          }
                          aria-label={isHi ? 'रिश्ता चुनें' : 'Select relation'}
                          className="min-h-[44px] w-full rounded-xl border border-[#f2e4c7]/16 bg-[#050a16] px-3 py-2 text-xs text-[#e6dac3] focus:border-[#f2e4c7]/60 focus:outline-none"
                        >
                          {relationLabels.map((rel) => (
                            <option key={rel.id} value={rel.id}>
                              {isHi ? rel.hi : rel.en}
                            </option>
                          ))}
                        </select>
                      </div>

                      <textarea
                        rows={2}
                        value={replyMessage}
                        onChange={(e) => setReplyMessage(e.target.value)}
                        maxLength={240}
                        placeholder={
                          isHi
                            ? 'नए साल 2027 की हार्दिक शुभकामना लिखें...'
                            : 'Write a warm New Year reply to sign this card...'
                        }
                        className="w-full rounded-xl border border-[#f2e4c7]/16 bg-black/45 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#f2e4c7]/60 focus:outline-none"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] tabular-nums text-slate-400">
                          {replyMessage.length}/240
                        </span>

                        {isVerifiedUser ? (
                          <button
                            type="submit"
                            disabled={replyBusy}
                            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-opacity hover:opacity-95 disabled:opacity-60"
                            style={{
                              background: `linear-gradient(135deg, #f7ecd5, ${pTheme.accentSoft})`,
                            }}
                          >
                            {replyBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            <span>{isHi ? 'हस्ताक्षरित उत्तर भेजें' : 'Post Signed Reply'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void onCloudSignIn?.()}
                            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#f2e4c7]/35 bg-[#f2e4c7]/14 px-4 py-2 text-xs font-semibold text-[#f7ecd5] whitespace-nowrap hover:bg-[#f2e4c7]/22"
                          >
                            <LogIn className="h-3.5 w-3.5" />
                            <span>
                              {isHi ? 'पोस्ट करने के लिए Google लॉगिन' : 'Sign in with Google to Post'}
                            </span>
                          </button>
                        )}
                      </div>
                    </form>

                    {socialNotice && (
                      <p className="mt-2.5 text-[11px] text-[#f2e4c7]">{socialNotice}</p>
                    )}

                    {/* Chronological Signed Replies Feed */}
                    <div className="mt-4 max-h-48 space-y-2.5 overflow-y-auto pr-1">
                      {threadReplies.length === 0 ? (
                        <p className="py-2 text-center text-[11px] text-slate-400">
                          {isHi
                            ? 'इस कार्ड पर पहला शुभकामना उत्तर लिखने वाले बनें।'
                            : 'Be the first to sign a warm wish reply on this card.'}
                        </p>
                      ) : (
                        threadReplies.map((rep) => {
                          const canDelete =
                            isVerifiedUser &&
                            (rep.ownerId === cloudUser?.uid || isAdminSession);
                          return (
                            <div
                              key={rep.id}
                              className="rounded-xl border border-[#f2e4c7]/12 bg-black/35 px-3 py-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-[11px] font-medium text-[#f7ecd5]">
                                  <span>{rep.authorName}</span>
                                  {rep.relation && (
                                    <span className="font-normal text-slate-400"> · {rep.relation}</span>
                                  )}
                                </p>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <span className="font-mono text-[10px] text-slate-500">
                                    {new Date(rep.createdAt).toLocaleDateString(
                                      isHi ? 'hi-IN' : 'en-US',
                                      { month: 'short', day: 'numeric' }
                                    )}
                                  </span>
                                  {canDelete && (
                                    <button
                                      type="button"
                                      disabled={deletingReplyId === rep.id}
                                      onClick={() => void handleDeleteReply(rep.id)}
                                      aria-label={isHi ? 'उत्तर हटाएँ' : 'Delete wish reply'}
                                      className="cursor-pointer p-1 text-slate-400 hover:text-rose-300 disabled:opacity-50"
                                    >
                                      {deletingReplyId === rep.id ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Trash2 className="h-3 w-3" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-slate-200">
                                {rep.message}
                              </p>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Primary Card Launch & Share Actions */}
                  <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {onOpenCardAsGift && (
                      <button
                        type="button"
                        onClick={() => {
                          const selected = previewCard;
                          setPreviewCard(null);
                          onOpenCardAsGift(selected);
                        }}
                        className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-opacity hover:opacity-95"
                        style={{
                          background: `linear-gradient(135deg, #f7ecd5, ${pTheme.accentSoft})`,
                        }}
                      >
                        <Gift className="h-4 w-4" />
                        <span>{isHi ? 'गिफ़्ट बॉक्स में खोलें' : 'Open as Gift Box'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const selected = previewCard;
                        setPreviewCard(null);
                        onSelectCard(selected);
                      }}
                      className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#f2e4c7]/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap hover:bg-white/16"
                    >
                      <Sparkles className="h-4 w-4 text-[#f7ecd5]" />
                      <span>{isHi ? 'मंच पर खोलें' : 'Open on Stage'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyShare(previewCard)}
                      className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#f2e4c7]/18 bg-black/40 px-4 py-2 text-xs font-medium text-[#e6dac3] whitespace-nowrap hover:border-[#f2e4c7]/40 hover:text-white"
                    >
                      {copiedId === previewCard.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {copiedId === previewCard.id
                          ? isHi
                            ? 'लिंक कॉपी हुआ!'
                            : 'Link Copied!'
                          : isHi
                            ? 'शेयर लिंक कॉपी करें'
                            : 'Copy Card Link'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const selected = previewCard;
                        setPreviewCard(null);
                        setQrCard(selected);
                      }}
                      className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#f2e4c7]/18 bg-black/40 px-4 py-2 text-xs font-medium text-[#e6dac3] whitespace-nowrap hover:border-[#f2e4c7]/40 hover:text-white"
                    >
                      <QrCode className="h-3.5 w-3.5 text-[#f2e4c7]" />
                      <span>{isHi ? 'QR कार्ड बनाएँ' : 'Card QR Code'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {qrCard && (
        <QrShareModal
          url={buildShareUrl(qrCard, true)}
          theme={HOLO_THEMES[qrCard.theme] ?? HOLO_THEMES.sapphire}
          year={year}
          recipient={qrCard.recipient}
          sender={qrCard.sender}
          lang={lang}
          onClose={() => setQrCard(null)}
          onCelebrate={() => undefined}
        />
      )}
    </section>
  );
}
