import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Package, Sparkles, Wrench } from 'lucide-react';
import { pillars } from '../../data/content';
import { cn } from '../../lib/cn';
import { Container, SectionHeading } from '../ui/Section';
import { Reveal } from '../ui/Reveal';

interface PillarVisualConfig {
  image: string;
  imageAlt: string;
  objectPosition: string;
  eyebrow: string;
  ctaLabel: string;
  ctaHref: string;
  Icon: typeof Sparkles;
}

const PILLAR_VISUALS: Record<string, PillarVisualConfig> = {
  Sales: {
    image: '/images/pillars/pillar-sales.webp?v=2',
    imageAlt: 'Tư vấn viên Mekong Auto bắt tay bàn giao xe mới tại showroom 3S',
    objectPosition: 'object-[46%_22%]',
    eyebrow: 'S1 · Kinh doanh xe',
    ctaLabel: 'Khám phá dòng xe',
    ctaHref: '/customer/vehicles',
    Icon: Sparkles,
  },
  Service: {
    image: '/images/pillars/pillar-service.webp?v=2',
    imageAlt: 'Kỹ thuật viên kiểm tra khoang động cơ trong xưởng dịch vụ 3S hiện đại',
    objectPosition: 'object-[48%_45%]',
    eyebrow: 'S2 · Dịch vụ xưởng',
    ctaLabel: 'Đặt lịch bảo dưỡng',
    ctaHref: '/customer/service-bookings',
    Icon: Wrench,
  },
  Parts: {
    image: '/images/pillars/pillar-parts.webp?v=2',
    imageAlt: 'Cận cảnh cụm đĩa phanh và phụ tùng cơ khí chính hãng sắc nét',
    objectPosition: 'object-[45%_54%]',
    eyebrow: 'S3 · Phụ tùng chính hãng',
    ctaLabel: 'Tra cứu phụ tùng',
    ctaHref: '/customer/parts',
    Icon: Package,
  },
};

const DEFAULT_PILLAR_INDEX = 1;

export function PillarsSection() {
  const [activeIndex, setActiveIndex] = useState(DEFAULT_PILLAR_INDEX);

  return (
    <section
      aria-label="Hệ sinh thái 3S tại Mekong Auto"
      className="bg-white py-20 sm:py-28"
    >
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Vì sao chọn Mekong Auto"
            title="Một điểm đến, trọn vẹn 3S"
            description="Bán xe, dịch vụ và phụ tùng không còn là ba quầy riêng biệt. Chúng tôi vận hành chúng trên cùng một hồ sơ xe, để bạn không phải kể lại câu chuyện của mình mỗi lần quay lại."
          />
        </Reveal>

        <Reveal delay={100}>
          {/* Horizontal Expanding Accordion on desktop/tablet; smooth vertical accordion on mobile */}
          <div
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') {
                setActiveIndex(DEFAULT_PILLAR_INDEX);
              }
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setActiveIndex(DEFAULT_PILLAR_INDEX);
              }
            }}
            className="mt-12 flex flex-col gap-3.5 md:h-[500px] md:flex-row lg:h-[540px]"
          >
            {pillars.map((pillar, index) => {
              const isActive = index === activeIndex;
              const visual = PILLAR_VISUALS[pillar.key] ?? PILLAR_VISUALS.Sales;
              const Icon = visual.Icon;

              return (
                <article
                  key={pillar.key}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') {
                      setActiveIndex(index);
                    }
                  }}
                  onFocus={() => setActiveIndex(index)}
                  onClick={() => setActiveIndex(index)}
                  tabIndex={0}
                  role="region"
                  aria-label={`${pillar.no} ${pillar.title}`}
                  aria-expanded={isActive}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveIndex(index);
                    }
                  }}
                  className={cn(
                    'group relative cursor-pointer overflow-hidden rounded-[26px] bg-ink text-white outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 motion-reduce:transition-none',
                    'transition-[flex-grow,flex-basis,height,min-height] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]',
                    // Mobile height expand vs Desktop horizontal flex push
                    isActive
                      ? 'min-h-[410px] md:h-full md:min-h-0 md:flex-[2.3]'
                      : 'h-[132px] md:h-full md:flex-[1]',
                  )}
                >
                  {/* Full-bleed Photoreal 3S Dealership Image */}
                  <img
                    src={visual.image}
                    alt={visual.imageAlt}
                    loading="lazy"
                    className={cn(
                      'absolute inset-0 size-full object-cover transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                      visual.objectPosition,
                      isActive
                        ? 'scale-100 brightness-[0.96]'
                        : 'scale-[1.07] brightness-[0.78] group-hover:brightness-[0.86]',
                    )}
                  />

                  {/* Clean bottom-anchored readability gradient — keeps upper faces & dealership bright */}
                  <div
                    aria-hidden="true"
                    className={cn(
                      'pointer-events-none absolute inset-0 transition-opacity duration-500',
                      isActive
                        ? 'bg-gradient-to-t from-ink/92 via-ink/42 to-ink/8'
                        : 'bg-gradient-to-t from-ink/90 via-ink/30 to-ink/10',
                    )}
                  />

                  {/* Top subtle index & pillar badge */}
                  <div className="pointer-events-none absolute inset-x-5 top-5 z-10 flex items-center justify-between sm:inset-x-6 sm:top-6">
                    <span
                      className={cn(
                        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold tracking-[0.12em] uppercase backdrop-blur-md transition-colors duration-300',
                        isActive
                          ? 'border-white/25 bg-white/16 text-white'
                          : 'border-white/15 bg-ink/40 text-white/80',
                      )}
                    >
                      <Icon size={13} className={isActive ? 'text-brand-300' : 'text-white/75'} />
                      <span>{pillar.no}</span>
                    </span>

                    <span
                      className={cn(
                        'hidden text-[11px] font-bold tracking-[0.16em] text-white/70 uppercase transition-opacity duration-300 md:inline',
                        isActive ? 'opacity-100' : 'opacity-0',
                      )}
                    >
                      {visual.eyebrow}
                    </span>
                  </div>

                  {/* Bottom content stage */}
                  <div className="absolute inset-x-0 bottom-0 z-10 p-5 sm:p-7 lg:p-8">
                    {/* Always-visible heading (smoothly scales up when expanded) */}
                    <h3
                      className={cn(
                        'font-extrabold tracking-[-0.025em] text-white transition-all duration-500 [text-shadow:0_2px_16px_rgba(0,0,0,0.55)]',
                        isActive
                          ? 'text-2xl leading-[1.1] sm:text-[28px] lg:text-[32px]'
                          : 'text-[18px] leading-snug md:text-[19px] lg:text-[21px]',
                      )}
                    >
                      {pillar.title}
                    </h3>

                    {/* Smooth zero-reflow expandable detail panel (fixed inner min-w prevents squished text!) */}
                    <div
                      className={cn(
                        'grid transition-[grid-template-rows,opacity,margin] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                        isActive
                          ? 'mt-3 grid-rows-[1fr] opacity-100 delay-100'
                          : 'mt-0 grid-rows-[0fr] opacity-0 delay-0',
                      )}
                    >
                      <div className="overflow-hidden">
                        <div className="w-full md:min-w-[390px] lg:min-w-[480px]">
                          <p className="max-w-lg text-[13.5px] leading-relaxed text-white/82 sm:text-[14.5px]">
                            {pillar.description}
                          </p>

                          <div className="mt-4 flex flex-wrap gap-2">
                            {pillar.points.map((point) => (
                              <span
                                key={point}
                                className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/10 px-3 py-1 text-[12px] font-medium text-white backdrop-blur-md"
                              >
                                <Check size={13} className="shrink-0 text-brand-300" />
                                {point}
                              </span>
                            ))}
                          </div>

                          <div className="mt-5">
                            <Link
                              to={visual.ctaHref}
                              onClick={(e) => e.stopPropagation()}
                              tabIndex={isActive ? 0 : -1}
                              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13px] font-bold text-ink shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-all duration-200 hover:bg-brand-50"
                            >
                              <span>{visual.ctaLabel}</span>
                              <ArrowRight size={15} />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
