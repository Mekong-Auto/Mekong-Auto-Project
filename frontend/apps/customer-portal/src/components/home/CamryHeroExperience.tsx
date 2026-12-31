import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Box,
  Image as ImageIcon,
  Layers,
  Lock,
  Move3d,
  RotateCcw,
  Unlock,
  X,
} from 'lucide-react';
import { brandStats } from '../../data/content';
import { buttonStyles } from '../ui/Button';
import { Eyebrow } from '../ui/Section';
import { cn } from '../../lib/cn';
import { getDevice3DProfile } from '../../lib/deviceTier';
import {
  isSitePreloaderRevealed,
  subscribeSitePreloaderRevealed,
} from '../../lib/sitePreloaderState';
import { CAMRY_HERO_PAINTS, type CamryPaintPreset } from './camryHeroPaints';
import type { CamryHeroController } from './camryHeroRig';

interface ChapterDef {
  id: string;
  navLabel: string;
  jumpProgress: number;
}

type StageAtmosphere = 'sky' | 'night' | 'mist';

const HERO_LOCK_STORAGE_KEY = 'mekong:hero-3d-locked';
let heroLockedSessionMemory: boolean | null = null;

function readInitialHeroLocked(): boolean {
  if (heroLockedSessionMemory !== null) return heroLockedSessionMemory;
  if (typeof window === 'undefined') return false;
  try {
    const stored = window.sessionStorage.getItem(HERO_LOCK_STORAGE_KEY) === '1';
    heroLockedSessionMemory = stored;
    return stored;
  } catch {
    return false;
  }
}

function writeHeroLocked(locked: boolean) {
  heroLockedSessionMemory = locked;
  if (typeof window === 'undefined') return;
  try {
    if (locked) {
      window.sessionStorage.setItem(HERO_LOCK_STORAGE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(HERO_LOCK_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage contexts
  }
}

const CHAPTERS: ChapterDef[] = [
  { id: 'overview', navLabel: 'Tổng quan', jumpProgress: 0.0 },
  { id: 'details', navLabel: 'Cấu trúc 3S', jumpProgress: 0.19 },
  { id: 'assemble', navLabel: 'Lắp ráp', jumpProgress: 0.42 },
  { id: 'engine', navLabel: 'Dịch vụ 3S', jumpProgress: 0.65 },
  { id: 'cabin', navLabel: 'Phụ tùng & VIN', jumpProgress: 0.79 },
  { id: 'showroom', navLabel: 'Showroom', jumpProgress: 0.94 },
];

function computeBeatIndex(p: number): number {
  if (p < 0.12) return 0;
  if (p < 0.30) return 1;
  if (p < 0.56) return 2;
  if (p < 0.71) return 3;
  if (p < 0.85) return 4;
  return 5;
}

function computeAtmosphere(p: number): StageAtmosphere {
  if (p < 0.56) return 'sky';
  if (p < 0.85) return 'night';
  return 'mist';
}

/**
 * Điều khiển vị trí & tỷ lệ chữ watermark MEKONG AUTO hoàn toàn bằng GPU transform liên tục
 * (smoothstep qua đoạn chuyển nền tối -> sáng p = 0.78..0.90, không nhảy bậc translate-y hay đổi font-size).
 */
function applyWatermarkTransform(el: HTMLDivElement | null, raw: number, reducedMotion: boolean) {
  if (!el) return;
  if (reducedMotion) {
    el.style.transform = 'translate3d(0px, -3.5vh, 0) scale(1.04)';
    return;
  }
  const t = Math.min(1, Math.max(0, (raw - 0.78) / 0.12));
  const ease = t * t * (3 - 2 * t);
  const shiftX = (0.5 - raw) * 32;
  const shiftYVh = 18 * (1 - ease) - 3.5 * ease;
  const scale = 0.98 + 0.06 * ease;
  el.style.transform = `translate3d(${shiftX.toFixed(1)}px, ${shiftYVh.toFixed(2)}vh, 0) scale(${scale.toFixed(4)})`;
}

interface CloudPuff {
  left: string;
  top: string;
  w: string;
  h: string;
  scale?: number;
  opacity?: number;
}

/**
 * Volumetric multi-lobe cumulus cloud silhouette with feathered radial-gradient falloff.
 * Feathering is baked directly into gradient stops so clouds render soft & dreamy with
 * 0 live CSS Gaussian blur passes on the GPU!
 */
function CumulusCloud({
  left,
  top,
  w,
  h,
  scale = 1,
  opacity = 1,
}: CloudPuff) {
  return (
    <div
      className="absolute"
      style={{
        left,
        top,
        width: w,
        height: h,
        opacity,
        transform: `scale(${scale})`,
      }}
    >
      {/* Main snowy dome + soft sky base merged into 2 lightweight radial gradients (50% fewer GPU overdraw spans) */}
      <span
        className="absolute inset-x-[2%] bottom-[2%] h-[68%] rounded-full"
        style={{
          background:
            'radial-gradient(58% 68% at 50% 56%, rgba(255,255,255,0.88) 0%, rgba(235,244,255,0.48) 46%, rgba(244,249,255,0.12) 76%, rgba(255,255,255,0) 100%)',
        }}
      />
      <span
        className="absolute top-[4%] left-[16%] h-[76%] w-[64%] rounded-full"
        style={{
          background:
            'radial-gradient(56% 58% at 48% 46%, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.62) 42%, rgba(255,255,255,0.16) 74%, rgba(255,255,255,0) 100%)',
        }}
      />
    </div>
  );
}

const FAR_CLOUDS: CloudPuff[] = [
  { left: '6%', top: '8%', w: '38vw', h: '16vw', opacity: 0.68 },
  { left: '54%', top: '12%', w: '40vw', h: '17vw', opacity: 0.66 },
];

const MID_CLOUDS: CloudPuff[] = [
  { left: '4%', top: '24%', w: '34vw', h: '14.5vw', opacity: 0.88 },
  { left: '38%', top: '38%', w: '38vw', h: '16.5vw', opacity: 0.84 },
  { left: '70%', top: '22%', w: '34vw', h: '15vw', opacity: 0.88 },
];

function DriftingSkyClouds({ visible, animate }: { visible: boolean; animate: boolean }) {
  const pauseClass = animate ? undefined : '[animation-play-state:paused]';
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 z-0 overflow-hidden transition-opacity duration-700 [contain:strict]',
        visible ? 'opacity-100' : 'opacity-0',
      )}
      style={{
        background:
          'linear-gradient(180deg, #5ea2f2 0%, #7eb8f6 30%, #add1fb 64%, #dcebfb 88%, #f3f7fd 100%)',
      }}
    >
      {/* Subtle sunlit atmospheric bloom at upper-right sky */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(52% 44% at 72% 16%, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0) 72%)',
        }}
      />

      {/* Layer 1: High-altitude soft cloud banks */}
      <div className={cn('hero-cloud-track-slow absolute inset-0 flex w-[200%]', pauseClass)}>
        {[0, 1].map((tile) => (
          <div key={tile} className="relative h-full w-1/2 shrink-0">
            {FAR_CLOUDS.map((cloud, idx) => (
              <CumulusCloud key={`far-${tile}-${idx}`} {...cloud} />
            ))}
          </div>
        ))}
      </div>

      {/* Layer 2: Sculpted mid-sky white cumulus clouds */}
      <div className={cn('hero-cloud-track-mid absolute inset-0 flex w-[200%]', pauseClass)}>
        {[0, 1].map((tile) => (
          <div key={tile} className="relative h-full w-1/2 shrink-0">
            {MID_CLOUDS.map((cloud, idx) => (
              <CumulusCloud key={`mid-${tile}-${idx}`} {...cloud} />
            ))}
          </div>
        ))}
      </div>

      {/* Soft misty white horizon transition at very bottom so stats strip stays crisp */}
      <div
        className="absolute inset-x-0 bottom-0 h-[24%]"
        style={{
          background:
            'linear-gradient(180deg, rgba(244,248,254,0) 0%, rgba(244,248,254,0.72) 68%, rgba(248,250,253,0.96) 100%)',
        }}
      />
    </div>
  );
}

/** Staggered editorial reveal item for buttery smooth beat entry & exit. */
function StaggerItem({
  active,
  delayMs,
  children,
  className,
}: {
  active: boolean;
  delayMs: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'hero-stagger-item',
        active ? 'is-active' : 'is-inactive',
        className,
      )}
      style={{ transitionDelay: active ? `${delayMs}ms` : '0ms' }}
    >
      {children}
    </div>
  );
}

export function CamryHeroExperience() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const watermarkRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<CamryHeroController | null>(null);

  const deviceProfile = useMemo(() => getDevice3DProfile(), []);

  const [activeBeat, setActiveBeat] = useState(0);
  const [atmosphere, setAtmosphere] = useState<StageAtmosphere>('sky');
  const [heroInView, setHeroInView] = useState(true);
  const [freeOrbit, setFreeOrbit] = useState(false);
  const [orbitMode, setOrbitMode] = useState<'exploded' | 'assembled'>('assembled');
  const [activePaint, setActivePaint] = useState<CamryPaintPreset>(CAMRY_HERO_PAINTS[0]);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [hero3DEnabled, setHero3DEnabled] = useState(false);
  const [hero3DLoading, setHero3DLoading] = useState(false);
  const [heroLocked, setHeroLocked] = useState<boolean>(() => readInitialHeroLocked());
  const [lockToast, setLockToast] = useState<'locked' | 'unlocked' | null>(null);
  const [heroReady, setHeroReady] = useState(false);

  const heroInViewRef = useRef(true);
  const freeOrbitRef = useRef(false);
  const orbitEntryScrollYRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const activePaintRef = useRef<CamryPaintPreset>(CAMRY_HERO_PAINTS[0]);
  const userToggled3DRef = useRef(false);

  const isNight = atmosphere === 'night';
  const isScrollRunwayActive = !reducedMotion && hero3DEnabled && heroReady && !heroLocked;
  const isScrollRunwayActiveRef = useRef(isScrollRunwayActive);
  isScrollRunwayActiveRef.current = isScrollRunwayActive;

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Trên máy có GPU rời xác nhận (`high` tier): đợi màn rèm mở xong rồi mới tải ngầm chunk Three.js + GLB
  // để không tranh CPU/băng thông với LCP ảnh 2D lúc mới vào trang!
  useEffect(() => {
    if (!deviceProfile.autoStartHero3D || reducedMotion || userToggled3DRef.current) return;
    let timer = 0;
    const arm = () => {
      if (userToggled3DRef.current) return;
      timer = window.setTimeout(() => {
        if (!userToggled3DRef.current) setHero3DEnabled(true);
      }, 120);
    };
    if (isSitePreloaderRevealed()) {
      arm();
      return () => window.clearTimeout(timer);
    }
    const unsub = subscribeSitePreloaderRevealed(arm);
    return () => {
      unsub();
      window.clearTimeout(timer);
    };
  }, [deviceProfile.autoStartHero3D, reducedMotion]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Sync Navbar theme smoothly across all 3 acts: Sky (light) -> Night LED Eclipse (dark) -> Mist (light)
  useEffect(() => {
    const theme = isNight ? 'dark' : 'light';
    document.documentElement.dataset.heroTheme = theme;
    window.dispatchEvent(new CustomEvent('mekong:hero-theme', { detail: theme }));
  }, [isNight]);

  useEffect(() => {
    return () => {
      delete document.documentElement.dataset.heroTheme;
      window.dispatchEvent(new CustomEvent('mekong:hero-theme', { detail: 'light' }));
    };
  }, []);

  // Auto-pause 1.25M-triangle WebGL loop & cloud animations when scrolled past the Hero -> 0% Hero GPU on lower sections!
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        heroInViewRef.current = visible;
        setHeroInView(visible);
        controllerRef.current?.setPaused(!visible);
      },
      { rootMargin: '240px 0px' },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  // Dynamic Lazy 3D Stage Mount: chỉ tải chunk `three-vendor` + `camryHeroRig` khi 3D thực sự được bật!
  useEffect(() => {
    if (!hero3DEnabled) return;
    const host = canvasHostRef.current;
    if (!host) return;

    let cancelled = false;
    let unsubLoadState: (() => void) | null = null;
    let cleanupListeners: (() => void) | null = null;
    let mountedController: CamryHeroController | null = null;
    let releaseFn: ((c: CamryHeroController) => void) | null = null;

    setHero3DLoading(true);

    void import('./camryHeroRig')
      .then((rigMod) => {
        if (cancelled) return;
        releaseFn = rigMod.releaseCamryHeroController;

        unsubLoadState = rigMod.subscribeHeroLoadState((state) => {
          if (cancelled) return;
          setHeroReady(state.sceneReady);
          if (state.sceneReady || state.failed) setHero3DLoading(false);
          if (state.failed) setWebglUnavailable(true);
        });

        const section = sectionRef.current;
        let initialScroll = reducedMotion ? 1 : 0;
        if (section && isScrollRunwayActiveRef.current) {
          const rect = section.getBoundingClientRect();
          const scrollable = Math.max(1, rect.height - window.innerHeight);
          initialScroll = Math.min(1, Math.max(0, -rect.top / scrollable));
          if (rect.bottom > 0 && rect.top < window.innerHeight) {
            heroInViewRef.current = true;
            setHeroInView(true);
          }
        }

        const controller = rigMod.acquireCamryHeroController(host, reducedMotion, initialScroll);
        if (!controller) {
          controllerRef.current = null;
          setHero3DLoading(false);
          setWebglUnavailable(true);
          return;
        }

        mountedController = controller;
        setWebglUnavailable(false);
        controllerRef.current = controller;
        controller.setPaused(!heroInViewRef.current);
        // Đồng bộ màu sơn 2 chiều: ưu tiên màu người dùng vừa chọn (hoặc đọc màu đã lưu trên bộ điều khiển ấm)
        const targetPaint =
          activePaintRef.current.code !== CAMRY_HERO_PAINTS[0].code
            ? activePaintRef.current
            : controller.getActivePaint();
        activePaintRef.current = targetPaint;
        controller.applyPaint(targetPaint);
        setActivePaint(targetPaint);

        const postMountRaf = window.requestAnimationFrame(() => {
          if (cancelled || !controllerRef.current) return;
          controllerRef.current.resize();
          if (window.scrollY < window.innerHeight) {
            heroInViewRef.current = true;
            setHeroInView(true);
            controllerRef.current.setPaused(false);
          }
        });

        const onResize = () => controller.resize();
        const ro = new ResizeObserver(onResize);
        ro.observe(host);
        window.addEventListener('resize', onResize);

        const onPointerMove = (e: PointerEvent) => {
          if (!heroInViewRef.current) return;
          const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
          const ny = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
          controller.setPointerNormalized(nx, ny);
        };
        window.addEventListener('pointermove', onPointerMove, { passive: true });

        cleanupListeners = () => {
          window.cancelAnimationFrame(postMountRaf);
          window.removeEventListener('resize', onResize);
          window.removeEventListener('pointermove', onPointerMove);
          ro.disconnect();
        };
      })
      .catch(() => {
        if (!cancelled) {
          setHero3DLoading(false);
          setWebglUnavailable(true);
        }
      });

    return () => {
      cancelled = true;
      unsubLoadState?.();
      cleanupListeners?.();
      if (mountedController && releaseFn) {
        releaseFn(mountedController);
      }
      controllerRef.current = null;
    };
  }, [hero3DEnabled, reducedMotion]);

  useEffect(() => {
    controllerRef.current?.setCanvasInteractive(freeOrbit);
  }, [freeOrbit]);

  const syncScrollNow = useCallback(() => {
    const section = sectionRef.current;
    if (!section) return;
    if (!isScrollRunwayActive) {
      const staticRaw = reducedMotion ? 1 : 0;
      controllerRef.current?.setScrollProgress(staticRaw);
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${staticRaw})`;
      }
      applyWatermarkTransform(watermarkRef.current, staticRaw, reducedMotion);
      setActiveBeat(reducedMotion ? 5 : 0);
      setAtmosphere(reducedMotion ? 'mist' : 'sky');
      return;
    }
    const rect = section.getBoundingClientRect();
    const scrollable = Math.max(1, rect.height - window.innerHeight);
    const raw = Math.min(1, Math.max(0, -rect.top / scrollable));
    controllerRef.current?.setScrollProgress(raw);
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${raw.toFixed(4)})`;
    }
    applyWatermarkTransform(watermarkRef.current, raw, reducedMotion);
    const pastHero = rect.bottom <= window.innerHeight * 0.25;
    setActiveBeat(computeBeatIndex(raw));
    setAtmosphere(pastHero ? 'mist' : computeAtmosphere(raw));
  }, [isScrollRunwayActive, reducedMotion]);

  const exitFreeOrbit = useCallback(() => {
    if (!freeOrbitRef.current) return;
    freeOrbitRef.current = false;
    setFreeOrbit(false);
    controllerRef.current?.setFreeOrbit(false);
    syncScrollNow();
  }, [syncScrollNow]);

  // While 360° Free Orbit is active, wheel controls 3D zoom (via OrbitControls) instead of scrolling the page,
  // and Escape exits cleanly — zero scrollbar layout shift!
  useEffect(() => {
    if (!freeOrbit) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        exitFreeOrbit();
        return;
      }
      const scrollKeys = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'];
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (scrollKeys.includes(e.key) || (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A')) {
        e.preventDefault();
      }
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [freeOrbit, exitFreeOrbit]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    // Khi Hero đang bị khóa (hoặc máy yếu đang ở chế độ ảnh HD / reducedMotion), giữ khung tĩnh 100svh
    // để người dùng lướt chuột xuống thẳng các mục bên dưới mà không phải qua hành trình 3D 760svh!
    if (!isScrollRunwayActive) {
      const staticRaw = reducedMotion ? 1 : 0;
      controllerRef.current?.setScrollProgress(staticRaw);
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${staticRaw})`;
      }
      applyWatermarkTransform(watermarkRef.current, staticRaw, reducedMotion);
      setActiveBeat(reducedMotion ? 5 : 0);
      setAtmosphere(reducedMotion ? 'mist' : 'sky');
      return;
    }

    let lastBeat = -1;
    let lastAtmo: StageAtmosphere | null = null;
    let lastRaw = 0;
    let rafId = 0;
    let uiFlushTimer = 0;
    let pendingBeat = 0;
    let pendingAtmo: StageAtmosphere = 'sky';

    // Cache kích thước section để tránh gọi getBoundingClientRect() gây ép layout (reflow) liên tục khi kéo thanh trượt!
    let cachedTop = 0;
    let cachedHeight = section.offsetHeight;
    let cachedScrollable = Math.max(1, cachedHeight - window.innerHeight);

    const measureSection = () => {
      cachedTop = section.getBoundingClientRect().top + window.scrollY;
      cachedHeight = section.offsetHeight;
      cachedScrollable = Math.max(1, cachedHeight - window.innerHeight);
    };

    const flushHeroUiState = () => {
      uiFlushTimer = 0;
      if (pendingBeat !== lastBeat) {
        lastBeat = pendingBeat;
        setActiveBeat(pendingBeat);
      }
      if (pendingAtmo !== lastAtmo) {
        lastAtmo = pendingAtmo;
        setAtmosphere(pendingAtmo);
      }
    };

    const updateFromScroll = () => {
      rafId = 0;
      // If user intentionally grabs the native browser scrollbar thumb while in 360°, exit 360° gracefully;
      // otherwise freeze scroll progress completely so 360° inspection never glitches!
      if (freeOrbitRef.current) {
        if (Math.abs(window.scrollY - orbitEntryScrollYRef.current) > 48) {
          freeOrbitRef.current = false;
          setFreeOrbit(false);
          controllerRef.current?.setFreeOrbit(false);
        } else {
          return;
        }
      }

      const relTop = window.scrollY - cachedTop;
      const raw = Math.min(1, Math.max(0, relTop / cachedScrollable));

      controllerRef.current?.setScrollProgress(raw);

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${raw.toFixed(4)})`;
      }

      applyWatermarkTransform(watermarkRef.current, raw, reducedMotion);

      const pastHero = cachedHeight - relTop <= window.innerHeight * 0.25;
      pendingBeat = computeBeatIndex(raw);
      pendingAtmo = pastHero ? 'mist' : computeAtmosphere(raw);

      const rawVelocity = Math.abs(raw - lastRaw);
      lastRaw = raw;

      // Khi nắm thanh trượt kéo rất nhanh xuyên nhiều chương: gom re-render React & đổi theme Navbar sau 70ms
      // để tránh ép trình duyệt re-style toàn bộ DOM + blur lại thanh điều hướng nhiều lần giữa cú kéo!
      if (rawVelocity > 0.045) {
        if (uiFlushTimer !== 0) window.clearTimeout(uiFlushTimer);
        uiFlushTimer = window.setTimeout(flushHeroUiState, 70);
      } else {
        if (uiFlushTimer !== 0) {
          window.clearTimeout(uiFlushTimer);
          uiFlushTimer = 0;
        }
        flushHeroUiState();
      }
    };

    const scheduleUpdate = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(updateFromScroll);
    };

    const onResize = () => {
      measureSection();
      scheduleUpdate();
    };

    measureSection();
    updateFromScroll();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(section);
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', onResize);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (uiFlushTimer !== 0) window.clearTimeout(uiFlushTimer);
    };
  }, [isScrollRunwayActive, reducedMotion]);

  const showLockFeedback = useCallback((state: 'locked' | 'unlocked') => {
    setLockToast(state);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setLockToast(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  const toggleHeroLock = useCallback(() => {
    if (reducedMotion || !hero3DEnabled) return;
    if (freeOrbitRef.current) {
      freeOrbitRef.current = false;
      setFreeOrbit(false);
      controllerRef.current?.setFreeOrbit(false);
    }
    setHeroLocked((prev) => {
      const nextLocked = !prev;
      writeHeroLocked(nextLocked);
      if (nextLocked) {
        // Khi khóa Hero: thu về đúng 100svh & neo sạch tại đầu trang để lướt chuột là xuống thẳng mục dưới!
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        controllerRef.current?.setScrollProgress(0);
        setActiveBeat(0);
        setAtmosphere('sky');
        showLockFeedback('locked');
      } else {
        showLockFeedback('unlocked');
      }
      return nextLocked;
    });
  }, [hero3DEnabled, reducedMotion, showLockFeedback]);

  const handleStageMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.detail <= 1) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, [role="radio"], [role="tab"]')) return;
    // Chặn bôi xanh chữ khó chịu khi khách nhấp đúp chuột để khóa/bật lại Hero
    event.preventDefault();
  };

  const handleStageDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    if (freeOrbitRef.current || reducedMotion || !hero3DEnabled) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, [role="radio"], [role="tab"]')) return;
    toggleHeroLock();
  };

  const scrollPastHero = () => {
    const modelsEl = document.getElementById('models');
    if (modelsEl) {
      modelsEl.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
      return;
    }
    const section = sectionRef.current;
    if (!section) return;
    const nextTop = section.getBoundingClientRect().top + window.scrollY + section.offsetHeight;
    window.scrollTo({ top: nextTop, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  const handleToggleFreeOrbit = () => {
    if (freeOrbitRef.current) {
      exitFreeOrbit();
    } else {
      orbitEntryScrollYRef.current = window.scrollY;
      freeOrbitRef.current = true;
      setFreeOrbit(true);
      const initialMode = controllerRef.current?.setFreeOrbit(true) ?? 'assembled';
      setOrbitMode(initialMode);
    }
  };

  const handleToggleOrbitAssembly = () => {
    const next: 'exploded' | 'assembled' = orbitMode === 'exploded' ? 'assembled' : 'exploded';
    setOrbitMode(next);
    controllerRef.current?.setFreeOrbitAssembly(next);
  };

  const handleResetOrbitView = () => {
    controllerRef.current?.resetFreeOrbitView();
  };

  const handleSelectPaint = (preset: CamryPaintPreset) => {
    activePaintRef.current = preset;
    setActivePaint(preset);
    controllerRef.current?.applyPaint(preset);
    if (typeof window !== 'undefined') {
      const pre = new window.Image();
      pre.src = preset.image;
    }
  };

  const handleEnableHero3D = useCallback(() => {
    userToggled3DRef.current = true;
    writeHeroLocked(false);
    setHeroLocked(false);
    setHero3DEnabled(true);
  }, []);

  const handleDisableHero3D = useCallback(() => {
    userToggled3DRef.current = true;
    if (freeOrbitRef.current) {
      freeOrbitRef.current = false;
      setFreeOrbit(false);
      controllerRef.current?.setFreeOrbit(false);
    }
    setHero3DEnabled(false);
    setHeroReady(false);
    setHero3DLoading(false);
    setActiveBeat(0);
    setAtmosphere('sky');
    applyWatermarkTransform(watermarkRef.current, 0, reducedMotion);
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, [reducedMotion]);

  const jumpToChapter = (targetProgress: number) => {
    const section = sectionRef.current;
    if (!section) return;
    if (freeOrbitRef.current) {
      freeOrbitRef.current = false;
      setFreeOrbit(false);
      controllerRef.current?.setFreeOrbit(false);
    }
    const sectionTop = section.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, section.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: sectionTop + scrollable * targetProgress,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Giới thiệu hệ sinh thái Mekong Auto 3S"
      className={cn(
        'relative w-full [overflow-anchor:none]',
        isScrollRunwayActive ? 'h-[760svh]' : 'h-[100svh]',
      )}
    >
      {/* Sticky Full-Bleed 3-Act Architectural Stage (nhấp đúp chuột để khóa/mở lại hiệu ứng cuộn 3D) */}
      <div
        onMouseDown={handleStageMouseDown}
        onDoubleClick={handleStageDoubleClick}
        className={cn(
          'sticky top-0 h-[100svh] w-full overflow-hidden transition-colors duration-700',
          isNight ? 'bg-ink text-white' : atmosphere === 'mist' ? 'bg-mist text-ink' : 'bg-[#dceafd] text-ink',
        )}
      >
        {/* ACT 1 BACKDROP (p = 0.00..0.55): Luminous Cobalt-Azure Sky with Drifting Volumetric White Clouds */}
        <DriftingSkyClouds visible={atmosphere === 'sky'} animate={atmosphere === 'sky' && heroInView} />

        {/* ACT 2 BACKDROP (p = 0.50..0.84): Dramatic Obsidian Night Eclipse Right As LED Lights Ignite! */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 z-0 transition-opacity duration-700',
            atmosphere === 'night' ? 'opacity-100' : 'opacity-0',
          )}
          style={{
            background:
              'radial-gradient(64% 62% at 62% 50%, rgba(36, 85, 235, 0.22) 0%, rgba(15, 21, 34, 0.62) 46%, rgba(10, 12, 16, 1) 80%)',
          }}
        />

        {/* ACT 3 BACKDROP (p = 0.85..1.00): Bright Mist Architectural Showroom Finale */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 z-0 transition-opacity duration-700',
            atmosphere === 'mist' ? 'opacity-100' : 'opacity-0',
          )}
          style={{
            background:
              'radial-gradient(75% 65% at 50% 44%, #ffffff 0%, #f5f6f8 62%, #eceef2 100%)',
          }}
        />

        {/* Background Plane 1: Giant Architectural Watermark BEHIND the Transparent 3D Car */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center overflow-hidden select-none"
        >
          <div
            key="watermark-upright"
            ref={watermarkRef}
            style={{
              transform: reducedMotion
                ? 'translate3d(0px, -3.5vh, 0) scale(1.04)'
                : 'translate3d(16.0px, 18.00vh, 0) scale(0.9800)',
            }}
            className={cn(
              'whitespace-nowrap text-[clamp(2.35rem,11.5vw,13rem)] font-extrabold tracking-[-0.045em] uppercase transition-[color,opacity] duration-700 will-change-transform',
              atmosphere === 'mist'
                ? 'text-ink/[0.065]'
                : atmosphere === 'sky'
                  ? 'text-white/65'
                  : 'text-white/[0.045]',
            )}
          >
            MEKONG AUTO
          </div>
        </div>

        {/* Midground Plane 2: Persistent Warm 3D WebGL Stage Host + Seamless Full-Res Studio Poster Crossfade */}
        <div
          ref={canvasHostRef}
          className={cn(
            'absolute inset-0 block size-full transition-opacity duration-700 ease-out',
            (hero3DEnabled && heroReady) || webglUnavailable ? 'opacity-100' : 'opacity-0',
            freeOrbit ? 'pointer-events-auto z-[12]' : 'pointer-events-none z-[2]',
          )}
        >
          {webglUnavailable ? (
            <div className="flex size-full items-center justify-center px-6 pt-16 pb-20 sm:px-14">
              <img
                src={activePaint.image}
                alt={`Toyota Camry màu ${activePaint.name} trưng bày Mekong Auto`}
                width={1600}
                height={800}
                fetchPriority="high"
                decoding="async"
                className="max-h-[58vh] w-auto max-w-[78vw] object-contain drop-shadow-[0_24px_38px_rgba(10,12,16,0.22)]"
              />
            </div>
          ) : null}
        </div>

        {/* Seamless HD Camry Studio Backdrop (luôn đồng bộ đúng màu sơn khi ở chế độ ảnh tĩnh hoặc lúc 3D tải ngầm) */}
        {!webglUnavailable ? (
          <div
            aria-hidden={hero3DEnabled && heroReady}
            className={cn(
              'pointer-events-none absolute inset-0 z-[2] flex items-center justify-center px-6 pt-16 pb-20 transition-opacity duration-700 ease-out sm:px-14',
              hero3DEnabled && heroReady ? 'opacity-0' : 'opacity-100',
            )}
          >
            <img
              src={activePaint.image}
              alt={`Toyota Camry màu ${activePaint.name} trưng bày Mekong Auto`}
              width={1600}
              height={800}
              fetchPriority="high"
              decoding="async"
              className="max-h-[48vh] w-auto max-w-[74vw] object-contain drop-shadow-[0_24px_40px_rgba(10,12,16,0.20)] md:max-h-[50vh] md:max-w-[52vw] md:translate-x-[26%] md:translate-y-[4%] lg:max-h-[53vh] lg:translate-x-[28%] lg:translate-y-[5%]"
            />
          </div>
        ) : null}

        {/* Brief Toast Feedback when user double-clicks to lock / unlock 3D scroll */}
        {lockToast ? (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute inset-x-0 top-22 z-30 flex justify-center px-4 sm:top-24"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-ink/12 bg-ink/90 px-4 py-2 text-[12px] font-semibold text-white shadow-xl backdrop-blur-md">
              {lockToast === 'locked' ? (
                <>
                  <Lock size={13.5} className="text-brand-300" />
                  <span>Đã khóa cuộn 3D · Cuộn xuống để xem nội dung · Nhấp đúp để bật lại</span>
                </>
              ) : (
                <>
                  <Unlock size={13.5} className="text-brand-300" />
                  <span>Đã bật lại hiệu ứng cuộn 3D</span>
                </>
              )}
            </div>
          </div>
        ) : null}

        {/* Subtle Directional Text-Zone Scrim ONLY during Dark Night Act */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 z-[3] transition-opacity duration-500',
            freeOrbit || !isNight ? 'opacity-0' : 'opacity-100',
          )}
          style={{
            background:
              activeBeat === 3
                ? 'linear-gradient(270deg, rgba(10,12,16,0.88) 0%, rgba(10,12,16,0.48) 28%, rgba(10,12,16,0) 52%)'
                : 'linear-gradient(90deg, rgba(10,12,16,0.88) 0%, rgba(10,12,16,0.44) 28%, rgba(10,12,16,0) 52%)',
          }}
        />

        {/* Subtle Airy Left-Side Contrast Feather on Sky Act so Black Copy Stays Ultra Crisp */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 z-[3] transition-opacity duration-500',
            freeOrbit || atmosphere !== 'sky' ? 'opacity-0' : 'opacity-100',
          )}
          style={{
            background:
              'linear-gradient(90deg, rgba(244,249,255,0.62) 0%, rgba(244,249,255,0.22) 28%, rgba(244,249,255,0) 48%)',
          }}
        />

        {/* Subtle Top Header Scrim on Night Act */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 z-[3] h-24 bg-gradient-to-b from-ink/55 to-transparent transition-opacity duration-700',
            isNight ? 'opacity-100' : 'opacity-0',
          )}
        />

        {/* ================================================================ */}
        {/* FOREGROUND PLANE 3: 6-CHAPTER MEKONG AUTO 3S CINEMATIC STORY     */}
        {/* ================================================================ */}
        <div
          aria-hidden={freeOrbit}
          className={cn(
            'pointer-events-none relative z-10 mx-auto flex h-full w-full max-w-[1320px] flex-col justify-between px-5 pt-24 pb-6 transition-opacity duration-400 sm:px-8 sm:pt-28 sm:pb-8 lg:px-12',
            freeOrbit ? 'invisible opacity-0 [&_*]:!pointer-events-none' : 'visible opacity-100',
          )}
        >
          {/* Top Brand Eyebrow */}
          <div className="flex items-center justify-between">
            <div
              className={cn(
                'flex items-center gap-3 transition-colors duration-500',
                isNight ? 'text-white/60' : 'text-ink/55',
              )}
            >
              <span
                className={cn(
                  'h-px w-7 transition-colors duration-500',
                  isNight ? 'bg-brand-500' : 'bg-brand-600/70',
                )}
              />
              <Eyebrow tone={isNight ? 'light' : 'muted'}>
                Mekong Auto · Đồng Nai
              </Eyebrow>
            </div>
          </div>

          {/* Middle Dynamic Chapters Stage */}
          <div className="relative my-3 min-h-[220px] w-full flex-1 md:my-auto md:min-h-[260px] md:flex-none">
            {/* BEAT 0: Bright Mekong Sky — Floating Red Blueprint & Idle Slow Sway (Left) */}
            <div
              aria-hidden={activeBeat !== 0}
              className={cn(
                'absolute left-0 top-2 max-w-[490px] md:top-1/2 md:-translate-y-1/2',
                activeBeat === 0 ? 'pointer-events-auto' : 'pointer-events-none',
              )}
            >
              <StaggerItem active={activeBeat === 0} delayMs={0}>
                <h1 className="text-[clamp(2.15rem,4.0vw,3.65rem)] leading-[1.02] font-extrabold tracking-[-0.04em] text-ink">
                  <span className="block sm:whitespace-nowrap">Mỗi hành trình,</span>
                  <span className="block sm:whitespace-nowrap">một chuẩn mực.</span>
                </h1>
              </StaggerItem>
              <StaggerItem active={activeBeat === 0} delayMs={70}>
                <p className="mt-3.5 max-w-[360px] text-[14px] leading-relaxed text-ink/70 sm:text-[15px]">
                  Đại lý Toyota 3S tại Biên Hòa — bán xe mới, xưởng bảo dưỡng chuẩn hãng và phụ tùng
                  chính hiệu.
                </p>
              </StaggerItem>
              <StaggerItem active={activeBeat === 0} delayMs={140}>
                <div className="mt-5 flex flex-wrap items-center gap-3 sm:mt-6">
                  <Link
                    to="/customer/vehicles"
                    className={buttonStyles({ variant: 'primary', size: 'lg' })}
                  >
                    Khám phá dòng xe
                    <ArrowRight size={17} />
                  </Link>
                  {!hero3DEnabled && !webglUnavailable ? (
                    <button
                      type="button"
                      onClick={handleEnableHero3D}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-white/85 px-4 py-2.5 text-[12px] font-bold text-ink shadow-xs backdrop-blur-sm transition-colors hover:border-ink hover:bg-ink hover:text-white"
                    >
                      <Box size={14} />
                      Mở chế độ 3D
                    </button>
                  ) : hero3DLoading && !heroReady ? (
                    <span
                      role="status"
                      aria-live="polite"
                      className="inline-flex items-center gap-2 rounded-full border border-ink/12 bg-white/82 px-4 py-2.5 text-[12px] font-semibold text-ink/80 backdrop-blur-sm"
                    >
                      <span className="size-3.5 animate-spin rounded-full border-2 border-ink/20 border-t-ink" />
                      Đang chuẩn bị 3D...
                    </span>
                  ) : (
                    <>
                      {hero3DEnabled && !webglUnavailable ? (
                        <button
                          type="button"
                          onClick={handleDisableHero3D}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-white/85 px-4 py-2.5 text-[12px] font-bold text-ink shadow-xs backdrop-blur-sm transition-colors hover:border-ink hover:bg-ink hover:text-white"
                        >
                          <ImageIcon size={14} />
                          Về ảnh tĩnh
                        </button>
                      ) : null}
                      {isScrollRunwayActive ? (
                        <button
                          type="button"
                          onClick={() => jumpToChapter(0.42)}
                          className="inline-flex cursor-pointer items-center gap-1.5 px-2 py-2 text-[11.5px] font-bold tracking-[0.14em] text-ink/60 uppercase transition-colors hover:text-ink"
                        >
                          <ArrowDown size={13} />
                          Cuộn để lắp ráp
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={scrollPastHero}
                          className="inline-flex cursor-pointer items-center gap-1.5 px-2 py-2 text-[11.5px] font-bold tracking-[0.14em] text-ink/65 uppercase transition-colors hover:text-ink"
                        >
                          <ArrowDown size={13} />
                          Xem các dòng xe
                        </button>
                      )}
                    </>
                  )}
                </div>
              </StaggerItem>
            </div>

            {/* BEAT 1: Bright Mekong Sky — Orbital Descent Begins (Left) */}
            <div
              aria-hidden={activeBeat !== 1}
              className={cn(
                'absolute left-0 top-2 max-w-[440px] md:top-1/2 md:-translate-y-1/2',
                activeBeat === 1 ? 'pointer-events-auto' : 'pointer-events-none',
              )}
            >
              <StaggerItem active={activeBeat === 1} delayMs={0}>
                <p className="text-[11px] font-bold tracking-[0.2em] text-brand-700 uppercase">
                  20 cụm chi tiết · Chuẩn 3S
                </p>
              </StaggerItem>
              <StaggerItem active={activeBeat === 1} delayMs={65}>
                <h2 className="mt-2.5 text-[clamp(1.85rem,3.3vw,2.9rem)] leading-[1.04] font-extrabold tracking-[-0.035em] text-ink">
                  <span className="block sm:whitespace-nowrap">Mọi chi tiết,</span>
                  <span className="block sm:whitespace-nowrap">một chuẩn mực.</span>
                </h2>
              </StaggerItem>
              <StaggerItem active={activeBeat === 1} delayMs={130}>
                <p className="mt-3.5 max-w-[335px] text-[14.5px] leading-relaxed text-ink/70">
                  Thân vỏ, động cơ, nội thất và bánh xe — kiểm soát trọn vẹn theo tiêu chuẩn chính
                  hãng.
                </p>
              </StaggerItem>
            </div>

            {/* BEAT 2: Bright Mekong Sky — Wrap-Around Assembly & 4 Wheels Locking In (Left) */}
            <div
              aria-hidden={activeBeat !== 2}
              className={cn(
                'absolute left-0 top-2 max-w-[460px] md:top-1/2 md:-translate-y-1/2',
                activeBeat === 2 ? 'pointer-events-auto' : 'pointer-events-none',
              )}
            >
              <StaggerItem active={activeBeat === 2} delayMs={0}>
                <p className="text-[11px] font-bold tracking-[0.2em] text-brand-700 uppercase">
                  Đồng bộ 3S · Khép kín
                </p>
              </StaggerItem>
              <StaggerItem active={activeBeat === 2} delayMs={65}>
                <h2 className="mt-2.5 text-[clamp(1.85rem,3.3vw,2.9rem)] leading-[1.04] font-extrabold tracking-[-0.035em] text-ink">
                  <span className="block sm:whitespace-nowrap">Gắn kết trọn vẹn.</span>
                  <span className="block sm:whitespace-nowrap">Vận hành liền mạch.</span>
                </h2>
              </StaggerItem>
              <StaggerItem active={activeBeat === 2} delayMs={130}>
                <p className="mt-3.5 max-w-[335px] text-[14.5px] leading-relaxed text-ink/70">
                  Bán xe, bảo dưỡng và phụ tùng vận hành liền mạch trên cùng một hệ thống tiêu chuẩn
                  3S.
                </p>
              </StaggerItem>
            </div>

            {/* BEAT 3: Obsidian Night — Illuminated Engine Bay Close-Up (Right — Open Hood on Left!) */}
            <div
              aria-hidden={activeBeat !== 3}
              className={cn(
                'absolute right-0 top-2 max-w-[460px] text-left md:top-1/2 md:-translate-y-1/2 md:text-right',
                activeBeat === 3 ? 'pointer-events-auto' : 'pointer-events-none',
              )}
            >
              <StaggerItem active={activeBeat === 3} delayMs={0}>
                <p className="text-[11px] font-bold tracking-[0.2em] text-brand-400 uppercase">
                  S2 · Xưởng dịch vụ chuẩn 3S
                </p>
              </StaggerItem>
              <StaggerItem active={activeBeat === 3} delayMs={65}>
                <h2 className="mt-2.5 text-[clamp(1.85rem,3.3vw,2.9rem)] leading-[1.04] font-extrabold tracking-[-0.035em] text-white">
                  <span className="block sm:whitespace-nowrap">25 khoang xưởng.</span>
                  <span className="block sm:whitespace-nowrap">Minh bạch từng phút.</span>
                </h2>
              </StaggerItem>
              <StaggerItem active={activeBeat === 3} delayMs={130}>
                <p className="mt-3.5 max-w-[340px] text-[14.5px] leading-relaxed text-white/68 md:ml-auto">
                  Đặt hẹn bảo dưỡng trực tuyến, theo dõi từng hạng mục kỹ thuật viên thực hiện theo
                  thời gian thực.
                </p>
              </StaggerItem>
            </div>

            {/* BEAT 4: Obsidian Night — Illuminated Cabin & Doors Sweep (Left — Car on Right!) */}
            <div
              aria-hidden={activeBeat !== 4}
              className={cn(
                'absolute left-0 top-2 max-w-[460px] md:top-1/2 md:-translate-y-1/2',
                activeBeat === 4 ? 'pointer-events-auto' : 'pointer-events-none',
              )}
            >
              <StaggerItem active={activeBeat === 4} delayMs={0}>
                <p className="text-[11px] font-bold tracking-[0.2em] text-brand-400 uppercase">
                  S3 · Phụ tùng &amp; Hồ sơ số VIN
                </p>
              </StaggerItem>
              <StaggerItem active={activeBeat === 4} delayMs={65}>
                <h2 className="mt-2.5 text-[clamp(1.85rem,3.3vw,2.9rem)] leading-[1.04] font-extrabold tracking-[-0.035em] text-white">
                  <span className="block sm:whitespace-nowrap">Phụ tùng chính hãng.</span>
                  <span className="block sm:whitespace-nowrap">Lưu trọn đời theo VIN.</span>
                </h2>
              </StaggerItem>
              <StaggerItem active={activeBeat === 4} delayMs={130}>
                <p className="mt-3.5 max-w-[340px] text-[14.5px] leading-relaxed text-white/68">
                  100% linh kiện chính hiệu Toyota cùng sổ bảo hành điện tử đồng bộ trọn vòng đời xe.
                </p>
              </StaggerItem>
            </div>
          </div>

          {/* ============================================================== */}
          {/* BEAT 5 FINALE BOTTOM ROW (Bright Mist Centered Showroom)       */}
          {/* ============================================================== */}
          {activeBeat === 5 ? (
            <div className="pointer-events-auto flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <StaggerItem active={activeBeat === 5} delayMs={0}>
                  <h2 className="text-[clamp(1.85rem,3.4vw,2.75rem)] leading-[1.02] font-extrabold tracking-[-0.035em] text-ink">
                    Chọn chiếc xe của bạn.
                  </h2>
                </StaggerItem>
                <StaggerItem active={activeBeat === 5} delayMs={70}>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Link
                      to="/customer/vehicles"
                      className={buttonStyles({ variant: 'primary', size: 'lg' })}
                    >
                      Khám phá dòng xe
                      <ArrowUpRight size={16} />
                    </Link>
                    <Link
                      to="/customer/test-drives"
                      className={buttonStyles({ variant: 'outline', size: 'lg' })}
                    >
                      Đặt lịch lái thử
                    </Link>
                    <div
                      className="flex items-center gap-1.5 rounded-full border border-ink/10 bg-white/85 px-2.5 py-1.5 backdrop-blur-md"
                      role="radiogroup"
                      aria-label="Chọn màu sơn xe trưng bày"
                    >
                      {CAMRY_HERO_PAINTS.map((p) => {
                        const selected = p.code === activePaint.code;
                        return (
                          <button
                            key={p.code}
                            type="button"
                            onClick={() => handleSelectPaint(p)}
                            aria-label={`Màu ${p.name}`}
                            aria-checked={selected}
                            role="radio"
                            title={p.name}
                            className={cn(
                              'size-4.5 rounded-full border transition-transform duration-200 hover:scale-115',
                              selected
                                ? 'scale-115 border-brand-600 ring-2 ring-brand-600/35 ring-offset-1 ring-offset-white'
                                : 'border-ink/20',
                            )}
                            style={{ backgroundColor: p.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </StaggerItem>
              </div>

              <div className="flex items-end gap-3">
                <StaggerItem active={activeBeat === 5} delayMs={120}>
                  <div className="hidden rounded-2xl border border-ink/10 bg-white/88 px-5 py-4 shadow-[0_14px_38px_rgba(10,12,16,0.06)] backdrop-blur-xl md:block">
                    <p className="text-[10px] font-bold tracking-[0.18em] text-muted uppercase">
                      Đại lý 3S chính hãng
                    </p>
                    <p className="mt-0.5 text-[15px] font-extrabold tracking-tight text-ink">
                      Mekong Auto · Biên Hòa
                    </p>
                    <div className="mt-3 flex items-center gap-6 border-t border-ink/10 pt-2.5">
                      <div>
                        <p className="text-[10px] font-semibold tracking-wider text-muted uppercase">Khoang 3S</p>
                        <p className="text-[15px] font-extrabold text-ink tabular-nums">25</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold tracking-wider text-muted uppercase">Lượt / tháng</p>
                        <p className="text-[15px] font-extrabold text-ink tabular-nums">1.200+</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold tracking-wider text-muted uppercase">Hài lòng</p>
                        <p className="text-[15px] font-extrabold text-ink tabular-nums">4,9/5</p>
                      </div>
                    </div>
                  </div>
                </StaggerItem>
                {!webglUnavailable && heroReady ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDisableHero3D}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-white/90 px-3.5 py-2 text-[12px] font-semibold text-ink backdrop-blur-md transition-colors hover:bg-ink hover:text-white"
                    >
                      <ImageIcon size={14} />
                      <span>Về ảnh tĩnh</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleFreeOrbit}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-white/90 px-4 py-2 text-[12px] font-semibold text-ink backdrop-blur-md transition-colors hover:bg-ink hover:text-white"
                    >
                      <Move3d size={14} />
                      <span>Xoay 360°</span>
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div
              className={cn(
                'pointer-events-auto flex flex-wrap items-center justify-between gap-4 border-t pt-4 transition-colors duration-500',
                isNight ? 'border-white/12' : 'border-ink/10',
              )}
            >
              {activeBeat === 0 ? (
                <div className="grid grid-cols-3 gap-5 sm:flex sm:items-center sm:gap-9">
                  {brandStats.slice(0, 3).map((stat) => (
                    <div key={stat.label}>
                      <p className="text-lg font-extrabold tracking-tight text-ink tabular-nums sm:text-xl">
                        {stat.value}
                      </p>
                      <p className="text-[11px] text-ink/55">{stat.label}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className={cn(
                    'hidden text-[11.5px] font-semibold transition-colors duration-500 sm:block',
                    isNight ? 'text-white/45' : 'text-ink/50',
                  )}
                >
                  Mekong Auto 3S ·{' '}
                  <span className={isNight ? 'text-white/80' : 'text-ink/85'}>
                    Bán hàng · Dịch vụ · Phụ tùng
                  </span>
                </div>
              )}

              <div className="ml-auto flex items-center gap-2">
                {!hero3DEnabled && !webglUnavailable ? (
                  <div
                    className="flex items-center gap-2 rounded-full border border-ink/10 bg-white/82 px-3 py-1.5 backdrop-blur-md"
                    role="radiogroup"
                    aria-label="Chọn màu sơn xe trưng bày"
                  >
                    <span className="hidden text-[11px] font-semibold text-ink/65 sm:inline">
                      {activePaint.name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {CAMRY_HERO_PAINTS.map((p) => {
                        const selected = p.code === activePaint.code;
                        return (
                          <button
                            key={p.code}
                            type="button"
                            onClick={() => handleSelectPaint(p)}
                            aria-label={`Màu ${p.name}`}
                            aria-checked={selected}
                            role="radio"
                            title={p.name}
                            className={cn(
                              'size-4 cursor-pointer rounded-full border transition-transform duration-200 hover:scale-115',
                              selected
                                ? 'scale-115 border-brand-600 ring-2 ring-brand-600/35 ring-offset-1 ring-offset-white'
                                : 'border-ink/20',
                            )}
                            style={{ backgroundColor: p.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {!reducedMotion && hero3DEnabled && heroLocked ? (
                  <button
                    type="button"
                    onClick={toggleHeroLock}
                    aria-pressed="true"
                    title="Nhấp đúp chuột hoặc bấm vào đây để mở lại cuộn 3D"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-white/88 px-3.5 py-1.5 text-[11.5px] font-semibold text-ink shadow-xs backdrop-blur-md transition-colors hover:border-ink hover:bg-ink hover:text-white"
                  >
                    <Lock size={12.5} className="text-brand-600" />
                    <span>Đã khóa 3D · Nhấp đúp để bật lại</span>
                  </button>
                ) : null}

                {isScrollRunwayActive && (
                  <>
                    <div
                      className={cn(
                        'hidden items-center gap-1 rounded-full border p-1 backdrop-blur-md transition-colors duration-500 lg:flex',
                        isNight
                          ? 'border-white/15 bg-ink/50'
                          : 'border-ink/10 bg-white/75',
                      )}
                      role="tablist"
                      aria-label="Các phân cảnh giới thiệu Mekong Auto"
                    >
                      {CHAPTERS.map((ch, idx) => {
                        const active = idx === activeBeat;
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => jumpToChapter(ch.jumpProgress)}
                            className={cn(
                              'cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-colors duration-200',
                              active
                                ? isNight
                                  ? 'bg-white !text-ink'
                                  : 'bg-ink !text-white'
                                : isNight
                                  ? 'text-white/60 hover:text-white'
                                  : 'text-ink/60 hover:text-ink',
                            )}
                          >
                            {ch.navLabel}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={toggleHeroLock}
                      aria-pressed="false"
                      title="Khóa cuộn 3D để lướt xuống bên dưới luôn (hoặc nhấp đúp chuột)"
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-md transition-colors duration-300',
                        isNight
                          ? 'border-white/18 bg-ink/55 text-white/75 hover:border-white hover:bg-white hover:text-ink'
                          : 'border-ink/12 bg-white/78 text-ink/70 hover:border-ink hover:bg-ink hover:text-white',
                      )}
                    >
                      <Unlock size={12} />
                      <span className="hidden sm:inline">Nhấp đúp để khóa 3D</span>
                      <span className="sm:hidden">Khóa 3D</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Free 360° Interactive Orbit Dock */}
        {freeOrbit && (
          <div className="pointer-events-auto absolute inset-x-0 bottom-6 z-20 flex justify-center px-3 sm:bottom-7 sm:px-4">
            <div
              className={cn(
                'flex flex-wrap items-center justify-center gap-2 rounded-3xl border px-3.5 py-2 text-[12px] font-semibold shadow-2xl backdrop-blur-xl sm:flex-nowrap sm:gap-2.5 sm:rounded-full sm:px-4',
                isNight
                  ? 'border-white/20 bg-ink/86 text-white'
                  : 'border-ink/15 bg-white/94 text-ink',
              )}
            >
              <div className="flex items-center gap-2 pr-1">
                <Move3d size={15} className="shrink-0 text-brand-500" />
                <span className="hidden md:inline">Kéo xoay · Cuộn thu phóng</span>
                <span className="md:hidden">Vuốt xoay · Thu phóng</span>
              </div>

              <span
                aria-hidden="true"
                className={cn('hidden h-4 w-px sm:block', isNight ? 'bg-white/15' : 'bg-ink/12')}
              />

              {/* Toggle Exploded Blueprint vs Flush Assembled right inside 360° mode */}
              <button
                type="button"
                onClick={handleToggleOrbitAssembly}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-bold transition-colors',
                  isNight
                    ? 'border-white/18 bg-white/10 text-white hover:bg-white hover:text-ink'
                    : 'border-ink/12 bg-mist text-ink hover:bg-ink hover:text-white',
                )}
              >
                <Layers size={13} />
                <span>{orbitMode === 'exploded' ? 'Lắp hoàn chỉnh' : 'Tách chi tiết'}</span>
              </button>

              {/* Live paint color swatches inside 360° mode */}
              <div
                className="flex items-center gap-1.5 px-0.5"
                role="radiogroup"
                aria-label="Đổi màu sơn xe 360°"
              >
                {CAMRY_HERO_PAINTS.map((p) => {
                  const selected = p.code === activePaint.code;
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => handleSelectPaint(p)}
                      aria-label={`Màu ${p.name}`}
                      aria-checked={selected}
                      role="radio"
                      title={p.name}
                      className={cn(
                        'size-4 cursor-pointer rounded-full border transition-transform duration-200 hover:scale-115',
                        selected
                          ? isNight
                            ? 'scale-115 border-white ring-2 ring-white/45 ring-offset-1 ring-offset-ink'
                            : 'scale-115 border-brand-600 ring-2 ring-brand-600/35 ring-offset-1 ring-offset-white'
                          : isNight
                            ? 'border-white/30'
                            : 'border-ink/20',
                      )}
                      style={{ backgroundColor: p.hex }}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleResetOrbitView}
                title="Đặt lại góc nhìn 360°"
                aria-label="Đặt lại góc nhìn 360°"
                className={cn(
                  'inline-flex size-7 cursor-pointer items-center justify-center rounded-full border transition-colors',
                  isNight
                    ? 'border-white/15 bg-white/10 text-white/85 hover:bg-white hover:text-ink'
                    : 'border-ink/12 bg-mist text-ink/75 hover:bg-ink hover:text-white',
                )}
              >
                <RotateCcw size={13} />
              </button>

              <button
                type="button"
                onClick={handleDisableHero3D}
                title="Chuyển về chế độ ảnh tĩnh giữ nguyên màu sơn đang chọn"
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-bold transition-colors',
                  isNight
                    ? 'border-white/18 bg-white/10 text-white hover:bg-white hover:text-ink'
                    : 'border-ink/12 bg-mist text-ink hover:bg-ink hover:text-white',
                )}
              >
                <ImageIcon size={13} />
                <span>Ảnh tĩnh</span>
              </button>

              <button
                type="button"
                onClick={handleToggleFreeOrbit}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-brand-600 px-3 py-1 text-[11.5px] font-bold text-white transition-colors hover:bg-brand-700"
              >
                <X size={13} />
                Thoát 360°
              </button>
            </div>
          </div>
        )}

        {/* Compositor-Only Hairline Scroll Progress Bar */}
        {isScrollRunwayActive && (
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2px]',
              isNight ? 'bg-white/10' : 'bg-ink/10',
            )}
          >
            <div
              ref={progressBarRef}
              className="h-full w-full origin-left scale-x-0 bg-brand-500 will-change-transform"
            />
          </div>
        )}
      </div>
    </section>
  );
}
