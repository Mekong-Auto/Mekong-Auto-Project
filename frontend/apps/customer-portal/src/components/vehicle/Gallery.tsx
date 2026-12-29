import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, Images, X } from 'lucide-react';
import type { GalleryItem, GalleryGroup } from '../../data/catalog';
import { cn } from '../../lib/cn';

const ALL_GROUPS: Array<'Tất cả' | GalleryGroup> = ['Tất cả', 'Ngoại thất', 'Nội thất', 'Tính năng'];
const MAX_PREVIEW_SLOTS = 5;

export function Gallery({ items }: { items: GalleryItem[] }) {
  const [group, setGroup] = useState<(typeof ALL_GROUPS)[number]>('Tất cả');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const thumbStripRef = useRef<HTMLDivElement>(null);

  // Ẩn tab không có ảnh (một số phiên bản không có ảnh tính năng riêng)
  const groups = useMemo(
    () => ALL_GROUPS.filter((item) => item === 'Tất cả' || items.some((entry) => entry.group === item)),
    [items],
  );
  const activeGroup = groups.includes(group) ? group : 'Tất cả';

  const filtered = useMemo(
    () => (activeGroup === 'Tất cả' ? items : items.filter((item) => item.group === activeGroup)),
    [activeGroup, items],
  );

  const countFor = (g: (typeof ALL_GROUPS)[number]) =>
    g === 'Tất cả' ? items.length : items.filter((entry) => entry.group === g).length;

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveIndex(null);
      if (event.key === 'ArrowRight')
        setActiveIndex((index) => (index === null ? null : (index + 1) % filtered.length));
      if (event.key === 'ArrowLeft')
        setActiveIndex((index) =>
          index === null ? null : (index - 1 + filtered.length) % filtered.length,
        );
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [activeIndex, filtered.length]);

  useEffect(() => {
    if (activeIndex === null) return;
    const strip = thumbStripRef.current;
    const activeThumb = strip?.querySelector<HTMLButtonElement>(`[data-thumb-idx="${activeIndex}"]`);
    activeThumb?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeIndex]);

  const active = activeIndex === null ? null : filtered[activeIndex];
  const heroPhoto = filtered[0];
  const sidePhotos = filtered.slice(1, MAX_PREVIEW_SLOTS);
  const remainingCount = Math.max(0, filtered.length - MAX_PREVIEW_SLOTS);

  return (
    <div>
      {/* Thanh tab lọc nhóm ảnh + nút mở toàn bộ thư viện */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {groups.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setGroup(item)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-[12.5px] font-semibold transition-colors',
                activeGroup === item
                  ? 'border-ink bg-ink text-white'
                  : 'border-line bg-white text-muted hover:border-ink/30 hover:text-ink',
              )}
            >
              <span>{item}</span>
              <span
                className={cn(
                  'text-[11px] tabular-nums',
                  activeGroup === item ? 'text-white/65' : 'text-muted/70',
                )}
              >
                {countFor(item)}
              </span>
            </button>
          ))}
        </div>

        {filtered.length > MAX_PREVIEW_SLOTS ? (
          <button
            type="button"
            onClick={() => setActiveIndex(0)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-white px-4 py-2 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink hover:bg-mist"
          >
            <Images size={14} />
            <span>Xem tất cả {filtered.length} ảnh</span>
          </button>
        ) : null}
      </div>

      {/* Bố cục Bento gọn gàng: tối đa 5 khung ảnh (1 lớn bên trái + lưới 2×2 bên phải) */}
      {filtered.length <= 3 ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {filtered.map((item, index) => (
            <button
              key={`${item.src}-${index}`}
              type="button"
              onClick={() => setActiveIndex(index)}
              className="group relative cursor-pointer overflow-hidden rounded-3xl bg-mist text-left"
            >
              <img
                src={item.src}
                alt={item.alt}
                loading="lazy"
                className="aspect-[4/3] w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-ink/70 via-ink/20 to-transparent p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                <span className="line-clamp-1 text-[12px] font-medium text-white">{item.alt}</span>
                <Expand size={14} className="ml-2 shrink-0 text-white" />
              </span>
            </button>
          ))}
        </div>
      ) : heroPhoto ? (
        <div className="mt-5 grid gap-3 lg:grid-cols-12">
          {/* Ảnh tiêu điểm lớn bên trái */}
          <button
            type="button"
            onClick={() => setActiveIndex(0)}
            className="group relative cursor-pointer overflow-hidden rounded-3xl bg-mist text-left lg:col-span-6"
          >
            <img
              src={heroPhoto.src}
              alt={heroPhoto.alt}
              loading="lazy"
              className="aspect-[4/3] size-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] lg:aspect-auto lg:h-full lg:min-h-[390px]"
            />
            <span className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-ink/72 via-ink/20 to-transparent p-5">
              <div className="min-w-0 pr-3">
                <span className="inline-block rounded-full bg-white/18 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wider text-white uppercase backdrop-blur-xs">
                  {heroPhoto.group}
                </span>
                <p className="mt-1.5 line-clamp-1 text-[13.5px] font-semibold text-white">
                  {heroPhoto.alt}
                </p>
              </div>
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-white/18 text-white backdrop-blur-xs transition-transform duration-300 group-hover:scale-108">
                <Expand size={15} />
              </span>
            </span>
          </button>

          {/* 4 ảnh phụ xếp lưới 2×2 cân đối bên phải */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-6">
            {sidePhotos.map((item, idx) => {
              const photoIndex = idx + 1;
              const isLastWithMore = idx === sidePhotos.length - 1 && remainingCount > 0;
              return (
                <button
                  key={`${item.src}-${photoIndex}`}
                  type="button"
                  onClick={() => setActiveIndex(photoIndex)}
                  className="group relative cursor-pointer overflow-hidden rounded-3xl bg-mist text-left"
                >
                  <img
                    src={item.src}
                    alt={item.alt}
                    loading="lazy"
                    className={cn(
                      'aspect-[4/3] size-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105',
                      isLastWithMore && 'brightness-[0.72] transition-[transform,filter] group-hover:brightness-[0.62]',
                    )}
                  />
                  {isLastWithMore ? (
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-ink/25 p-4 text-center text-white backdrop-blur-[1.5px]">
                      <span className="text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">
                        +{remainingCount}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1 text-[11.5px] font-semibold backdrop-blur-xs">
                        <Images size={13} />
                        Xem thêm ảnh
                      </span>
                    </span>
                  ) : (
                    <span className="absolute inset-0 flex items-end justify-between bg-gradient-to-t from-ink/60 via-transparent to-transparent p-3.5 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                      <span className="line-clamp-1 text-[11.5px] font-semibold text-white">
                        {item.group}
                      </span>
                      <Expand size={13} className="shrink-0 text-white" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Lightbox xem toàn bộ ảnh kèm dải thumbnail chuyển nhanh phía dưới */}
      {active ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={active.alt}
          className="fixed inset-0 z-[60] flex flex-col items-center justify-between bg-ink/95 p-4 backdrop-blur-md sm:p-6"
          onClick={() => setActiveIndex(null)}
        >
          {/* Top bar */}
          <div
            className="flex w-full max-w-5xl items-center justify-between gap-4 text-white"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="min-w-0">
              <span className="text-[11px] font-bold tracking-[0.14em] text-white/55 uppercase">
                {active.group} · {(activeIndex ?? 0) + 1}/{filtered.length}
              </span>
              <p className="truncate text-[13.5px] font-medium text-white/90">{active.alt}</p>
            </div>
            <button
              type="button"
              aria-label="Đóng thư viện ảnh"
              className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/22"
              onClick={() => setActiveIndex(null)}
            >
              <X size={19} />
            </button>
          </div>

          {/* Main image + Prev/Next arrows */}
          <div
            className="relative flex w-full max-w-5xl flex-1 items-center justify-center py-3"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Ảnh trước"
              className="absolute left-0 z-10 inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-xs transition-colors hover:bg-white/24 sm:left-2"
              onClick={() =>
                setActiveIndex((index) =>
                  index === null ? null : (index - 1 + filtered.length) % filtered.length,
                )
              }
            >
              <ChevronLeft size={22} />
            </button>

            <img
              src={active.src}
              alt={active.alt}
              className="mx-auto max-h-[68vh] w-auto rounded-2xl object-contain"
            />

            <button
              type="button"
              aria-label="Ảnh sau"
              className="absolute right-0 z-10 inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-xs transition-colors hover:bg-white/24 sm:right-2"
              onClick={() =>
                setActiveIndex((index) => (index === null ? null : (index + 1) % filtered.length))
              }
            >
              <ChevronRight size={22} />
            </button>
          </div>

          {/* Bottom filmstrip thumbnails (ẩn hoàn toàn thanh cuộn hệ điều hành, tự căn giữa ảnh đang xem) */}
          <div
            ref={thumbStripRef}
            onClick={(event) => event.stopPropagation()}
            onWheel={(event) => {
              if (!thumbStripRef.current) return;
              if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
                thumbStripRef.current.scrollLeft += event.deltaY;
              }
            }}
            className="w-full max-w-6xl overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div className="mx-auto flex w-max items-center gap-2 px-2 py-1">
              {filtered.map((thumb, idx) => {
                const selected = idx === activeIndex;
                return (
                  <button
                    key={`${thumb.src}-thumb-${idx}`}
                    type="button"
                    data-thumb-idx={idx}
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Xem ảnh ${idx + 1}: ${thumb.alt}`}
                    className={cn(
                      'relative h-11 w-15 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition-all duration-200 sm:h-12 sm:w-16',
                      selected
                        ? 'scale-105 border-white opacity-100'
                        : 'border-transparent opacity-45 hover:opacity-80',
                    )}
                  >
                    <img
                      src={thumb.src}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
