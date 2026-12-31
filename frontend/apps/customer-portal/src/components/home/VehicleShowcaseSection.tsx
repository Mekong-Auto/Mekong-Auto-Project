import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { vehicleModels, type VehicleModelDetail } from '../../data/catalog';
import { cn } from '../../lib/cn';
import { formatPriceShort } from '../../lib/format';
import { buttonStyles } from '../ui/Button';

type ShowcaseCategoryId = 'all' | 'sedan' | 'suv-mpv' | 'pickup';

interface ShowcaseCategory {
  id: ShowcaseCategoryId;
  label: string;
  defaultModelCode: string;
  filter: (model: VehicleModelDetail) => boolean;
}

const SHOWCASE_CATEGORIES: ShowcaseCategory[] = [
  {
    id: 'all',
    label: 'Tất cả',
    defaultModelCode: 'corolla-cross',
    filter: () => true,
  },
  {
    id: 'sedan',
    label: 'Sedan',
    defaultModelCode: 'corolla-altis',
    filter: (m) => m.segment === 'Sedan',
  },
  {
    id: 'suv-mpv',
    label: 'SUV & MPV',
    defaultModelCode: 'innova-cross',
    filter: (m) => m.segment === 'SUV' || m.segment === 'MPV',
  },
  {
    id: 'pickup',
    label: 'Bán tải',
    defaultModelCode: 'hilux',
    filter: (m) => m.segment === 'Bán tải',
  },
];

/** Open studio horizon matching /images/vehicles/showcase/*.webp (tireBaselinePct = 76%) in Mekong mist tones. */
const STAGE_BACKGROUND_STYLE = {
  backgroundColor: '#FFFFFF',
  backgroundImage:
    'linear-gradient(0deg, rgba(255,255,255,0) 30%, rgba(236,238,242,0.52) 30%, rgba(255,255,255,0) 100%)',
} as const;

/** Feathers the outer 4.5% horizontal shadow tail seamlessly without touching bumpers (max 90% width). */
const CAR_SHADOW_FEATHER_MASK = {
  maskImage: 'linear-gradient(90deg, transparent 0%, #000 4.5%, #000 95.5%, transparent 100%)',
  WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, #000 4.5%, #000 95.5%, transparent 100%)',
} as const;

function positiveMod(index: number, length: number): number {
  return ((index % length) + length) % length;
}

export interface VehicleShowcaseSectionProps {
  onActiveModelChange?: (model: VehicleModelDetail) => void;
}

export function VehicleShowcaseSection({ onActiveModelChange }: VehicleShowcaseSectionProps) {
  const baseId = useId();
  const [categoryId, setCategoryId] = useState<ShowcaseCategoryId>('all');

  const activeCategory = useMemo(
    () => SHOWCASE_CATEGORIES.find((c) => c.id === categoryId) ?? SHOWCASE_CATEGORIES[0],
    [categoryId],
  );

  const models = useMemo(() => vehicleModels.filter(activeCategory.filter), [activeCategory]);

  const initialVirtualIndex = useMemo(() => {
    const idx = models.findIndex((m) => m.modelCode === activeCategory.defaultModelCode);
    return idx >= 0 ? idx : 0;
  }, [models, activeCategory.defaultModelCode]);

  const [virtualIndex, setVirtualIndex] = useState<number>(initialVirtualIndex);
  const [dragX, setDragX] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [nearViewport, setNearViewport] = useState<boolean>(false);

  const sectionRef = useRef<HTMLElement>(null);
  const warmedUrlsRef = useRef<Set<string>>(new Set());
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lockedAxis: 'none' | 'x' | 'y';
  } | null>(null);
  const didDragRef = useRef(false);

  const count = models.length;
  const canNavigate = count > 1;
  const activeIndex = count > 0 ? positiveMod(virtualIndex, count) : 0;
  const activeModel = models[activeIndex] ?? vehicleModels[0];

  useEffect(() => {
    onActiveModelChange?.(activeModel);
  }, [activeModel, onActiveModelChange]);

  // Chỉ bật warm-cache khi khách cuộn gần khu vực trưng bày để không tranh băng thông của Hero 3D.
  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '450px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Chỉ warm trước đúng 3 xe lân cận (hiện tại + trước + sau) thay vì tải dồn 8 ảnh cùng lúc.
  useEffect(() => {
    if (!nearViewport || count === 0) return;
    const indices = canNavigate
      ? [activeIndex, positiveMod(activeIndex + 1, count), positiveMod(activeIndex - 1, count)]
      : [activeIndex];
    for (const idx of indices) {
      const url = models[idx]?.showcaseImage;
      if (!url || warmedUrlsRef.current.has(url)) continue;
      warmedUrlsRef.current.add(url);
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
    }
  }, [nearViewport, activeIndex, canNavigate, count, models]);

  const handleSelectCategory = useCallback(
    (nextId: ShowcaseCategoryId) => {
      if (nextId === categoryId) return;
      const nextCategory = SHOWCASE_CATEGORIES.find((c) => c.id === nextId) ?? SHOWCASE_CATEGORIES[0];
      const nextModels = vehicleModels.filter(nextCategory.filter);
      const defaultIdx = nextModels.findIndex((m) => m.modelCode === nextCategory.defaultModelCode);
      setCategoryId(nextId);
      setVirtualIndex(defaultIdx >= 0 ? defaultIdx : 0);
      setDragX(0);
      setIsDragging(false);
    },
    [categoryId],
  );

  const stepBy = useCallback(
    (delta: number) => {
      if (!canNavigate || delta === 0) return;
      setVirtualIndex((prev) => prev + delta);
    },
    [canNavigate],
  );

  const jumpToModelIndex = useCallback(
    (targetIndex: number) => {
      if (!canNavigate) return;
      const current = positiveMod(virtualIndex, count);
      if (targetIndex === current) return;
      let forward = targetIndex - current;
      if (forward > count / 2) forward -= count;
      if (forward < -count / 2) forward += count;
      setVirtualIndex((prev) => prev + forward);
    },
    [canNavigate, count, virtualIndex],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (!canNavigate) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepBy(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepBy(-1);
      }
    },
    [canNavigate, stepBy],
  );

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (!canNavigate) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if ((event.target as HTMLElement | null)?.closest('button')) return;
      didDragRef.current = false;
      dragStateRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lockedAxis: 'none',
      };
    },
    [canNavigate],
  );

  const handlePointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;

    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;

    if (state.lockedAxis === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        state.lockedAxis = 'x';
        didDragRef.current = true;
        setIsDragging(true);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Ignore synthetic pointer capture issues.
        }
      } else {
        state.lockedAxis = 'y';
        return;
      }
    }

    if (state.lockedAxis === 'x') {
      setDragX(dx);
    }
  }, []);

  const finishDrag = useCallback(
    (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      dragStateRef.current = null;

      if (state.lockedAxis === 'x') {
        const dx = cancelled ? 0 : event.clientX - state.startX;
        const threshold = 50;
        if (dx <= -threshold) {
          stepBy(1);
        } else if (dx >= threshold) {
          stepBy(-1);
        }
        try {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        } catch {
          // Ignore release issues.
        }
      }

      setIsDragging(false);
      setDragX(0);
    },
    [stepBy],
  );

  const nameSlotOffsets = useMemo(() => {
    if (count <= 1) return [0];
    if (count === 2) return [-1, 0, 1];
    if (count <= 4) return [-2, -1, 0, 1, 2];
    return [-3, -2, -1, 0, 1, 2, 3];
  }, [count]);

  const maxVisibleNameOffset = count <= 1 ? 0 : count <= 4 ? 1 : 3;
  const stageSlotOffsets = canNavigate ? [-1, 0, 1] : [0];
  const dragProgress = Math.min(1, Math.abs(dragX) / 240);

  return (
    <section
      ref={sectionRef}
      id="models"
      role="region"
      aria-roledescription="carousel"
      aria-label="Trưng bày các dòng xe Toyota tại Mekong Auto"
      onKeyDown={handleKeyDown}
      tabIndex={0}
      className="scroll-mt-16 overflow-x-clip bg-white py-7 outline-none sm:py-8 lg:py-9"
    >
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        Đang hiển thị {activeModel.name}, phân khúc {activeModel.showcaseSegment}, giá niêm yết từ{' '}
        {formatPriceShort(activeModel.priceFrom)} đồng.
      </p>

      {/* 1. Centered Category Pill Switcher (Open layout, Mekong rounded-full Obsidian Ink palette) */}
      <div className="mx-auto flex max-w-[1320px] justify-center px-4 sm:px-8">
        <div
          role="tablist"
          aria-label="Phân khúc xe"
          className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-line/80 bg-mist p-1 no-scrollbar"
        >
          {SHOWCASE_CATEGORIES.map((category) => {
            const isActive = category.id === categoryId;
            return (
              <button
                key={category.id}
                id={`${baseId}-cat-${category.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectCategory(category.id)}
                className={cn(
                  'shrink-0 cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-semibold transition-all duration-200 sm:px-6 sm:py-2 sm:text-[13.5px]',
                  isActive ? 'bg-ink text-white shadow-xs' : 'text-muted hover:text-ink',
                )}
              >
                {category.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Centered Circular Horizontal Model Name Strip (with subtle Mekong Cobalt active underline) */}
      <div
        key={`names-${categoryId}`}
        className="mx-auto mt-4 w-full max-w-[1160px] px-4 sm:mt-5 sm:px-8"
      >
        <div
          role="tablist"
          aria-label="Chọn dòng xe"
          className="relative mx-auto h-9 w-full overflow-hidden [--name-step:142px] sm:[--name-step:186px] lg:[--name-step:212px]"
        >
          {canNavigate ? (
            <>
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-0 z-20 w-12 bg-gradient-to-r from-white via-white/85 to-transparent sm:w-24"
              />
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 right-0 z-20 w-12 bg-gradient-to-l from-white via-white/85 to-transparent sm:w-24"
              />
            </>
          ) : null}

          {nameSlotOffsets.map((offset) => {
            const slotIdx = virtualIndex + offset;
            const model = models[positiveMod(slotIdx, count)];
            if (!model) return null;

            const absOffset = Math.abs(offset);
            const isCenter = offset === 0;
            const isHiddenBuffer = absOffset > maxVisibleNameOffset || (count === 2 && offset === -1);

            return (
              <button
                key={slotIdx}
                type="button"
                role="tab"
                aria-selected={isCenter}
                aria-hidden={isHiddenBuffer}
                tabIndex={isCenter ? 0 : -1}
                disabled={isHiddenBuffer}
                onClick={() => stepBy(offset)}
                style={{
                  transform: `translate3d(calc(-50% + ${offset} * var(--name-step)), -50%, 0)`,
                }}
                className={cn(
                  'absolute top-1/2 left-1/2 flex flex-col items-center whitespace-nowrap uppercase tracking-[0.06em] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                  isHiddenBuffer
                    ? 'pointer-events-none opacity-0'
                    : isCenter
                      ? 'z-10 cursor-default text-[13.5px] font-extrabold text-ink sm:text-[15px]'
                      : absOffset === 1
                        ? 'cursor-pointer text-[12.5px] font-semibold text-muted/65 hover:text-ink sm:text-[14px]'
                        : absOffset === 2
                          ? 'cursor-pointer text-[12px] font-medium text-muted/45 hover:text-ink/75 sm:text-[13.5px]'
                          : 'cursor-pointer text-[11.5px] font-medium text-muted/30 sm:text-[13px]',
                )}
              >
                <span>{model.shortName}</span>
                <span
                  aria-hidden
                  className={cn(
                    'mt-1 h-[2px] rounded-full bg-brand-600 transition-all duration-300',
                    isCenter ? 'w-5 opacity-100' : 'w-0 opacity-0',
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Open Full-Width Studio Cove Side-Profile Stage (Compact scale fits 1366x768 & 1440x900) */}
      <div
        key={`stage-${categoryId}`}
        style={STAGE_BACKGROUND_STYLE}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
        className={cn(
          'relative mt-2 w-full overflow-hidden select-none touch-pan-y sm:mt-2.5',
          canNavigate && (isDragging ? 'cursor-grabbing' : 'cursor-grab'),
        )}
      >
        <div className="relative mx-auto flex w-full max-w-[1360px] items-center justify-center px-10 sm:px-16 lg:px-20">
          {/* Left Circular Chevron Button (Mekong Obsidian hover) */}
          {canNavigate ? (
            <button
              type="button"
              onClick={() => stepBy(-1)}
              aria-label="Xem mẫu xe trước"
              className="absolute top-1/2 left-2 z-20 inline-flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white text-ink shadow-2xs transition-all duration-200 hover:border-ink hover:bg-ink hover:text-white active:scale-95 sm:left-6 sm:size-11 lg:left-10"
            >
              <ChevronLeft className="size-4.5 sm:size-5" strokeWidth={1.9} />
            </button>
          ) : null}

          {/* Compact Sliding Side-Profile Car Viewport (640-690px -> ~340-365px tall) */}
          <div className="relative mx-auto aspect-[904/480] w-full max-w-[640px] lg:max-w-[670px] xl:max-w-[710px]">
            {stageSlotOffsets.map((offset) => {
              const slotIdx = virtualIndex + offset;
              const model = models[positiveMod(slotIdx, count)];
              if (!model) return null;

              const isCenter = offset === 0;
              const isIncomingDragTarget =
                isDragging && ((dragX < 0 && offset === 1) || (dragX > 0 && offset === -1));

              const slideOpacity = isCenter
                ? isDragging
                  ? Math.max(0.45, 1 - dragProgress * 0.55)
                  : 1
                : isIncomingDragTarget
                  ? Math.min(0.85, dragProgress * 0.9)
                  : 0;

              return (
                <div
                  key={slotIdx}
                  aria-hidden={!isCenter}
                  style={{
                    transform: `translate3d(calc(${offset * 108}% + ${dragX}px), 0, 0)`,
                    opacity: slideOpacity,
                  }}
                  className={cn(
                    'absolute inset-0 flex items-center justify-center will-change-transform',
                    isCenter ? 'pointer-events-auto z-10' : 'pointer-events-none',
                    isDragging
                      ? 'transition-none'
                      : 'transition-[transform,opacity] duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                  )}
                >
                  {isCenter ? (
                    <Link
                      to={`/customer/vehicles/${model.modelCode}`}
                      draggable={false}
                      aria-label={`Xem chi tiết ${model.name}`}
                      onClick={(event) => {
                        if (didDragRef.current) {
                          event.preventDefault();
                          didDragRef.current = false;
                        }
                      }}
                      className="group block h-full w-full cursor-pointer"
                    >
                      <img
                        src={model.showcaseImage}
                        alt={`${model.name} góc ngang thân xe`}
                        width={1280}
                        height={679}
                        draggable={false}
                        loading="lazy"
                        decoding="async"
                        style={CAR_SHADOW_FEATHER_MASK}
                        className="h-full w-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.018]"
                      />
                    </Link>
                  ) : (
                    <img
                      src={model.showcaseImage}
                      alt={`${model.name} góc ngang thân xe`}
                      width={1280}
                      height={679}
                      draggable={false}
                      loading="lazy"
                      fetchPriority="low"
                      decoding="async"
                      style={CAR_SHADOW_FEATHER_MASK}
                      className="h-full w-full object-contain"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Right Circular Chevron Button (Mekong Obsidian hover) */}
          {canNavigate ? (
            <button
              type="button"
              onClick={() => stepBy(1)}
              aria-label="Xem mẫu xe tiếp theo"
              className="absolute top-1/2 right-2 z-20 inline-flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white text-ink shadow-2xs transition-all duration-200 hover:border-ink hover:bg-ink hover:text-white active:scale-95 sm:right-6 sm:size-11 lg:right-10"
            >
              <ChevronRight className="size-4.5 sm:size-5" strokeWidth={1.9} />
            </button>
          ) : null}
        </div>
      </div>

      {/* 4. Bottom Specs Strip + Mekong Mist/Ink Price Pill & Primary Rounded-Full CTA */}
      <div className="mx-auto mt-4 w-full max-w-[1320px] px-5 sm:mt-5 sm:px-8 lg:px-12">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          {/* Left: 3 Key Vehicle Specs */}
          <dl
            key={`specs-${activeModel.modelCode}`}
            className="grid grid-cols-3 gap-x-3 gap-y-3 sm:gap-x-10 lg:flex lg:items-end lg:gap-12 motion-safe:animate-[fade-in_280ms_ease_both]"
          >
            <div>
              <dd className="text-[18px] leading-tight font-extrabold tracking-[-0.02em] text-ink sm:text-[23px] lg:text-[25px]">
                {activeModel.showcaseSegment}
              </dd>
              <dt className="mt-1 text-[11.5px] font-medium text-muted sm:text-[12.5px]">Dòng xe</dt>
            </div>

            <div>
              <dd className="text-[18px] leading-tight font-extrabold tracking-[-0.02em] text-ink tabular-nums sm:text-[23px] lg:text-[25px]">
                {activeModel.seats}
                <span className="ml-1 text-[12.5px] font-semibold text-muted sm:text-[14.5px]">chỗ</span>
              </dd>
              <dt className="mt-1 text-[11.5px] font-medium text-muted sm:text-[12.5px]">Số chỗ ngồi</dt>
            </div>

            <div>
              <dd className="text-[18px] leading-tight font-extrabold tracking-[-0.02em] text-ink tabular-nums sm:text-[23px] lg:text-[25px]">
                {activeModel.showcaseMetric.value}
                {activeModel.showcaseMetric.unit ? (
                  <span className="ml-1 text-[12px] font-semibold text-muted sm:text-[14px]">
                    {activeModel.showcaseMetric.unit}
                  </span>
                ) : null}
              </dd>
              <dt className="mt-1 text-[11.5px] font-medium text-muted sm:text-[12.5px]">
                {activeModel.showcaseMetric.label}
              </dt>
            </div>
          </dl>

          {/* Right: Mekong Mist Price Pill (Cobalt accent dot) + Obsidian Rounded-Full Detail CTA */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3 lg:shrink-0">
            <div
              key={`price-${activeModel.modelCode}`}
              className="inline-flex h-11 items-center justify-center gap-2.5 rounded-full border border-line bg-mist px-5 text-[13.5px] font-semibold text-ink tabular-nums sm:text-[14px] motion-safe:animate-[fade-in_280ms_ease_both]"
            >
              <span className="size-2 shrink-0 rounded-full bg-brand-600" aria-hidden />
              <span>
                Giá niêm yết từ{' '}
                <strong className="font-extrabold text-ink">
                  {formatPriceShort(activeModel.priceFrom)} đồng
                </strong>
              </span>
            </div>

            <Link
              to={`/customer/vehicles/${activeModel.modelCode}`}
              className={buttonStyles({ variant: 'primary', size: 'sm', className: 'h-11 px-7 text-[13.5px] sm:text-[14px]' })}
            >
              Xem chi tiết
              <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>

        {/* Quiet Progress Dots + All-Models Link */}
        <div className="mt-4 flex items-center justify-between gap-4 border-t border-line/60 pt-3.5 sm:mt-5">
          <div className="flex items-center gap-3">
            {canNavigate ? (
              <div className="flex items-center gap-1.5" role="group" aria-label="Vị trí dòng xe">
                {models.map((item, idx) => {
                  const isCurrent = idx === activeIndex;
                  return (
                    <button
                      key={item.modelCode}
                      type="button"
                      onClick={() => jumpToModelIndex(idx)}
                      aria-label={`Chọn ${item.name}`}
                      aria-current={isCurrent ? 'true' : undefined}
                      className={cn(
                        'h-1.5 cursor-pointer rounded-full transition-all duration-300',
                        isCurrent ? 'w-6 bg-ink' : 'w-1.5 bg-ink/15 hover:bg-ink/35',
                      )}
                    />
                  );
                })}
              </div>
            ) : null}
            <span className="text-[12px] font-medium text-muted tabular-nums">
              {String(activeIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
            </span>
          </div>

          <Link
            to="/customer/vehicles"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-ink transition-colors hover:text-brand-600"
          >
            Xem tất cả {vehicleModels.length} dòng xe
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
}
