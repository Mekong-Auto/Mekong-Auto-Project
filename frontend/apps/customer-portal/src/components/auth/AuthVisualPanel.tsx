import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Logo } from '../site/Logo';

interface AuthHeroSlide {
  id: string;
  label: string;
  src: string;
  /** Calibrated horizontal focal point so every vehicle centers identically inside the split auth frame */
  posX: string;
  /** Calibrated scale so vehicles of the same 3/4 angle occupy matching visual width */
  scale: number;
  /** Subtle vertical road-plane offset (%) so tires align cleanly across dissolves */
  shiftY: string;
}

/**
 * Ordered by matching camera angle for seamless automotive match-cuts:
 * - Slides 01..06: Identical Front-3/4 Left-facing angle (matched width, horizontal center & wheel line)
 * - Slides 07..08: Identical Front-3/4 Right-facing angle (matched width, horizontal center & wheel line)
 */
const AUTH_HERO_SLIDES: AuthHeroSlide[] = [
  {
    id: 'camry-twilight',
    label: 'Toyota Camry',
    src: '/images/vehicles/camry/hero/hero-camry.webp',
    posX: '87%',
    scale: 1.18,
    shiftY: '2.2%',
  },
  {
    id: 'altis-night',
    label: 'Toyota Corolla Altis',
    src: '/images/vehicles/corolla-altis/hero/hero-corolla-altis.webp',
    posX: '82%',
    scale: 1.14,
    shiftY: '-2.8%',
  },
  {
    id: 'cross-bason',
    label: 'Toyota Corolla Cross',
    src: '/images/vehicles/corolla-cross/hero/hero-corolla-cross.webp',
    posX: '88%',
    scale: 1.21,
    shiftY: '1.8%',
  },
  {
    id: 'fortuner-coast',
    label: 'Toyota Fortuner',
    src: '/images/vehicles/fortuner/hero/hero-fortuner.webp',
    posX: '80%',
    scale: 1.25,
    shiftY: '0.5%',
  },
  {
    id: 'innova-sunrise',
    label: 'Toyota Innova Cross',
    src: '/images/vehicles/innova-cross/hero/hero-innova-cross.webp',
    posX: '71%',
    scale: 1.14,
    shiftY: '-2.8%',
  },
  {
    id: 'hilux-clouds',
    label: 'Toyota Hilux',
    src: '/images/vehicles/hilux/hero/hero-hilux.webp',
    posX: '80%',
    scale: 1.06,
    shiftY: '0%',
  },
  {
    id: 'vios-dusk',
    label: 'Toyota Vios',
    src: '/images/vehicles/vios/hero/hero-vios.webp',
    posX: '82%',
    scale: 1.2,
    shiftY: '0%',
  },
  {
    id: 'veloz-lake',
    label: 'Toyota Veloz Cross',
    src: '/images/vehicles/veloz-cross/hero/hero-veloz-cross.webp',
    posX: '80%',
    scale: 1.2,
    shiftY: '-1.4%',
  },
];

const SLIDE_INTERVAL_MS = 5500;
const DISSOLVE_DURATION_MS = 1500;

interface AuthVisualPanelProps {
  title: ReactNode;
  highlights: string[];
}

export function AuthVisualPanel({ title, highlights }: AuthVisualPanelProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const [incomingVisible, setIncomingVisible] = useState(true);

  const transitionTo = useCallback(
    (nextIndex: number) => {
      setActiveIndex((current) => {
        if (current === nextIndex) return current;
        setPrevIndex(current);
        setIncomingVisible(false);
        return nextIndex;
      });
    },
    [],
  );

  // Trigger optical cross-dissolve on the very next paint frame (outgoing stays 100% opaque underneath -> zero dark dip!)
  useEffect(() => {
    if (incomingVisible) return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setIncomingVisible(true);
      });
    });
    const clearPrev = window.setTimeout(() => {
      setPrevIndex(null);
    }, DISSOLVE_DURATION_MS + 80);

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(clearPrev);
    };
  }, [activeIndex, incomingVisible]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActiveIndex((current) => {
        const next = (current + 1) % AUTH_HERO_SLIDES.length;
        setPrevIndex(current);
        setIncomingVisible(false);
        return next;
      });
    }, SLIDE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, []);

  const activeSlide = AUTH_HERO_SLIDES[activeIndex] ?? AUTH_HERO_SLIDES[0];

  return (
    <div className="relative hidden overflow-hidden bg-ink lg:block">
      {/* Match-cut optical cross-dissolve stack: outgoing holds full opacity underneath while incoming dissolves cleanly on top */}
      {AUTH_HERO_SLIDES.map((slide, idx) => {
        const isCurrent = idx === activeIndex;
        const isPrev = idx === prevIndex;
        const shouldShow = isCurrent || isPrev;
        const ahead = (idx - activeIndex + AUTH_HERO_SLIDES.length) % AUTH_HERO_SLIDES.length;

        return (
          <img
            key={slide.id}
            src={slide.src}
            alt={slide.label}
            loading={ahead <= 2 ? 'eager' : 'lazy'}
            style={{
              objectPosition: `${slide.posX} 50%`,
              transformOrigin: '50% 60%',
              transform: `scale(${slide.scale}) translate3d(0, ${slide.shiftY}, 0)`,
              transitionProperty: 'opacity',
              transitionDuration: isCurrent ? `${DISSOLVE_DURATION_MS}ms` : '0ms',
              transitionTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
            }}
            className={cn(
              'absolute inset-0 size-full object-cover will-change-[opacity] motion-reduce:transition-none',
              isCurrent
                ? cn('z-[2]', incomingVisible ? 'opacity-100' : 'opacity-0')
                : isPrev
                  ? 'z-[1] opacity-100'
                  : 'pointer-events-none z-0 opacity-0',
              !shouldShow && 'pointer-events-none',
            )}
          />
        );
      })}

      {/* Balanced readability gradient */}
      <div className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-ink/95 via-ink/42 to-ink/25" />

      <div className="relative z-10 flex h-full flex-col justify-between p-10">
        <div className="flex items-center justify-between gap-4">
          <Link to="/customer" aria-label="Mekong Auto — trang chủ">
            <Logo mono className="h-9" />
          </Link>

          <span
            key={activeSlide.id}
            className="fade-in rounded-full border border-white/15 bg-ink/45 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-white/85 backdrop-blur-md"
          >
            {activeSlide.label}
          </span>
        </div>

        <div className="max-w-md">
          <p className="text-[11px] font-bold tracking-[0.22em] text-white/55 uppercase">
            Cổng khách hàng
          </p>
          <p className="mt-4 text-3xl leading-tight font-extrabold tracking-tight text-white">
            {title}
          </p>
          <ul className="mt-6 space-y-2.5">
            {highlights.map((item) => (
              <li key={item} className="flex items-center gap-2.5 text-[13px] text-white/75">
                <Check size={15} className="shrink-0 text-brand-300" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-between gap-4">
          <p className="text-[11.5px] text-white/40">
            © 2026 Mekong Auto · 123 Quốc lộ 1A, Biên Hòa, Đồng Nai
          </p>

          {/* Subtle minimalist slide indicator dots */}
          <div className="flex items-center gap-1.5" aria-label="Chuyển ảnh trưng bày">
            {AUTH_HERO_SLIDES.map((slide, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => transitionTo(idx)}
                  aria-label={`Xem ${slide.label}`}
                  aria-current={isActive ? 'true' : undefined}
                  className={cn(
                    'h-1.5 cursor-pointer rounded-full transition-all duration-500',
                    isActive ? 'w-5 bg-white' : 'w-1.5 bg-white/30 hover:bg-white/60',
                  )}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
