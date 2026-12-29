import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cn } from '../../lib/cn';
import {
  isSitePreloaderRevealed,
  notifySitePreloaderRevealed,
} from '../../lib/sitePreloaderState';
import {
  getHeroPreloadState,
  preloadCamryHeroAsset,
  subscribeHeroLoadState,
  warmCamryHeroController,
} from '../home/camryHeroRig';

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
 * Bespoke Mekong Auto Logo Preloader (60fps Zero-React-Rerender Edition):
 * - Toàn bộ tiến trình sáng logo, phản chiếu sàn và đường chân trời được cập nhật trực tiếp qua DOM ref
 *   (0 lần re-render React trong suốt quá trình tải) + hoàn toàn bỏ filter `blur-3xl` đắt GPU.
 * - Luôn tải và dựng sẵn xe 3D trang chủ vào pool ấm trên mọi route để quay về Trang chủ tức thì.
 */
export function SitePreloader() {
  const [visible, setVisible] = useState(!isSitePreloaderRevealed());
  const [ignited, setIgnited] = useState(false);
  const [exiting, setExiting] = useState(false);

  const seamRef = useRef<HTMLDivElement>(null);
  const logoFillRef = useRef<HTMLImageElement>(null);
  const reflectionRef = useRef<HTMLImageElement>(null);

  const targetProgressRef = useRef(Math.max(12, getHeroPreloadState().progress));
  const currentProgressRef = useRef(Math.max(8, getHeroPreloadState().progress));
  const allReadyRef = useRef(false);
  const ignitedTriggeredRef = useRef(false);

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;
    let fontsReady = false;
    let heroState = getHeroPreloadState();
    let softRevealUnlocked = false;
    let rafId = 0;
    let hardIgniteTimer = 0;

    const paintProgress = (value: number) => {
      const fill = Math.min(100, Math.max(8, value));
      const insetStr = `inset(0 ${(100 - fill).toFixed(2)}% 0 0)`;
      if (seamRef.current) {
        seamRef.current.style.transform = `scaleX(${(fill / 100).toFixed(4)})`;
      }
      if (logoFillRef.current) {
        logoFillRef.current.style.clipPath = insetStr;
      }
      if (reflectionRef.current) {
        reflectionRef.current.style.clipPath = insetStr;
      }
    };

    const igniteNow = () => {
      if (cancelled || ignitedTriggeredRef.current) return;
      ignitedTriggeredRef.current = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(hardIgniteTimer);
      currentProgressRef.current = 100;
      paintProgress(100);
      setIgnited(true);
    };

    const syncTarget = () => {
      const heroDone = heroState.sceneReady || heroState.failed;
      const ready = (heroDone || softRevealUnlocked) && fontsReady;
      allReadyRef.current = ready;
      targetProgressRef.current = ready ? 100 : Math.min(92, Math.max(14, heroState.progress));
    };

    syncTarget();

    // Bắt đầu tải & dựng sẵn xe 3D trang chủ sau 1 frame để trình duyệt vẽ màn loading mượt ngay tức thì
    const kickTimer = window.setTimeout(() => {
      if (cancelled) return;
      void preloadCamryHeroAsset().catch(() => {});
      warmCamryHeroController();
    }, 32);

    const unsub = subscribeHeroLoadState((s) => {
      if (cancelled) return;
      heroState = s;
      syncTarget();
    });

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (cancelled) return;
        fontsReady = true;
        syncTarget();
      });
    } else {
      fontsReady = true;
      syncTarget();
    }

    // Không bao giờ khóa khách quá 2,4s trên mạng chậm hoặc GPU yếu đang biên dịch shader:
    // mở màn mượt với ảnh Camry HD trong khi mô hình 3D tiếp tục hoàn tất âm thầm và crossfade mượt vào!
    const softRevealTimer = window.setTimeout(() => {
      if (cancelled) return;
      softRevealUnlocked = true;
      syncTarget();
      // Nếu rAF đang bị GPU bận kéo tụt FPS, vẫn chốt mở màn ngay sau 450ms (tối đa ~2.85s)
      hardIgniteTimer = window.setTimeout(() => {
        if (!cancelled && allReadyRef.current) {
          igniteNow();
        }
      }, 450);
    }, 2400);

    // Fail-open safety guard tuyệt đối nếu Google Fonts phản hồi chậm
    const safetyTimer = window.setTimeout(() => {
      if (cancelled) return;
      fontsReady = true;
      softRevealUnlocked = true;
      syncTarget();
      igniteNow();
    }, 3800);

    // Vòng lặp rAF thuần DOM (0 React setState/giây) -> mượt 60fps ngay cả khi đang giải mã GLB
    let lastTs = performance.now();

    paintProgress(currentProgressRef.current);

    const tick = (now: number) => {
      if (cancelled) return;
      const rawDt = Math.max(0.004, (now - lastTs) / 1000);
      const dt = allReadyRef.current ? Math.min(0.5, rawDt) : Math.min(0.05, rawDt);
      lastTs = now;

      const target = targetProgressRef.current;
      const curr = currentProgressRef.current;
      const rate = allReadyRef.current ? 14.0 : 4.2;
      const next =
        Math.abs(target - curr) < 0.25 ? target : curr + (target - curr) * (1 - Math.exp(-rate * dt));

      currentProgressRef.current = next;
      paintProgress(next);

      if (allReadyRef.current && next >= 99.0 && !ignitedTriggeredRef.current) {
        igniteNow();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.clearTimeout(kickTimer);
      window.clearTimeout(softRevealTimer);
      window.clearTimeout(hardIgniteTimer);
      window.clearTimeout(safetyTimer);
      cancelAnimationFrame(rafId);
      unsub();
    };
  }, [visible]);

  // Lock body scroll cleanly until split curtains start opening
  useEffect(() => {
    if (!visible || exiting) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [visible, exiting]);

  // Brief crystalline logo flash at full illumination, then theatrical top/bottom shutter split!
  useEffect(() => {
    if (!visible || !ignited || exiting) return;
    const splitTimer = window.setTimeout(() => {
      setExiting(true);
      notifySitePreloaderRevealed();
    }, 240);
    return () => window.clearTimeout(splitTimer);
  }, [visible, ignited, exiting]);

  useEffect(() => {
    if (!exiting) return;
    const unmountTimer = window.setTimeout(() => {
      setVisible(false);
    }, 900);
    return () => window.clearTimeout(unmountTimer);
  }, [exiting]);

  if (!visible) return null;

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
          'absolute inset-x-0 top-0 h-1/2 overflow-hidden bg-[#06080c] transition-transform duration-[860ms] ease-[cubic-bezier(0.76,0,0.24,1)] will-change-transform motion-reduce:transition-opacity',
          exiting ? '-translate-y-full motion-reduce:translate-y-0 motion-reduce:opacity-0' : 'translate-y-0',
        )}
      >
        {/* Pure radial-gradient halo (0px CSS blur pass -> mượt hoàn toàn trên compositor) */}
        <div
          className="preloader-halo-breathe absolute top-full left-1/2 h-[420px] w-[720px] rounded-full"
          style={{
            background:
              'radial-gradient(50% 50% at 50% 50%, rgba(59,109,246,0.22) 0%, rgba(36,85,235,0.08) 44%, rgba(6,8,12,0) 74%)',
          }}
        />
      </div>

      {/* BOTTOM ARCHITECTURAL SHUTTER CURTAIN */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-x-0 bottom-0 h-1/2 overflow-hidden bg-[#06080c] transition-transform duration-[860ms] ease-[cubic-bezier(0.76,0,0.24,1)] will-change-transform motion-reduce:transition-opacity',
          exiting ? 'translate-y-full motion-reduce:translate-y-0 motion-reduce:opacity-0' : 'translate-y-0',
        )}
      >
        <div
          className="preloader-halo-breathe absolute top-0 left-1/2 h-[320px] w-[640px] rounded-full"
          style={{
            background:
              'radial-gradient(50% 50% at 50% 50%, rgba(59,109,246,0.14) 0%, rgba(6,8,12,0) 70%)',
          }}
        />

        {/* Glossy obsidian showroom floor reflection of the Mekong Auto logo */}
        <div className="flex justify-center pt-5 sm:pt-6">
          <div className="relative aspect-[900/222] w-[228px] -scale-y-100 opacity-[0.13] sm:w-[296px]">
            <img
              ref={reflectionRef}
              src={LOGO_URL}
              alt=""
              crossOrigin="anonymous"
              loading="eager"
              decoding="sync"
              draggable={false}
              className="size-full object-contain brightness-0 invert"
              style={{
                clipPath: 'inset(0 92% 0 0)',
                maskImage: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 76%)',
                WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 76%)',
              }}
            />
          </div>
        </div>
      </div>

      {/* RAZOR-THIN LUMINOUS HORIZON SPLIT SEAM (GPU scaleX driven directly by ref) */}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-1/2 z-10 h-px -translate-y-1/2 transition-opacity duration-300',
          exiting ? 'opacity-0' : 'opacity-100',
        )}
      >
        <div
          ref={seamRef}
          className="mx-auto h-full w-full origin-center will-change-transform"
          style={{
            transform: 'scaleX(0.08)',
            background: ignited
              ? 'linear-gradient(90deg, transparent 0%, rgba(96,145,250,0.75) 22%, rgba(255,255,255,0.98) 50%, rgba(96,145,250,0.75) 78%, transparent 100%)'
              : 'linear-gradient(90deg, transparent 0%, rgba(59,109,246,0.22) 26%, rgba(147,183,253,0.58) 50%, rgba(59,109,246,0.22) 74%, transparent 100%)',
          }}
        />
      </div>

      {/* CENTERPIECE: MEKONG AUTO LOGO ILLUMINATION & LIQUID CHROME SHEEN */}
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 bottom-1/2 z-20 flex flex-col items-center justify-end overflow-hidden pb-5 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:pb-6',
          exiting ? '-translate-y-7 scale-[1.03] opacity-0' : 'translate-y-0 scale-100 opacity-100',
        )}
      >
        {/* Whisper-thin rising orbital light arc */}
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
            'relative aspect-[900/222] w-[228px] transition-transform duration-500 sm:w-[296px]',
            ignited && 'scale-[1.025]',
          )}
        >
          {/* Layer 1: Quiet dark-chrome ghost outline */}
          <img
            src={LOGO_URL}
            alt="Mekong Auto"
            crossOrigin="anonymous"
            loading="eager"
            decoding="sync"
            draggable={false}
            className="absolute inset-0 size-full object-contain brightness-0 invert opacity-[0.18]"
          />

          {/* Layer 2: Progressive luminous white logo awakening left to right via direct ref */}
          <img
            ref={logoFillRef}
            src={LOGO_URL}
            alt=""
            aria-hidden="true"
            crossOrigin="anonymous"
            loading="eager"
            decoding="sync"
            draggable={false}
            className="absolute inset-0 size-full object-contain brightness-0 invert"
            style={{
              clipPath: 'inset(0 92% 0 0)',
            }}
          />

          {/* Layer 3: Liquid chrome-cobalt light beam gliding strictly inside logo silhouette */}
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

      {/* Quiet minimal brand signature far below the reflection */}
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
