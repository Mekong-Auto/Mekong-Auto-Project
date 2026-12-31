import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cn } from '../../lib/cn';
import {
  isSitePreloaderRevealed,
  notifySitePreloaderRevealed,
} from '../../lib/sitePreloaderState';

const LOGO_URL = '/images/brand/logo-lockup.webp';

function isHomePathname(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.replace(/\/+$/, '') || '/';
  return p === '/' || p === '/customer';
}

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
 * Bespoke Mekong Auto Logo Preloader (nhẹ, không khóa trang chờ 3D):
 * - Chỉ hiển thị tại Trang chủ (`/` hoặc `/customer`) tối đa ~0,6s; các trang con vào thẳng 0ms.
 * - KHÔNG import tĩnh Three.js hay tải ngầm model GLB để giữ bundle khởi đầu gọn nhẹ nhất
 *   và không làm đơ máy yếu/mạng chậm; 3D trên máy cấu hình cao tự tải nền sau khi trang đã mở!
 */
export function SitePreloader() {
  const shouldShowOnBoot = !isSitePreloaderRevealed() && isHomePathname();
  const [visible, setVisible] = useState(shouldShowOnBoot);
  const [ignited, setIgnited] = useState(false);
  const [exiting, setExiting] = useState(false);

  const seamRef = useRef<HTMLDivElement>(null);
  const logoFillRef = useRef<HTMLImageElement>(null);
  const reflectionRef = useRef<HTMLImageElement>(null);

  const targetProgressRef = useRef(35);
  const currentProgressRef = useRef(18);
  const allReadyRef = useRef(false);
  const ignitedTriggeredRef = useRef(false);

  // Trên các trang con: thông báo sẵn sàng ngay 0ms, không tải ngầm 3D làm tốn băng thông người dùng.
  useEffect(() => {
    if (shouldShowOnBoot) return;
    notifySitePreloaderRevealed();
  }, [shouldShowOnBoot]);

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;
    let fontsReady = false;
    let minSweepDone = false;
    let rafId = 0;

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
      currentProgressRef.current = 100;
      paintProgress(100);
      setIgnited(true);
    };

    const syncTarget = () => {
      const ready = fontsReady && minSweepDone;
      allReadyRef.current = ready;
      targetProgressRef.current = ready ? 100 : fontsReady ? 86 : 68;
    };

    syncTarget();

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

    // Nhịp quét logo gọn trong 300ms -> mở trang tức thì không để khách phải đợi
    const minSweepTimer = window.setTimeout(() => {
      if (cancelled) return;
      minSweepDone = true;
      syncTarget();
    }, 300);

    // Chốt fail-open tuyệt đối sau 600ms kể cả khi font ngoài mạng phản hồi chậm
    const safetyTimer = window.setTimeout(() => {
      if (cancelled) return;
      fontsReady = true;
      minSweepDone = true;
      syncTarget();
      igniteNow();
    }, 600);

    let lastTs = performance.now();
    paintProgress(currentProgressRef.current);

    const tick = (now: number) => {
      if (cancelled) return;
      const rawDt = Math.max(0.004, (now - lastTs) / 1000);
      const dt = allReadyRef.current ? Math.min(0.45, rawDt) : Math.min(0.05, rawDt);
      lastTs = now;

      const target = targetProgressRef.current;
      const curr = currentProgressRef.current;
      const rate = allReadyRef.current ? 18.0 : 8.0;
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
      window.clearTimeout(minSweepTimer);
      window.clearTimeout(safetyTimer);
      cancelAnimationFrame(rafId);
    };
  }, [visible]);

  // Lock body scroll cleanly until split curtains start opening, then lock top-of-page on F5 reload
  useEffect(() => {
    if (!visible || exiting) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      if (!window.location.hash) {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        });
      }
    };
  }, [visible, exiting]);

  // Brief crystalline logo flash at full illumination, then fast shutter split
  useEffect(() => {
    if (!visible || !ignited || exiting) return;
    const splitTimer = window.setTimeout(() => {
      setExiting(true);
      notifySitePreloaderRevealed();
    }, 100);
    return () => window.clearTimeout(splitTimer);
  }, [visible, ignited, exiting]);

  useEffect(() => {
    if (!exiting) return;
    const unmountTimer = window.setTimeout(() => {
      setVisible(false);
    }, 520);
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
          'absolute inset-x-0 top-0 h-1/2 overflow-hidden bg-[#06080c] transition-transform duration-[520ms] ease-[cubic-bezier(0.76,0,0.24,1)] will-change-transform motion-reduce:transition-opacity',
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
          'absolute inset-x-0 bottom-0 h-1/2 overflow-hidden bg-[#06080c] transition-transform duration-[520ms] ease-[cubic-bezier(0.76,0,0.24,1)] will-change-transform motion-reduce:transition-opacity',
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
              width={520}
              height={128}
              crossOrigin="anonymous"
              loading="eager"
              decoding="async"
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
            width={520}
            height={128}
            crossOrigin="anonymous"
            loading="eager"
            decoding="async"
            draggable={false}
            className="absolute inset-0 size-full object-contain brightness-0 invert opacity-[0.18]"
          />

          {/* Layer 2: Progressive luminous white logo awakening left to right via direct ref */}
          <img
            ref={logoFillRef}
            src={LOGO_URL}
            alt=""
            width={520}
            height={128}
            aria-hidden="true"
            crossOrigin="anonymous"
            loading="eager"
            decoding="async"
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
