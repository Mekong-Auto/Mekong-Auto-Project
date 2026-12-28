import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { cn } from '../../lib/cn';
import { Logo } from './Logo';
import {
  getHeroPreloadState,
  preloadCamryHeroAsset,
  subscribeHeroLoadState,
} from '../home/camryHeroRig';

let hasSiteRevealedOnce = false;

/**
 * Full-site luxury brand intro curtain:
 * Preloads fonts + the full-resolution Toyota Camry XV80 3D scene before unveiling the page,
 * ensuring the visitor enters straight into a fully-rendered, zero-pop-in experience.
 */
export function SitePreloader() {
  const { pathname } = useLocation();
  const isHomeEntry = pathname === '/' || pathname === '/customer';

  const [visible, setVisible] = useState(!hasSiteRevealedOnce);
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(() => getHeroPreloadState().progress);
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

    // Fail-open safety guard so a slow network can never lock the user out forever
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

  // Smoothly interpolate visual progress bar for calm, high-craft feedback
  useEffect(() => {
    if (!visible) return;
    const target = isHomeEntry
      ? heroState.sceneReady && fontsReady
        ? 100
        : Math.min(96, Math.max(8, heroState.progress))
      : heroState.assetLoaded && fontsReady
        ? 100
        : Math.min(96, Math.max(12, heroState.progress));

    let rafId = 0;
    const tick = () => {
      setProgress((curr) => {
        const diff = target - curr;
        if (Math.abs(diff) < 0.6) return target;
        return curr + diff * 0.16;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [visible, heroState, fontsReady, isHomeEntry]);

  // Lock page scrolling until the curtain lifts cleanly
  useEffect(() => {
    if (!visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [visible]);

  // Lift curtain smoothly once 100% ready
  const allReady = isHomeEntry
    ? (heroState.sceneReady || heroState.failed) && fontsReady
    : (heroState.assetLoaded || heroState.failed) && fontsReady;

  useEffect(() => {
    if (!visible || !allReady || exiting) return;
    const holdTimer = window.setTimeout(() => {
      setExiting(true);
      hasSiteRevealedOnce = true;
    }, 220);
    return () => window.clearTimeout(holdTimer);
  }, [visible, allReady, exiting]);

  useEffect(() => {
    if (!exiting) return;
    const unmountTimer = window.setTimeout(() => {
      setVisible(false);
    }, 760);
    return () => window.clearTimeout(unmountTimer);
  }, [exiting]);

  if (!visible) return null;

  const pct = Math.min(100, Math.round(progress));
  const statusLabel =
    pct < 45
      ? 'Đang khởi tạo không gian showroom 3D...'
      : pct < 90
        ? 'Đang tải chi tiết nguyên bản xe trưng bày...'
        : pct < 100
          ? 'Đang hoàn thiện ánh sáng & khung hình...'
          : 'Sẵn sàng trải nghiệm';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Đang tải trang Mekong Auto"
      className={cn(
        'fixed inset-0 z-[100] flex flex-col items-center justify-center bg-ink px-6 text-white transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
        exiting ? 'pointer-events-none -translate-y-4 opacity-0' : 'translate-y-0 opacity-100',
      )}
    >
      {/* Subtle Cobalt Studio Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(50% 45% at 50% 48%, rgba(36, 85, 235, 0.22) 0%, rgba(10, 12, 16, 0) 72%)',
        }}
      />

      <div className="relative z-10 flex w-full max-w-[340px] flex-col items-center text-center">
        <Logo mono className="h-10 sm:h-11" />

        <p className="mt-4 text-[10.5px] font-bold tracking-[0.26em] text-white/50 uppercase">
          Mekong Auto · Đại lý 3S Đồng Nai
        </p>

        {/* Hairline Compositor-Only Progress Track */}
        <div className="mt-8 h-[2px] w-full overflow-hidden rounded-full bg-white/12">
          <div
            className="h-full w-full origin-left bg-brand-500 will-change-transform"
            style={{ transform: `scaleX(${(pct / 100).toFixed(4)})` }}
          />
        </div>

        <div className="mt-3 flex w-full items-center justify-between text-[11.5px] font-semibold">
          <span className="text-white/55">{statusLabel}</span>
          <span className="font-bold text-white tabular-nums">{pct}%</span>
        </div>
      </div>
    </div>
  );
}
