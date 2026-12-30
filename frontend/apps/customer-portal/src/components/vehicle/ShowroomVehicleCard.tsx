import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Fuel,
  Gauge,
  Info,
  MapPin,
  Scale,
  Settings2,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '../../lib/cn';
import { formatVND } from '../../lib/format';
import {
  getColorFamily,
  type CatalogListingItem,
  type ColorFamily,
} from './catalogListings';

interface ShowroomVehicleCardProps {
  item: CatalogListingItem;
  preferredColorFamily: ColorFamily | null;
  isCompared: boolean;
  compareDisabled: boolean;
  onToggleCompare: (id: string) => void;
}

const RETRACT_MS = 500;
const HOVER_OPEN_DELAY_MS = 140;

export function ShowroomVehicleCard({
  item,
  preferredColorFamily,
  isCompared,
  compareDisabled,
  onToggleCompare,
}: ShowroomVehicleCardProps) {
  const { model, trim } = item;

  const [manualColorCode, setManualColorCode] = useState<string | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [priceInfoOpen, setPriceInfoOpen] = useState(false);

  // Giữ z-index cao (elevated) suốt thời gian thu ngăn mở rộng để thẻ thu lên mượt mà trước hàng dưới thay vì biến mất đột ngột!
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [elevated, setElevated] = useState(false);
  const [galleryWarm, setGalleryWarm] = useState(false);
  const retractTimerRef = useRef<number | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const infoRef = useRef<HTMLDivElement>(null);

  const activeColor = useMemo(() => {
    if (manualColorCode) {
      const picked = trim.colors.find((c) => c.code === manualColorCode);
      if (picked) return picked;
    }
    if (preferredColorFamily) {
      const matched = trim.colors.find((c) => getColorFamily(c) === preferredColorFamily);
      if (matched) return matched;
    }
    return trim.colors.find((c) => c.code === item.defaultColorCode) ?? trim.colors[0];
  }, [item.defaultColorCode, manualColorCode, preferredColorFamily, trim.colors]);

  // Chỉ mount những màu đã/đang hiển thị để không dội 70+ request ảnh cùng lúc, vẫn cross-fade mượt 100% khi đổi màu.
  const [mountedColorCodes, setMountedColorCodes] = useState<string[]>(() =>
    activeColor ? [activeColor.code] : [],
  );

  useEffect(() => {
    if (!activeColor) return;
    setMountedColorCodes((prev) =>
      prev.includes(activeColor.code) ? prev : [...prev, activeColor.code],
    );
  }, [activeColor]);

  useEffect(() => {
    setManualColorCode(null);
    setSlideIndex(0);
  }, [preferredColorFamily]);

  useEffect(() => {
    return () => {
      if (retractTimerRef.current !== null) {
        window.clearTimeout(retractTimerRef.current);
      }
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!priceInfoOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (infoRef.current && !infoRef.current.contains(event.target as Node)) {
        setPriceInfoOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPriceInfoOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [priceInfoOpen]);

  const openDrawerNow = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (retractTimerRef.current !== null) {
      window.clearTimeout(retractTimerRef.current);
      retractTimerRef.current = null;
    }
    setGalleryWarm(true);
    setElevated(true);
    setDrawerOpen(true);
  };

  const scheduleOpenDrawer = () => {
    if (retractTimerRef.current !== null) {
      window.clearTimeout(retractTimerRef.current);
      retractTimerRef.current = null;
    }
    if (drawerOpen) return;
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
    }
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      openDrawerNow();
    }, HOVER_OPEN_DELAY_MS);
  };

  const closeDrawer = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    setDrawerOpen(false);
    if (retractTimerRef.current !== null) {
      window.clearTimeout(retractTimerRef.current);
    }
    retractTimerRef.current = window.setTimeout(() => {
      setElevated(false);
      retractTimerRef.current = null;
    }, RETRACT_MS);
  };

  const totalSlides = 1 + item.galleryPhotos.length;
  const slideLabels = useMemo(
    () => [activeColor?.name ?? 'Studio', ...item.galleryPhotos.map((p) => p.label)],
    [activeColor?.name, item.galleryPhotos],
  );

  const colorDelta = activeColor?.priceDelta ?? 0;
  const totalPrice = trim.price + colorDelta;
  const detailUrl = `/customer/vehicles/${model.modelCode}?trim=${encodeURIComponent(trim.id)}&color=${encodeURIComponent(activeColor?.code ?? '')}`;

  const goPrev = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setSlideIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  };

  const goNext = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setSlideIndex((prev) => (prev + 1) % totalSlides);
  };

  const expandedDetailsContent = (
    <div className="space-y-3.5 px-5 pt-1 pb-5 sm:px-6 sm:pb-6">
      <div className="flex items-center justify-between gap-2 border-t border-line/80 pt-3.5 text-[12px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
          <span className="size-2 rounded-full bg-emerald-500" />
          Có sẵn trong kho xe
        </span>
        <span className="text-[11.5px] font-medium text-muted">{item.seatsLabel}</span>
      </div>

      {/* Equipment Highlights (Mercedes bullet drawer style) */}
      <ul className="space-y-1.5 text-[12.5px] text-ink/80">
        {trim.highlights.slice(0, 3).map((hl) => (
          <li key={hl} className="flex items-start gap-2">
            <Check size={13.5} className="mt-0.5 shrink-0 text-ink/55" />
            <span>{hl}</span>
          </li>
        ))}
      </ul>

      {/* Dealer Address Line */}
      <p className="flex items-center gap-1.5 text-[11.5px] text-muted">
        <MapPin size={12.5} className="shrink-0 text-ink/45" />
        <span className="truncate">Mekong Auto 3S · 123 Quốc lộ 1A, Biên Hòa</span>
      </p>

      {/* Primary / Secondary Action Buttons */}
      <div className="flex items-center gap-2 pt-1">
        <Link
          to={detailUrl}
          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-[12.5px] font-semibold text-white transition-colors hover:bg-ink-3"
        >
          Xem chi tiết
          <ArrowRight size={14} />
        </Link>
        <Link
          to={`/customer/test-drives?model=${encodeURIComponent(model.modelCode)}`}
          className="inline-flex h-10 items-center justify-center rounded-full border border-ink/18 px-3.5 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink hover:bg-mist"
        >
          Lái thử
        </Link>
      </div>
    </div>
  );

  return (
    <div
      onMouseEnter={scheduleOpenDrawer}
      onMouseLeave={closeDrawer}
      onFocus={openDrawerNow}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          closeDrawer();
        }
      }}
      className={cn(
        'group relative h-full',
        priceInfoOpen ? 'z-40' : drawerOpen ? 'z-30' : elevated ? 'z-20' : 'z-10',
      )}
    >
      <article
        className={cn(
          'relative flex h-full flex-col rounded-[20px] border bg-white transition-[border-color,box-shadow] duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
          drawerOpen
            ? 'border-ink/20 lg:shadow-[0_12px_36px_-8px_rgba(10,12,16,0.14)]'
            : elevated
              ? 'border-ink/14 lg:shadow-[0_8px_24px_-8px_rgba(10,12,16,0.08)]'
              : 'border-line/85',
        )}
      >
        {/* Studio / Gallery Media Header with Weighted Smooth Horizontal Slide Track + Paint Cross-Fade */}
        <div className="relative overflow-hidden rounded-t-[19px] bg-[#f4f4f4]">
          <Link to={detailUrl} className="block aspect-[3/2] w-full overflow-hidden">
            <div
              className="flex h-full transition-transform duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ transform: `translate3d(-${slideIndex * 100}%, 0, 0)` }}
            >
              {/* Slide 0: On-demand stacked paint cutouts — fast 1-image initial load + silky cross-fade on swatch click */}
              <div className="relative h-full w-full shrink-0">
                {trim.colors
                  .filter(
                    (c) =>
                      c.code === activeColor?.code || mountedColorCodes.includes(c.code),
                  )
                  .map((colorOption) => {
                    const isActiveColor = colorOption.code === activeColor?.code;
                    return (
                      <img
                        key={colorOption.code}
                        src={colorOption.image}
                        alt={`${item.displayTitle} — màu ${colorOption.name}`}
                        decoding="async"
                        className={cn(
                          'pointer-events-none absolute inset-0 size-full object-contain px-4 pt-5 pb-3 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                          isActiveColor
                            ? 'scale-100 opacity-100 group-hover:scale-[1.03]'
                            : 'scale-[0.985] opacity-0',
                        )}
                      />
                    );
                  })}
              </div>

              {/* Slides 1..3: Preload gently once card is hovered/engaged so initial page load stays ultra-snappy */}
              {item.galleryPhotos.map((photo, idx) => (
                <div
                  key={`${photo.src}-${idx}`}
                  className="relative h-full w-full shrink-0 overflow-hidden"
                >
                  {galleryWarm || slideIndex === idx + 1 ? (
                    <img
                      src={photo.src}
                      alt={photo.alt}
                      decoding="async"
                      className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                  ) : null}
                </div>
              ))}
            </div>
          </Link>

          {/* Subtle Top-Left Tag (Hybrid / Legender / Mới 2026) */}
          <div className="pointer-events-none absolute top-3.5 left-3.5 flex items-center gap-1.5">
            {item.tag ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-ink/8 bg-white/92 px-2.5 py-1 text-[10.5px] font-bold tracking-[0.06em] text-ink uppercase shadow-xs backdrop-blur-sm">
                {item.fuelType === 'Hybrid' ? <Zap size={11} className="text-brand-600" /> : null}
                {item.tag}
              </span>
            ) : null}
          </div>

          {/* Top-Right Quick Compare Pill */}
          <button
            type="button"
            onClick={() => onToggleCompare(item.id)}
            disabled={!isCompared && compareDisabled}
            aria-pressed={isCompared}
            title={
              !isCompared && compareDisabled
                ? 'Đã chọn tối đa 3 xe để so sánh'
                : isCompared
                  ? 'Bỏ khỏi danh sách so sánh'
                  : 'Thêm vào so sánh'
            }
            className={cn(
              'absolute top-3.5 right-3.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-40',
              isCompared
                ? 'border-ink bg-ink text-white opacity-100 shadow-sm'
                : 'border-ink/10 bg-white/88 text-ink/75 opacity-80 hover:border-ink/30 hover:bg-white hover:text-ink group-hover:opacity-100',
            )}
          >
            {isCompared ? <Check size={12} /> : <Scale size={12} />}
            <span>{isCompared ? 'Đã chọn' : 'So sánh'}</span>
          </button>

          {/* Circular Carousel Arrows */}
          {totalSlides > 1 ? (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label={`Ảnh trước của ${item.displayTitle}`}
                className="absolute top-1/2 left-3 inline-flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-ink/8 bg-white/95 text-ink opacity-0 shadow-[0_6px_18px_rgba(10,12,16,0.14)] transition-all duration-300 hover:scale-105 hover:bg-white focus:opacity-100 group-hover:opacity-100"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label={`Ảnh kế tiếp của ${item.displayTitle}`}
                className="absolute top-1/2 right-3 inline-flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-ink/8 bg-white/95 text-ink opacity-0 shadow-[0_6px_18px_rgba(10,12,16,0.14)] transition-all duration-300 hover:scale-105 hover:bg-white focus:opacity-100 group-hover:opacity-100"
              >
                <ChevronRight size={18} />
              </button>

              {/* Smooth Slide Indicator Dots */}
              <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex items-center justify-center opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                <div className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-ink/60 px-2.5 py-1 backdrop-blur-md">
                  {slideLabels.map((label, idx) => (
                    <button
                      key={`${label}-${idx}`}
                      type="button"
                      onClick={() => setSlideIndex(idx)}
                      aria-label={`Xem góc ảnh: ${label}`}
                      className={cn(
                        'h-1.5 cursor-pointer rounded-full transition-all duration-400',
                        idx === slideIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/45 hover:bg-white/75',
                      )}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Clean Resting Card Body */}
        <div className="flex flex-1 flex-col p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
            <span>
              {model.showcaseSegment} · {trim.year}
            </span>
            <span className="text-[11px] font-medium tracking-normal text-muted normal-case">
              {item.consumptionLabel}
            </span>
          </div>

          <Link
            to={detailUrl}
            className="mt-1.5 inline-block text-[18px] leading-snug font-bold tracking-[-0.02em] text-ink decoration-ink/60 decoration-1 underline-offset-4 group-hover:underline"
          >
            {item.displayTitle}
          </Link>

          {/* Inline Characteristics */}
          <dl className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12.5px] text-muted">
            <div className="inline-flex items-center gap-1.5">
              {item.fuelType === 'Hybrid' ? (
                <Zap size={13.5} className="shrink-0 text-brand-600" />
              ) : (
                <Fuel size={13.5} className="shrink-0 text-ink/50" />
              )}
              <dt className="sr-only">Nhiên liệu</dt>
              <dd className="font-medium text-ink/80">{item.fuelType}</dd>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <Gauge size={13.5} className="shrink-0 text-ink/50" />
              <dt className="sr-only">Công suất</dt>
              <dd>{item.powerLabel}</dd>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <Settings2 size={13.5} className="shrink-0 text-ink/50" />
              <dt className="sr-only">Hộp số</dt>
              <dd>{item.transmissionLabel}</dd>
            </div>
          </dl>

          {/* Interactive Paint Swatches */}
          <div className="mt-3.5 flex items-center justify-between gap-2">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="radiogroup"
              aria-label={`Chọn màu sơn ${item.displayTitle}`}
            >
              {trim.colors.map((color) => {
                const selected = color.code === activeColor?.code;
                return (
                  <button
                    key={color.code}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    title={`${color.name}${color.priceDelta ? ` (+${formatVND(color.priceDelta)})` : ''}`}
                    aria-label={`Màu ${color.name}`}
                    onClick={() => {
                      setManualColorCode(color.code);
                      setSlideIndex(0);
                    }}
                    className={cn(
                      'size-4 cursor-pointer rounded-full border transition-transform duration-250 hover:scale-115',
                      selected
                        ? 'scale-110 border-ink ring-2 ring-ink/25 ring-offset-1 ring-offset-white'
                        : 'border-ink/20',
                    )}
                    style={{ backgroundColor: color.hex }}
                  />
                );
              })}
            </div>
            <span className="truncate text-[11.5px] text-muted">{activeColor?.name}</span>
          </div>

          {/* Signature Mercedes Light-Grey Price Panel (#F6F6F6) */}
          <div ref={infoRef} className="relative mt-auto pt-4">
            <div className="rounded-xl bg-[#f6f6f6] px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-muted">Giá niêm yết</span>
                {colorDelta > 0 ? (
                  <span className="text-[11px] font-medium text-muted">
                    Gồm +{Math.round(colorDelta / 1_000_000)} tr màu sơn
                  </span>
                ) : null}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-[19px] leading-none font-extrabold tracking-tight text-ink tabular-nums">
                  {formatVND(totalPrice)}
                </span>
                <button
                  type="button"
                  onClick={() => setPriceInfoOpen((prev) => !prev)}
                  aria-expanded={priceInfoOpen}
                  aria-label="Chi tiết cơ cấu giá niêm yết"
                  className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-ink/55 transition-colors hover:bg-ink/10 hover:text-ink"
                >
                  <Info size={14} />
                </button>
              </div>
            </div>

            {priceInfoOpen ? (
              <div
                role="dialog"
                aria-label="Chi tiết giá bán"
                className="absolute right-0 bottom-full z-40 mb-2 w-72 rounded-2xl border border-line bg-white p-4 text-[12px] shadow-[0_20px_48px_rgba(10,12,16,0.16)]"
              >
                <div className="flex items-center justify-between">
                  <p className="font-bold text-ink">Chi tiết giá niêm yết</p>
                  <button
                    type="button"
                    onClick={() => setPriceInfoOpen(false)}
                    aria-label="Đóng thông tin giá"
                    className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-mist hover:text-ink"
                  >
                    <X size={13} />
                  </button>
                </div>
                <div className="mt-2.5 space-y-1.5 border-t border-line/80 pt-2.5 text-ink/80">
                  <div className="flex justify-between gap-3">
                    <span className="text-muted">Giá phiên bản</span>
                    <span className="font-semibold tabular-nums">{formatVND(trim.price)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted">Màu {activeColor?.name}</span>
                    <span className="font-semibold tabular-nums">
                      {colorDelta > 0 ? `+${formatVND(colorDelta)}` : 'Tiêu chuẩn'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 border-t border-line/80 pt-1.5 font-bold text-ink">
                    <span>Tổng giá xe (VAT)</span>
                    <span className="tabular-nums">{formatVND(totalPrice)}</span>
                  </div>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  Giá đã bao gồm VAT, chưa gồm lệ phí trước bạ và chi phí đăng ký biển số tại Đồng
                  Nai.
                </p>
              </div>
            ) : null}
          </div>
        </div>

        {/* Mobile / Touch Inline Footer */}
        <div className="lg:hidden">{expandedDetailsContent}</div>

        {/* Desktop Mercedes-Style Floating Extension Drawer: starts cleanly at exact 20px curve tangent — ZERO square corner poke-through! */}
        <div
          aria-hidden={!drawerOpen}
          className={cn(
            'absolute inset-x-[-1px] top-[calc(100%-20px)] z-20 hidden rounded-b-[20px] border-x border-b bg-white pt-5 lg:grid',
            'transition-[grid-template-rows,border-color,box-shadow] duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
            drawerOpen
              ? 'visible pointer-events-auto grid-rows-[1fr] border-ink/20 shadow-[0_26px_54px_-12px_rgba(10,12,16,0.18)]'
              : elevated
                ? 'visible pointer-events-none grid-rows-[0fr] border-line/85 shadow-[0_12px_28px_-10px_rgba(10,12,16,0.08)]'
                : 'invisible pointer-events-none grid-rows-[0fr] border-transparent shadow-none',
          )}
        >
          <div className="overflow-hidden">
            <div
              className={cn(
                'transition-[opacity,transform] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                drawerOpen ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0',
              )}
            >
              {expandedDetailsContent}
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
