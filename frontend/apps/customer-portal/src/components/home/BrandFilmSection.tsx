import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Pause, Play } from 'lucide-react';
import type { VehicleModelDetail } from '../../data/catalog';
import { cn } from '../../lib/cn';
import { buttonStyles } from '../ui/Button';
import { Container } from '../ui/Section';

interface BrandReel {
  id: string;
  indexLabel: string;
  title: string;
  eyebrow: string;
  headline: string;
  description: string;
  src: string;
  poster: string;
}

const BRAND_REELS: BrandReel[] = [
  {
    id: 'lineup',
    indexLabel: '01',
    title: 'Tám dòng xe',
    eyebrow: 'MEKONG AUTO · 3S',
    headline: 'Mọi chi tiết, theo ý bạn.',
    description: 'Tám dòng xe Toyota chính hãng, sẵn sàng trải nghiệm thực tế tại Biên Hòa.',
    src: '/videos/mekong-brand-reel-1.mp4',
    poster: '/images/vehicles/camry/hero/hero-camry.webp',
  },
  {
    id: 'drive',
    indexLabel: '02',
    title: 'Cảm giác lái',
    eyebrow: 'TOYOTA HYBRID',
    headline: 'Tĩnh lặng & bứt phá.',
    description: 'Khung gầm TNGA kết hợp truyền động Hybrid tự sạc cho mọi cung đường.',
    src: '/videos/mekong-brand-reel-2.mp4',
    poster: '/images/vehicles/corolla-cross/hero/hero-corolla-cross.webp',
  },
];

export function BrandFilmSection({ model }: { model: VehicleModelDetail }) {
  const filterId = `brand-film-sharp-${useId().replace(/:/g, '')}`;
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [activeReelIdx, setActiveReelIdx] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [inView, setInView] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const activeReel = BRAND_REELS[activeReelIdx] ?? BRAND_REELS[0];

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Auto-pause when offscreen to conserve GPU/battery; auto-resume when entering viewport.
  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setInView(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.25 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (inView && !userPaused && !reducedMotion) {
      const promise = video.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          setIsPlaying(false);
        });
      }
    } else {
      video.pause();
    }
  }, [inView, userPaused, reducedMotion, activeReelIdx]);

  const handleEnded = useCallback(() => {
    setActiveReelIdx((prev) => (prev + 1) % BRAND_REELS.length);
  }, []);

  const handleTogglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      setUserPaused(false);
      video.play().catch(() => {});
    } else {
      setUserPaused(true);
      video.pause();
    }
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Phim giới thiệu các dòng xe Toyota tại Mekong Auto"
      className="relative w-full overflow-hidden border-t border-white/10 bg-black text-white"
    >
      {/* Real-time GPU unsharp mask (kernel sum = 1.00) to enhance micro-detail clarity on Full-HD video */}
      <svg className="pointer-events-none absolute size-0" aria-hidden="true">
        <defs>
          <filter id={filterId} colorInterpolationFilters="sRGB">
            <feConvolveMatrix
              order="3"
              kernelMatrix="0 -0.38 0 -0.38 2.52 -0.38 0 -0.38 0"
              preserveAlpha="true"
            />
          </filter>
        </defs>
      </svg>

      {/*
        Exact active-picture aspect ratio (1920 / 895 = 2.145:1) capped cleanly below sticky navbar
        so the entire frame + bottom caption fit comfortably in one laptop viewport (1366x768 & 1440x900)
        with zero black letterbox bars and zero dark dimming scrims over the footage.
      */}
      <div className="relative mx-auto aspect-[16/10] w-full max-h-[calc(100svh-76px)] min-h-[280px] overflow-hidden bg-black sm:aspect-[1920/895] sm:min-h-[420px]">
        <video
          key={activeReel.id}
          ref={videoRef}
          src={activeReel.src}
          poster={activeReel.poster}
          muted
          playsInline
          preload="metadata"
          onEnded={handleEnded}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          style={{ filter: `url(#${filterId}) brightness(1.14) contrast(1.07) saturate(1.08)` }}
          className="h-full w-full object-cover object-[50%_51.4%]"
        />

        {/* Compact Configurix-style bottom overlay — NO dark muddy overlay covering the video */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 pb-5 sm:pb-7 lg:pb-9">
          <Container>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div
                key={`copy-${activeReel.id}`}
                className="pointer-events-auto max-w-xs sm:max-w-sm motion-safe:animate-[fade-in_380ms_ease_both]"
              >
                <p className="text-[10px] font-bold tracking-[0.22em] text-white/85 uppercase [text-shadow:0_1px_10px_rgba(0,0,0,0.9)]">
                  {activeReel.eyebrow}
                </p>
                <h2 className="mt-1.5 text-xl leading-[1.08] font-extrabold tracking-[-0.025em] text-white [text-shadow:0_2px_18px_rgba(0,0,0,0.9)] sm:text-2xl lg:text-[28px]">
                  {activeReel.headline}
                </h2>
                <p className="mt-1.5 hidden text-[12.5px] leading-relaxed text-white/90 [text-shadow:0_1px_12px_rgba(0,0,0,0.95)] sm:block">
                  {activeReel.description}
                </p>

                <div className="mt-3.5 flex items-center gap-2.5">
                  <Link
                    to={`/customer/vehicles/${model.modelCode}`}
                    className={buttonStyles({
                      variant: 'light',
                      size: 'sm',
                      className: 'h-9 px-4.5 text-[12.5px] shadow-[0_6px_22px_rgba(0,0,0,0.45)]',
                    })}
                  >
                    Cấu hình của bạn
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </div>

              {/* Compact reel selector + Play/Pause control */}
              <div className="pointer-events-auto flex items-center gap-2 self-start sm:self-end">
                <div
                  role="tablist"
                  aria-label="Chọn thước phim giới thiệu"
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/45 p-1 backdrop-blur-md"
                >
                  {BRAND_REELS.map((reel, idx) => {
                    const active = idx === activeReelIdx;
                    return (
                      <button
                        key={reel.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setActiveReelIdx(idx);
                          setUserPaused(false);
                        }}
                        className={cn(
                          'cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-all duration-200',
                          active
                            ? 'bg-white text-ink shadow-xs'
                            : 'text-white/80 hover:text-white',
                        )}
                      >
                        <span className="tabular-nums opacity-65">{reel.indexLabel}</span>
                        <span className="ml-1.5 hidden sm:inline">{reel.title}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? 'Tạm dừng video' : 'Phát video'}
                  className="inline-flex size-8.5 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-md transition-colors hover:border-white hover:bg-white hover:text-ink"
                >
                  {isPlaying ? <Pause size={13} /> : <Play size={13} className="translate-x-[1px]" />}
                </button>
              </div>
            </div>
          </Container>
        </div>
      </div>
    </section>
  );
}
