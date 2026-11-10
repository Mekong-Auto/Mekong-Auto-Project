import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import type { GalleryItem, GalleryGroup } from '../../data/catalog';
import { cn } from '../../lib/cn';

const ALL_GROUPS: Array<'Tất cả' | GalleryGroup> = ['Tất cả', 'Ngoại thất', 'Nội thất', 'Tính năng'];

export function Gallery({ items }: { items: GalleryItem[] }) {
  const [group, setGroup] = useState<(typeof ALL_GROUPS)[number]>('Tất cả');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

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

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveIndex(null);
      if (event.key === 'ArrowRight')
        setActiveIndex((index) => (index === null ? null : (index + 1) % filtered.length));
      if (event.key === 'ArrowLeft')
        setActiveIndex((index) => (index === null ? null : (index - 1 + filtered.length) % filtered.length));
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [activeIndex, filtered.length]);

  const active = activeIndex === null ? null : filtered[activeIndex];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {groups.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setGroup(item)}
            className={cn(
              'rounded-full border px-4 py-2 text-[12.5px] font-semibold transition-colors',
              activeGroup === item
                ? 'border-ink bg-ink text-white'
                : 'border-line text-muted hover:border-ink/30 hover:text-ink',
            )}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {filtered.map((item, index) => (
          <button
            key={`${item.src}-${index}`}
            type="button"
            onClick={() => setActiveIndex(index)}
            className="group relative overflow-hidden rounded-2xl bg-mist"
          >
            <img
              src={item.src}
              alt={item.alt}
              loading="lazy"
              className="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
            <span className="absolute inset-0 flex items-end bg-gradient-to-t from-ink/50 via-transparent to-transparent p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                <Expand size={13} /> {item.group}
              </span>
            </span>
          </button>
        ))}
      </div>

      {active ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={active.alt}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/95 p-4 backdrop-blur-sm"
          onClick={() => setActiveIndex(null)}
        >
          <button
            type="button"
            aria-label="Đóng"
            className="absolute top-5 right-5 inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            onClick={() => setActiveIndex(null)}
          >
            <X size={20} />
          </button>

          <button
            type="button"
            aria-label="Ảnh trước"
            className="absolute left-3 inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 sm:left-8"
            onClick={(event) => {
              event.stopPropagation();
              setActiveIndex((index) =>
                index === null ? null : (index - 1 + filtered.length) % filtered.length,
              );
            }}
          >
            <ChevronLeft size={22} />
          </button>

          <figure className="max-h-[86vh] w-full max-w-5xl" onClick={(event) => event.stopPropagation()}>
            <img
              src={active.src}
              alt={active.alt}
              className="mx-auto max-h-[78vh] w-auto rounded-2xl object-contain"
            />
            <figcaption className="mt-4 text-center text-[13px] text-white/70">
              {active.alt} · {activeIndex !== null ? activeIndex + 1 : 0}/{filtered.length}
            </figcaption>
          </figure>

          <button
            type="button"
            aria-label="Ảnh sau"
            className="absolute right-3 inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 sm:right-8"
            onClick={(event) => {
              event.stopPropagation();
              setActiveIndex((index) => (index === null ? null : (index + 1) % filtered.length));
            }}
          >
            <ChevronRight size={22} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
