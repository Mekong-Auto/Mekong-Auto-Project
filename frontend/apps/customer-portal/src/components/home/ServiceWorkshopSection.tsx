import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  FileCheck2,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import { maintenancePackages } from '../../data/content';
import { formatVND } from '../../lib/format';
import { cn } from '../../lib/cn';
import { buttonStyles } from '../ui/Button';
import { Container, Eyebrow } from '../ui/Section';
import { Reveal } from '../ui/Reveal';

const CUSTOMER_PROMISES = [
  {
    key: 'transparent',
    tag: 'Minh bạch',
    title: 'Báo giá rõ ràng trước khi sửa',
    detail: 'Mọi hạng mục và chi phí đều được bạn duyệt trước khi thực hiện — không tự ý phát sinh.',
    linkLabel: 'Xem bảng giá dịch vụ',
    linkTo: '/customer/service-prices',
    Icon: FileCheck2,
  },
  {
    key: 'ontime',
    tag: '25 khoang 3S',
    title: 'Đúng giờ đã hẹn',
    detail: 'Đặt trước giữ sẵn khoang và cố vấn, vào xưởng là làm ngay và theo dõi tiến độ trực tiếp trên điện thoại.',
    linkLabel: 'Theo dõi xe đang sửa',
    linkTo: '/customer/repair-tracking',
    Icon: Timer,
  },
  {
    key: 'vin',
    tag: 'Chính hãng',
    title: 'Phụ tùng chính hiệu & Sổ VIN',
    detail: '100% vật tư chính hãng Toyota cùng toàn bộ lịch sử bảo dưỡng lưu điện tử trọn đời theo số khung.',
    linkLabel: 'Tra cứu hồ sơ VIN',
    linkTo: '/customer/vin-lookup',
    Icon: ShieldCheck,
  },
];

/** Smoothly rolls displayed VND amount when customer switches maintenance milestones. */
function useRollingNumber(target: number, durationMs = 360) {
  const [value, setValue] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      currentRef.current = target;
      setValue(target);
      return;
    }

    const from = currentRef.current;
    const diff = target - from;
    if (diff === 0) return;

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round((from + diff * eased) / 1000) * 1000;
      currentRef.current = t >= 1 ? target : next;
      setValue(currentRef.current);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return value;
}

export function ServiceWorkshopSection() {
  const [activePromise, setActivePromise] = useState<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(1); // Default to popular 10.000 km milestone
  const cardRef = useRef<HTMLDivElement>(null);

  const activePkg = maintenancePackages[activeIndex] ?? maintenancePackages[0];
  const animatedPrice = useRollingNumber(activePkg.price);

  const handleCardPointerMove = (e: MouseEvent<HTMLDivElement>) => {
    const node = cardRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    node.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    node.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <section
      aria-label="Dịch vụ bảo dưỡng xưởng 3S tại Mekong Auto"
      className="relative overflow-hidden bg-ink py-14 text-white sm:py-18 lg:py-20"
    >
      {/* Delicate ambient Cobalt halo behind the right-hand showcase card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(48% 55% at 75% 50%, rgba(36, 85, 235, 0.14) 0%, rgba(10, 12, 16, 0) 72%)',
        }}
      />

      <Container className="relative z-10">
        <div className="grid gap-10 lg:grid-cols-[0.96fr_1.04fr] lg:items-center lg:gap-14">
          {/* LEFT COLUMN: Calm Headline + Zero-Shift Interactive Accordion Promises */}
          <Reveal>
            <Eyebrow tone="light" className="text-brand-300">
              Dịch vụ bảo dưỡng 3S
            </Eyebrow>
            <h2 className="mt-2.5 text-3xl leading-[1.06] font-extrabold tracking-[-0.03em] sm:text-4xl lg:text-[40px]">
              Rõ giá trước khi đến.
              <br />
              An tâm từng kilomet.
            </h2>
            <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-white/60">
              Đặt lịch trực tuyến trong 60 giây, xem trước chi phí và thời gian chờ, rồi theo dõi
              tiến độ xe ngay trên điện thoại.
            </p>

            {/* Fixed desktop height slot guarantees 0.0px vertical shift of the section or CTAs on hover */}
            <div
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') setActivePromise(null);
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setActivePromise(null);
                }
              }}
              className="mt-6 lg:h-[238px]"
            >
              <div className="divide-y divide-white/10 border-y border-white/10">
                {CUSTOMER_PROMISES.map((item, idx) => {
                  const isOpen = idx === activePromise;
                  const Icon = item.Icon;
                  return (
                    <div
                      key={item.key}
                      onPointerEnter={(e) => {
                        if (e.pointerType === 'mouse') setActivePromise(idx);
                      }}
                      className="group relative"
                    >
                      {/* Animated Cobalt top-edge glow hairline when active */}
                      <span
                        aria-hidden="true"
                        className={cn(
                          'pointer-events-none absolute inset-x-0 -top-px h-px origin-left bg-gradient-to-r from-brand-400 via-brand-300/60 to-transparent transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                          isOpen ? 'scale-x-100' : 'scale-x-0',
                        )}
                      />

                      <button
                        type="button"
                        onClick={() => setActivePromise((prev) => (prev === idx ? null : idx))}
                        aria-expanded={isOpen}
                        className="flex w-full cursor-pointer items-center justify-between gap-4 py-3 text-left outline-none"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={cn(
                              'inline-flex size-7 shrink-0 items-center justify-center rounded-full border transition-all duration-300',
                              isOpen
                                ? 'border-brand-400/50 bg-brand-500/20 text-brand-300 shadow-[0_0_14px_rgba(59,109,246,0.35)]'
                                : 'border-white/10 bg-white/[0.03] text-white/45 group-hover:border-white/25 group-hover:text-white/80',
                            )}
                          >
                            <Icon size={14} />
                          </span>
                          <span
                            className={cn(
                              'text-[14px] font-bold tracking-[-0.01em] transition-all duration-300',
                              isOpen
                                ? 'translate-x-0.5 text-white'
                                : 'text-white/60 group-hover:translate-x-0.5 group-hover:text-white/90',
                            )}
                          >
                            {item.title}
                          </span>
                        </div>

                        <span
                          className={cn(
                            'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase transition-all duration-300',
                            isOpen
                              ? 'bg-white/10 text-brand-200'
                              : 'bg-transparent text-white/35 group-hover:text-white/60',
                          )}
                        >
                          {item.tag}
                        </span>
                      </button>

                      {/* Smooth zero-jank grid-row reveal */}
                      <div
                        className={cn(
                          'grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                        )}
                      >
                        <div className="overflow-hidden">
                          <div className="pb-3 pl-[40px] pr-2">
                            <p className="text-[12.5px] leading-snug text-white/60">{item.detail}</p>
                            <Link
                              to={item.linkTo}
                              tabIndex={isOpen ? 0 : -1}
                              className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-bold text-brand-300 transition-colors hover:text-white"
                            >
                              {item.linkLabel}
                              <ArrowUpRight size={12} />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/customer/service-bookings" className={buttonStyles({ variant: 'light' })}>
                Đặt lịch bảo dưỡng
                <ArrowRight size={16} />
              </Link>
              <Link
                to="/customer/repair-tracking"
                className={buttonStyles({ variant: 'outlineLight' })}
              >
                Theo dõi xe đang sửa
              </Link>
            </div>
          </Reveal>

          {/* RIGHT COLUMN: Single Minimalist Interactive Milestone Card with Soft Cursor Glow */}
          <Reveal delay={120}>
            <div
              ref={cardRef}
              onMouseMove={handleCardPointerMove}
              className="group/card relative overflow-hidden rounded-[28px] border border-white/12 bg-gradient-to-b from-white/[0.065] via-white/[0.03] to-white/[0.015] p-5 shadow-[0_28px_72px_rgba(0,0,0,0.48)] backdrop-blur-xl sm:p-7"
            >
              {/* Soft pointer-following studio sheen (pure CSS variables, zero re-renders) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"
                style={{
                  background:
                    'radial-gradient(320px circle at var(--mx, 50%) var(--my, 30%), rgba(96, 145, 250, 0.14), transparent 70%)',
                }}
              />

              {/* Top quiet header */}
              <div className="relative z-10 flex items-center justify-between gap-4">
                <p className="text-[10.5px] font-bold tracking-[0.18em] text-white/50 uppercase">
                  Chọn mốc bảo dưỡng của bạn
                </p>
                <Link
                  to="/customer/service-prices"
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-white/60 transition-colors hover:text-white"
                >
                  Bảng giá
                  <ArrowUpRight size={13} />
                </Link>
              </div>

              {/* Smooth Gliding Segmented Pill Switcher */}
              <div
                role="tablist"
                aria-label="Các mốc bảo dưỡng định kỳ"
                className="relative z-10 mt-3.5 grid grid-cols-4 rounded-full border border-white/10 bg-black/45 p-1"
              >
                {/* Sliding crisp white highlight pill */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/4)] rounded-full bg-white shadow-[0_4px_16px_rgba(0,0,0,0.35)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                  style={{ transform: `translate3d(${activeIndex * 100}%, 0, 0)` }}
                />

                {maintenancePackages.map((pkg, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveIndex(idx)}
                      className={cn(
                        'relative z-10 cursor-pointer whitespace-nowrap rounded-full px-1 py-2 text-center text-[11px] font-bold tabular-nums transition-colors duration-300 sm:text-[12.5px]',
                        selected ? 'text-ink' : 'text-white/60 hover:text-white',
                      )}
                    >
                      {pkg.label}
                    </button>
                  );
                })}
              </div>

              {/* Price & Time Hero Display */}
              <div className="relative z-10 mt-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
                <div>
                  <p className="text-[10.5px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                    Chi phí dự kiến · Mốc {activePkg.label}
                  </p>
                  <p className="mt-1.5 text-[30px] leading-none font-extrabold tracking-[-0.035em] text-white tabular-nums sm:text-[38px]">
                    {formatVND(animatedPrice)}
                  </p>
                </div>

                <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-[12px] font-semibold text-white/85">
                  <Clock size={13} className="text-brand-300" />
                  <span>{activePkg.duration}</span>
                </div>
              </div>

              {/* Clean Staggered Included Service Items */}
              <div key={activePkg.id} className="rise-in relative z-10 mt-5 min-h-[104px]">
                <p className="text-[10.5px] font-bold tracking-[0.16em] text-white/45 uppercase">
                  Bao gồm trong mốc này
                </p>
                <ul className="mt-3 space-y-2">
                  {activePkg.items.map((item) => (
                    <li key={item} className="flex items-center gap-2.5 text-[13.5px] text-white/85">
                      <Check size={14} className="shrink-0 text-brand-300" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Quiet Reassuring Footer */}
              <div className="relative z-10 mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <span className="inline-flex items-center gap-2 text-[11.5px] text-white/50">
                  <ShieldCheck size={14} className="text-emerald-400" />
                  Miễn phí kiểm tra tổng quát &amp; rửa xe
                </span>
                <Link
                  to="/customer/service-bookings"
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-white transition-colors hover:text-brand-300"
                >
                  Đặt mốc {activePkg.label}
                  <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
