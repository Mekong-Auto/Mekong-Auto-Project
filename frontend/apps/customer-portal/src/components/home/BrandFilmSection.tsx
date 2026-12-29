import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import type { VehicleModelDetail } from '../../data/catalog';
import { cn } from '../../lib/cn';
import { buttonStyles } from '../ui/Button';
import { Container } from '../ui/Section';

/** Exact timestamp (s) where camry-2025-sizzle.mp4 transitions into the solid white Toyota logo end-card. */
const WHITE_END_CARD_START_SEC = 54.15;

export function BrandFilmSection({ model }: { model: VehicleModelDetail }) {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [userPaused, setUserPaused] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isLightFrame, setIsLightFrame] = useState(false);
  const [inView, setInView] = useState(false);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Chỉ bắt đầu kết nối luồng video khi khách cuộn lại gần (tránh kéo dữ liệu 37MB lúc vừa vào Trang chủ)
  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoadVideo(true);
      return;
    }
    const loadObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoadVideo(true);
          loadObserver.disconnect();
        }
      },
      { rootMargin: '420px 0px' },
    );
    loadObserver.observe(node);
    return () => loadObserver.disconnect();
  }, []);

  // Auto-pause when scrolled offscreen so neither video nor sound runs out of view.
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
    if (!video || !shouldLoadVideo) return;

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
  }, [inView, userPaused, reducedMotion, shouldLoadVideo]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
    if (!isMuted) {
      video.volume = 0.85;
    }
  }, [isMuted]);

  // Only spin up frame-accurate rAF tracking during the final 4s approaching the white end-card (53.0s..57.0s)
  // to avoid 60fps JS wakeups across the other 53s of playback!
  const [nearEndCard, setNearEndCard] = useState(false);

  useEffect(() => {
    if (!isPlaying || !nearEndCard) return;
    let rafId = 0;
    const tick = () => {
      const video = videoRef.current;
      if (video) {
        const t = video.currentTime;
        const light = t >= WHITE_END_CARD_START_SEC;
        setIsLightFrame((prev) => (prev === light ? prev : light));
        if (t < 52.5) {
          setNearEndCard(false);
          return;
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, nearEndCard]);

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const t = video.currentTime;
    const light = t >= WHITE_END_CARD_START_SEC;
    setIsLightFrame((prev) => (prev === light ? prev : light));
    const approaching = t >= 53.0;
    setNearEndCard((prev) => (prev === approaching ? prev : approaching));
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

  const handleToggleMute = useCallback(() => {
    const video = videoRef.current;
    setIsMuted((prev) => {
      const next = !prev;
      if (video) {
        video.muted = next;
        if (!next) {
          video.volume = 0.85;
          if (video.paused) {
            setUserPaused(false);
            video.play().catch(() => {});
          }
        }
      }
      return next;
    });
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Phim giới thiệu Toyota tại Mekong Auto"
      className="relative w-full overflow-hidden border-t border-white/10 bg-black text-white"
    >
      {/* Full-bleed native 1080p 16:9 video frame fitted cleanly inside one viewport */}
      <div className="relative mx-auto aspect-[16/10] w-full max-h-[calc(100svh-76px)] min-h-[300px] overflow-hidden bg-black sm:aspect-[16/9] sm:min-h-[440px]">
        <video
          ref={videoRef}
          src={shouldLoadVideo ? '/videos/camry-2025-sizzle.mp4' : undefined}
          poster="/images/vehicles/camry/hero/hero-camry.webp"
          muted={isMuted}
          loop
          playsInline
          preload={shouldLoadVideo ? 'metadata' : 'none'}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={handleTimeUpdate}
          className="h-full w-full object-cover object-center"
        />

        {/* Dynamic bottom overlay: crisp white on dark/action scenes, automatically flips to Obsidian Ink on white Toyota end-card */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 pb-6 sm:pb-9 lg:pb-11">
          <Container>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="pointer-events-auto max-w-md lg:max-w-lg">
                <p
                  className={cn(
                    'text-[11px] font-bold tracking-[0.22em] uppercase transition-colors duration-300 sm:text-[12px]',
                    isLightFrame
                      ? 'text-brand-600'
                      : 'text-white/90 [text-shadow:0_1px_12px_rgba(0,0,0,0.9)]',
                  )}
                >
                  MEKONG AUTO · TOYOTA 3S
                </p>
                <h2
                  className={cn(
                    'mt-2 text-2xl leading-[1.06] font-extrabold tracking-[-0.03em] transition-colors duration-300 sm:text-4xl lg:text-[42px]',
                    isLightFrame
                      ? 'text-ink'
                      : 'text-white [text-shadow:0_2px_20px_rgba(0,0,0,0.92)]',
                  )}
                >
                  Mọi chi tiết, theo ý bạn.
                </h2>
                <p
                  className={cn(
                    'mt-2.5 hidden max-w-md text-[14px] leading-relaxed transition-colors duration-300 sm:block sm:text-[15px]',
                    isLightFrame
                      ? 'text-ink/70'
                      : 'text-white/90 [text-shadow:0_1px_14px_rgba(0,0,0,0.95)]',
                  )}
                >
                  Từ thiết kế khí động học đến vận hành Hybrid êm ái — trải nghiệm thực tế tại Biên Hòa.
                </p>

                <div className="mt-4 sm:mt-5">
                  <Link
                    to={`/customer/vehicles/${model.modelCode}`}
                    className={buttonStyles({
                      variant: isLightFrame ? 'primary' : 'light',
                      size: 'sm',
                      className: cn(
                        'h-10.5 px-6 text-[13.5px] sm:h-11',
                        isLightFrame
                          ? 'shadow-[0_8px_24px_rgba(10,12,16,0.16)]'
                          : 'shadow-[0_8px_26px_rgba(0,0,0,0.45)]',
                      ),
                    })}
                  >
                    Cấu hình của bạn
                    <ArrowRight size={15} />
                  </Link>
                </div>
              </div>

              {/* Bottom-right controls (swapped order): Play/Pause on left, Audio Mute/Unmute on right */}
              <div className="pointer-events-auto flex items-center gap-2 self-start sm:self-end">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? 'Tạm dừng video' : 'Phát video'}
                  className={cn(
                    'inline-flex size-10 cursor-pointer items-center justify-center rounded-full border backdrop-blur-md transition-all duration-300',
                    isLightFrame
                      ? 'border-ink/15 bg-mist text-ink hover:border-ink hover:bg-ink hover:text-white'
                      : 'border-white/25 bg-black/45 text-white hover:border-white hover:bg-white hover:text-ink',
                  )}
                >
                  {isPlaying ? <Pause size={15} /> : <Play size={15} className="translate-x-[1px]" />}
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                  aria-pressed={!isMuted}
                  className={cn(
                    'inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[12px] font-semibold backdrop-blur-md transition-all duration-300',
                    isLightFrame
                      ? isMuted
                        ? 'border-ink/15 bg-mist text-ink hover:border-ink hover:bg-ink hover:text-white'
                        : 'border-ink bg-ink text-white shadow-xs hover:bg-ink-3'
                      : isMuted
                        ? 'border-white/25 bg-black/45 text-white hover:border-white hover:bg-white hover:text-ink'
                        : 'border-white bg-white text-ink shadow-xs hover:bg-brand-50',
                  )}
                >
                  {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  <span className="hidden sm:inline">{isMuted ? 'Bật âm thanh' : 'Đang bật tiếng'}</span>
                </button>
              </div>
            </div>
          </Container>
        </div>
      </div>
    </section>
  );
}
