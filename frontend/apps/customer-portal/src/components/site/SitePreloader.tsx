import { useEffect, useState, type CSSProperties } from 'react';
import { useLocation } from 'react-router-dom';
import { cn } from '../../lib/cn';
import {
  getHeroPreloadState,
  preloadCamryHeroAsset,
  subscribeHeroLoadState,
} from '../home/camryHeroRig';

let hasSiteRevealedOnce = false;

const LOGO_URL = '/images/brand/logo-lockup.webp';

const LOGO_MASK_STYLE: CSSProperties = {
  maskImage: `url(${LOGO_URL})`,
  WebkitMaskImage: `url(${LOGO_URL})`,
  maskSize: '100% 100%',
  WebkitMaskSize: '100% 100%',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
  maskPosition: 'center',
  WebkitMaskPosition: 'center',
};

/**
 * Bespoke Mekong Auto Logo Preloader:
 * - Zero percentage bar or numerical clutter — the real Mekong Auto logo itself illuminates
 *   organically from left to right with a liquid chrome-cobalt light sweep masked to its exact silhouette
 * - Subtle dark-floor reflection seated right along the glowing 50% horizon seam
 * - Signature Top & Bottom architectural split-shutter reveal straight into the 3D showroom
 */
export function SitePreloader() {
  const { pathname } = useLocation();
  const isHomeEntry = pathname === '/' || pathname === '/customer';

  const [visible, setVisible] = useState(!hasSiteRevealedOnce);
  const [ignited, setIgnited] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(() => Math.max(8, getHeroPreloadState().progress));
  const [fontsReady, setFontsReady] = useState(false);
  const [heroState, setHeroState] = useState(getHeroPreloadState);

  useEffect(() => {
    if (!visible) return;
    void preloadCamryHeroAsset().catch(() => {});

    let cancelled = false;
    const unsub = subscribeHeroLoadState((s) => {
      if (!cancelled) setHeroState(s);
    });

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) setFontsReady(true);
      });
    } else {
      setFontsReady(true);
    }

    // Fail-open safety guard so a slow network can never lock the visitor out
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) {
        setFontsReady(true);
        setHeroState((prev) => ({ ...prev, assetLoaded: true, sceneReady: true, progress: 100 }));
      }
    }, 15000);

    return () => {
      cancelled = true;
      unsub();
      window.clearTimeout(safetyTimer);
    };
  }, [visible]);

  const allReady = isHomeEntry
    ? (heroState.sceneReady || heroState.failed) && fontsReady
    : (heroState.assetLoaded || heroState.failed) && fontsReady;

  // Smooth organic illumination progress driving the logo light fill & horizon seam
  useEffect(() => {
    if (!visible) return;
    const target = allReady ? 100 : Math.min(92, Math.max(12, heroState.progress));

    let rafId = 0;
    const tick = () => {
      setProgress((curr) => {
        const diff = target - curr;
        if (Math.abs(diff) < 0.35) return target;
        const speed = allReady ? 0.14 : 0.085;
        return curr + diff * speed;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [visible, heroState.progress, allReady]);

  // Lock body scroll cleanly until split curtains start opening
  useEffect(() => {
    if (!visible || exiting) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [visible, exiting]);

  const reachedEnd = allReady && progress >= 99.2;

  // Brief crystalline logo flash at full illumination, then theatrical top/bottom shutter split!
  useEffect(() => {
    if (!visible || !reachedEnd || exiting) return;
    setIgnited(true);
    const splitTimer = window.setTimeout(() => {
      setExiting(true);
      hasSiteRevealedOnce = true;
    }, 280);
    return () => window.clearTimeout(splitTimer);
  }, [visible, reachedEnd, exiting]);

  useEffect(() => {
    if (!exiting) return;
    const unmountTimer = window.setTimeout(() => {
      setVisible(false);
    }, 920);
    return () => window.clearTimeout(unmountTimer);
  }, [exiting]);

  if (!visible) return null;

  const fill = Math.min(100, Math.max(8, progress));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Đang mở không gian trưng bày Mekong Auto"
      className={cn(
        'fixed inset-0 z-[100] overflow-hidden select-none',
        exiting ? 'pointer-events-none' : 'pointer-events-auto',
      )}
    >
      {/* TOP ARCHITECTURAL SHUTTER CURTAIN */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-x-0 top-0 h-1/2 overflow-hidden bg-[#06080c] transition-transform duration-[880ms] ease-[cubic-bezier(0.76,0,0.24,1)] will-change-transform motion-reduce:transition-opacity',
          exiting ? '-translate-y-full motion-reduce:translate-y-0 motion-reduce:opacity-0' : 'translate-y-0',
        )}
      >
        {/* Soft breathing cobalt studio light pooling behind the emblem */}
        <div
          className="preloader-halo-breathe absolute top-full left-1/2 h-[340px] w-[580px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(50% 50% at 50% 50%, rgba(59,109,246,0.24) 0%, rgba(36,85,235,0.08) 54%, rgba(6,8,12,0) 100%)',
          }}
        />
      </div>

      {/* BOTTOM ARCHITECTURAL SHUTTER CURTAIN */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-x-0 bottom-0 h-1/2 overflow-hidden bg-[#06080c] transition-transform duration-[880ms] ease-[cubic-bezier(0.76,0,0.24,1)] will-change-transform motion-reduce:transition-opacity',
          exiting ? 'translate-y-full motion-reduce:translate-y-0 motion-reduce:opacity-0' : 'translate-y-0',
        )}
      >
        {/* Subtle floor ambient glow */}
        <div
          className="preloader-halo-breathe absolute top-0 left-1/2 h-[260px] w-[520px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(50% 50% at 50% 50%, rgba(59,109,246,0.16) 0%, rgba(6,8,12,0) 72%)',
          }}
        />

        {/* Glossy obsidian showroom floor reflection of the Mekong Auto logo */}
        <div className="flex justify-center pt-5 sm:pt-6">
          <div className="relative aspect-[900/222] w-[228px] -scale-y-100 opacity-[0.14] blur-[1.4px] sm:w-[296px]">
            <img
              src={LOGO_URL}
              alt=""
              loading="eager"
              decoding="sync"
              draggable={false}
              className="size-full object-contain brightness-0 invert"
              style={{
                clipPath: `inset(0 ${(100 - fill).toFixed(2)}% 0 0)`,
                maskImage: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0) 78%)',
                WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0) 78%)',
              }}
            />
          </div>
        </div>
      </div>

      {/* RAZOR-THIN LUMINOUS HORIZON SPLIT SEAM (Expands smoothly with load, flares, then parts!) */}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-1/2 z-10 h-px -translate-y-1/2 transition-opacity duration-300',
          exiting ? 'opacity-0' : 'opacity-100',
        )}
      >
        <div
          className="mx-auto h-full w-full origin-center will-change-transform"
          style={{
            transform: `scaleX(${(fill / 100).toFixed(4)})`,
            background: ignited
              ? 'linear-gradient(90deg, transparent 0%, rgba(96,145,250,0.75) 22%, rgba(255,255,255,0.98) 50%, rgba(96,145,250,0.75) 78%, transparent 100%)'
              : 'linear-gradient(90deg, transparent 0%, rgba(59,109,246,0.22) 26%, rgba(147,183,253,0.58) 50%, rgba(59,109,246,0.22) 74%, transparent 100%)',
          }}
        />
      </div>

      {/* CENTERPIECE: MEKONG AUTO LOGO ILLUMINATION & LIQUID CHROME SHEEN (Clipped cleanly at 50% horizon!) */}
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 bottom-1/2 z-20 flex flex-col items-center justify-end overflow-hidden pb-5 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:pb-6',
          exiting ? '-translate-y-7 scale-[1.03] opacity-0' : 'translate-y-0 scale-100 opacity-100',
        )}
      >
        {/* Whisper-thin rising orbital light arc seated cleanly on the horizon behind the logo */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute bottom-0 left-1/2 size-[320px] -translate-x-1/2 translate-y-1/2 transition-opacity duration-500 sm:size-[420px]',
            ignited ? 'opacity-95' : 'opacity-60',
          )}
        >
          <svg viewBox="0 0 240 240" fill="none" className="preloader-ring-orbit size-full">
            <defs>
              <linearGradient id="mekong-orbit-arc" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#3b6df6" stopOpacity="0" />
                <stop offset="55%" stopColor="#93b7fd" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0.95" />
              </linearGradient>
            </defs>
            <circle cx="120" cy="120" r="108" stroke="rgba(255,255,255,0.06)" strokeWidth="0.9" />
            <circle
              cx="120"
              cy="120"
              r="108"
              stroke="url(#mekong-orbit-arc)"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeDasharray="135 545"
            />
          </svg>
        </div>

        {/* Exact Aspect-Locked Logo Container (900x222 -> 0.0px mask alignment!) */}
        <div
          className={cn(
            'relative aspect-[900/222] w-[228px] transition-all duration-500 sm:w-[296px]',
            ignited && 'scale-[1.025]',
          )}
        >
          {/* Layer 1: Quiet dark-chrome ghost outline always seated cleanly */}
          <img
            src={LOGO_URL}
            alt="Mekong Auto"
            loading="eager"
            decoding="sync"
            draggable={false}
            className="absolute inset-0 size-full object-contain brightness-0 invert opacity-[0.18]"
          />

          {/* Layer 2: Progressive luminous white logo awakening smoothly from left to right */}
          <img
            src={LOGO_URL}
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="sync"
            draggable={false}
            className="absolute inset-0 size-full object-contain brightness-0 invert"
            style={{
              clipPath: `inset(0 ${(100 - fill).toFixed(2)}% 0 0)`,
              filter: ignited
                ? 'brightness(0) invert(1) drop-shadow(0 0 18px rgba(147, 183, 253, 0.85))'
                : 'brightness(0) invert(1) drop-shadow(0 0 10px rgba(59, 109, 246, 0.42))',
              transition: 'filter 320ms ease-out',
            }}
          />

          {/* Layer 3: Liquid chrome-cobalt light beam gliding strictly inside the logo's exact silhouette */}
          <div
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden"
            style={LOGO_MASK_STYLE}
          >
            <div
              className="preloader-logo-sheen absolute -inset-y-4 left-0 w-[42%]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(96,145,250,0.45) 35%, rgba(255,255,255,0.95) 50%, rgba(96,145,250,0.45) 65%, rgba(255,255,255,0) 100%)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Quiet minimal brand signature far below the reflection (zero progress bar, zero %) */}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-9 z-20 flex justify-center transition-opacity duration-400',
          exiting ? 'opacity-0' : 'opacity-100',
        )}
      >
        <span className="text-[10px] font-semibold tracking-[0.34em] text-white/30 uppercase">
          Toyota 3S · Biên Hòa
        </span>
      </div>
    </div>
  );
}
