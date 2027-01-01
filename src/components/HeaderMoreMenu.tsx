import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Globe,
  Languages,
  MoreHorizontal,
  Rotate3d,
  ScanLine,
  Shield,
  Zap,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { HoloTheme, Language } from '../types';

interface HeaderMoreMenuProps {
  theme: HoloTheme;
  lang: Language;
  liteMode: boolean;
  onToggleLiteMode: () => void;
  onToggleLang: () => void;
  onOpenQrScanner: () => void;
  onOpenVRStudio: () => void;
  onOpenDressGallery: () => void;
  onOpenAdmin: () => void;
}

export function HeaderMoreMenu({
  theme,
  lang,
  liteMode,
  onToggleLiteMode,
  onToggleLang,
  onOpenQrScanner,
  onOpenVRStudio,
  onOpenDressGallery,
  onOpenAdmin,
}: HeaderMoreMenuProps) {
  const [open, setOpen] = useState(false);
  const [iosTip, setIosTip] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isHi = lang === 'hi';

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const itemClass =
    'flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white';

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={isHi ? 'अन्य विकल्प' : 'More options'}
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/18 bg-white/[0.045] text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-200 hover:border-white/35 hover:bg-white/[0.09] hover:text-white"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-11 z-50 w-58 rounded-2xl border border-white/18 bg-[#050914]/96 p-2 backdrop-blur-2xl"
          style={{
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.14), 0 24px 60px -12px rgba(0,0,0,0.92), 0 0 32px -14px rgba(${theme.glowRgb}, 0.42)`,
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenQrScanner();
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2.5">
              <ScanLine className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              <span>{isHi ? 'QR कार्ड स्कैन करें' : 'Scan QR Card'}</span>
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenVRStudio();
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2.5">
              <Globe className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              <span>{isHi ? 'VR स्टूडियो (3D)' : 'VR Studio (3D)'}</span>
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenDressGallery();
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2.5">
              <Rotate3d className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
              <span>{isHi ? '3D ड्रेस गैलरी' : '3D Dress Gallery'}</span>
            </span>
          </button>

          <div className="my-1 border-t border-white/10" />

          <button
            type="button"
            role="menuitem"
            onClick={onToggleLiteMode}
            className={itemClass}
          >
            <span className="flex items-center gap-2.5">
              <Zap
                className={`h-3.5 w-3.5 ${liteMode ? 'fill-current text-amber-300' : 'text-slate-400'}`}
              />
              <span>{isHi ? 'स्पीड / लाइट मोड' : 'Lite Speed Mode'}</span>
            </span>
            <span
              className={`text-[10px] font-semibold uppercase ${
                liteMode ? 'text-amber-300' : 'text-slate-500'
              }`}
            >
              {liteMode ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={onToggleLang}
            className={itemClass}
          >
            <span className="flex items-center gap-2.5">
              <Languages className="h-3.5 w-3.5 text-slate-400" />
              <span>{isHi ? 'Switch to English' : 'हिंदी में देखें'}</span>
            </span>
          </button>

          {!isInstalled && (isInstallable || isIOS) && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                if (isInstallable) {
                  setOpen(false);
                  void install();
                } else {
                  setIosTip((v) => !v);
                }
              }}
              className={itemClass}
            >
              <span className="flex items-center gap-2.5">
                <Download className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                <span>{isHi ? 'ऐप इंस्टॉल करें' : 'Install App'}</span>
              </span>
            </button>
          )}

          {iosTip && (
            <p className="px-3 pb-2 text-[11px] leading-relaxed text-slate-400">
              {isHi
                ? 'Safari में Share → Add to Home Screen चुनें।'
                : 'In Safari, tap Share → Add to Home Screen.'}
            </p>
          )}

          <div className="my-1 border-t border-white/10" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenAdmin();
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2.5">
              <Shield className="h-3.5 w-3.5" style={{ color: theme.accentSoft }} />
              <span>{isHi ? 'एडमिन कंसोल' : 'Admin Console'}</span>
            </span>
            <span className="font-mono text-[10px] text-slate-500">⌃⇧A</span>
          </button>
        </div>
      )}
    </div>
  );
}
