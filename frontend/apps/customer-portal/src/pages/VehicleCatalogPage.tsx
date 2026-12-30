import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  Cog,
  Fuel,
  Palette,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { getModels } from '../services/catalog';
import { segments, type Segment } from '../data/catalog';
import { cn } from '../lib/cn';
import { formatVND } from '../lib/format';
import { buttonStyles } from '../components/ui/Button';
import { Container } from '../components/ui/Section';
import { SkeletonCard } from '../components/ui/Skeleton';
import {
  buildCatalogListings,
  COLOR_FAMILIES,
  type CatalogListingItem,
  type ColorFamily,
  type FuelCategory,
  type SeatsCategory,
  type TransmissionCategory,
} from '../components/vehicle/catalogListings';
import { ShowroomVehicleCard } from '../components/vehicle/ShowroomVehicleCard';
import { CatalogCompareBar } from '../components/vehicle/CatalogCompareBar';

type SortOption = 'price-asc' | 'price-desc' | 'name-asc' | 'name-desc';

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'price-asc', label: 'Giá: thấp đến cao' },
  { value: 'price-desc', label: 'Giá: cao đến thấp' },
  { value: 'name-asc', label: 'Thứ tự chữ cái (A–Z)' },
  { value: 'name-desc', label: 'Thứ tự chữ cái (Z–A)' },
];

const MIN_PRICE = 450_000_000;
const MAX_PRICE = 1_550_000_000;
const PAGE_STEP = 12;

const FUEL_OPTIONS: Array<{ id: FuelCategory; label: string }> = [
  { id: 'Hybrid', label: 'Hybrid (Xăng – Điện)' },
  { id: 'Xăng', label: 'Xăng' },
  { id: 'Dầu Diesel', label: 'Dầu Diesel Euro 5' },
];

const SEATS_OPTIONS: SeatsCategory[] = ['5 chỗ', '7–8 chỗ'];
const TRANSMISSION_OPTIONS: Array<{ id: TransmissionCategory; label: string }> = [
  { id: 'Số tự động', label: 'Số tự động / CVT / e-CVT' },
  { id: 'Số sàn', label: 'Số sàn (MT)' },
];

const PRICE_PRESETS: Array<{ id: string; label: string; min: number; max: number }> = [
  { id: 'under-650', label: 'Dưới 650 triệu', min: MIN_PRICE, max: 650_000_000 },
  { id: '650-1000', label: '650 tr – 1 tỷ', min: 650_000_000, max: 1_000_000_000 },
  { id: 'over-1000', label: 'Trên 1 tỷ', min: 1_000_000_000, max: MAX_PRICE },
];

/** Ô tích tùy chỉnh chuẩn luxury — bỏ hoàn toàn checkbox mặc định góc cạnh của trình duyệt. */
function FilterCheckbox({
  checked,
  onChange,
  label,
  badge,
  count,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  badge?: string;
  count: number;
}) {
  return (
    <label className="group/cb relative flex cursor-pointer items-center justify-between gap-2 rounded-lg py-1.5 text-[13px] text-ink/90 transition-colors hover:text-ink">
      <span className="flex min-w-0 items-center gap-2.5">
        <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
        <span
          aria-hidden="true"
          className={cn(
            'inline-flex size-[18px] shrink-0 items-center justify-center rounded-[6px] border-[1.5px] transition-all duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 peer-focus-visible:ring-offset-2',
            checked
              ? 'border-ink bg-ink text-white shadow-[0_2px_6px_rgba(10,12,16,0.18)]'
              : 'border-ink/25 bg-white text-transparent group-hover/cb:border-ink/60',
          )}
        >
          <Check
            size={11.5}
            strokeWidth={3}
            className={cn('transition-transform duration-200', checked ? 'scale-100' : 'scale-50')}
          />
        </span>
        <span className={cn('truncate', checked ? 'font-bold text-ink' : 'font-medium')}>
          {label}
        </span>
        {badge ? (
          <span className="shrink-0 rounded-full bg-brand-50 px-1.5 py-0.5 text-[9.5px] font-bold text-brand-700">
            {badge}
          </span>
        ) : null}
      </span>
      <span className="text-[11.5px] text-muted tabular-nums">{count}</span>
    </label>
  );
}

function SortMenu({
  value,
  onChange,
}: {
  value: SortOption;
  onChange: (next: SortOption) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const activeLabel = SORT_OPTIONS.find((opt) => opt.value === value)?.label ?? '';

  return (
    <div ref={rootRef} className="relative min-w-[220px] sm:min-w-[244px]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-12 w-full cursor-pointer flex-col items-start justify-center rounded-lg border border-ink/25 bg-white pr-10 pl-3.5 text-left transition-colors hover:border-ink/60 focus:border-ink focus:outline-none"
      >
        <span className="text-[10.5px] leading-tight font-medium text-muted">Sắp xếp theo</span>
        <span className="mt-0.5 text-[13px] leading-tight font-semibold text-ink">
          {activeLabel}
        </span>
        <ChevronDown
          size={16}
          className={cn(
            'pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-ink/75 transition-transform duration-200',
            open ? 'rotate-180' : 'rotate-0',
          )}
        />
      </button>

      {open ? (
        <ul
          role="listbox"
          aria-label="Sắp xếp kết quả"
          className="absolute right-0 z-40 mt-2 w-full overflow-hidden rounded-xl border border-line bg-white py-1.5 shadow-[0_20px_48px_rgba(10,12,16,0.16)]"
        >
          {SORT_OPTIONS.map((opt) => {
            const selected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[13px] transition-colors',
                    selected
                      ? 'bg-mist font-bold text-ink'
                      : 'font-medium text-ink/80 hover:bg-mist/60 hover:text-ink',
                  )}
                >
                  <span>{opt.label}</span>
                  {selected ? <Check size={14} className="shrink-0 text-ink" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function FilterAccordion({
  title,
  icon,
  open,
  badgeCount,
  onToggle,
  children,
}: {
  title: string;
  icon: ReactNode;
  open: boolean;
  badgeCount?: number;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="border-b border-line/85 py-4">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
      >
        <span className="flex items-center gap-2.5 text-[14px] font-bold text-ink">
          <span className="text-ink/80">{icon}</span>
          <span>{title}</span>
          {badgeCount && badgeCount > 0 ? (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-ink text-[10.5px] font-bold text-white tabular-nums">
              {badgeCount}
            </span>
          ) : null}
        </span>
        <ChevronDown
          size={17}
          className={cn(
            'shrink-0 text-ink/65 transition-transform duration-250',
            open ? 'rotate-180' : 'rotate-0',
          )}
        />
      </button>
      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          <div className="space-y-4 pt-4">{children}</div>
        </div>
      </div>
    </div>
  );
}

const VALID_SEGMENTS: Segment[] = segments.filter(
  (item): item is Segment => item !== 'Tất cả',
);

function parseSegmentParam(raw: string | null): Segment | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  return VALID_SEGMENTS.find((seg) => seg.toLowerCase() === normalized) ?? null;
}

export function VehicleCatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSegment = parseSegmentParam(searchParams.get('segment'));
  const prevSegmentParamRef = useRef<Segment | null>(requestedSegment);

  const { data: models, isPending } = useQuery({ queryKey: ['models'], queryFn: getModels });

  const allListings = useMemo(() => buildCatalogListings(models ?? []), [models]);

  const toolbarSentinelRef = useRef<HTMLDivElement>(null);
  const [toolbarPinned, setToolbarPinned] = useState(false);

  // Layout & Drawer State
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Accordion Open Sections
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    vehicleType: true,
    fuel: true,
    price: true,
    seats: false,
    transmission: false,
    color: false,
  });

  // Filter & Sort State
  const [keyword, setKeyword] = useState('');
  const [selectedSegments, setSelectedSegments] = useState<Segment[]>(() =>
    requestedSegment ? [requestedSegment] : [],
  );
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [selectedFuels, setSelectedFuels] = useState<FuelCategory[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<SeatsCategory[]>([]);
  const [selectedTransmissions, setSelectedTransmissions] = useState<TransmissionCategory[]>([]);
  const [selectedColorFamily, setSelectedColorFamily] = useState<ColorFamily | null>(null);
  const [minPrice, setMinPrice] = useState<number>(MIN_PRICE);
  const [maxPrice, setMaxPrice] = useState<number>(MAX_PRICE);
  const [sortBy, setSortBy] = useState<SortOption>('price-asc');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_STEP);

  // Compare Dock State
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  // Physical Mercedes-Benz scroll push: as the sticky toolbar rises to the top, it smoothly pushes
  // the global Navbar upward pixel-for-pixel and locks flush at top: 0 — scoped strictly to navEl (0 full-page CSS recalc!)
  useEffect(() => {
    let rafId = 0;
    let lastPinned = false;
    let lastPushY = Number.NaN;
    let navEl: HTMLElement | null = null;
    let navHeight = 61;
    let sentinelPageTop = 0;

    const measure = () => {
      navEl = document.querySelector<HTMLElement>('[data-site-navbar]');
      navHeight = navEl ? navEl.offsetHeight || 61 : 61;
      const sentinel = toolbarSentinelRef.current;
      if (sentinel) {
        sentinelPageTop = sentinel.getBoundingClientRect().top + window.scrollY;
      }
    };

    const syncNavbarPush = () => {
      rafId = 0;
      if (!toolbarSentinelRef.current) return;
      const top = sentinelPageTop - window.scrollY;
      const pushY = Math.max(-(navHeight + 2), Math.min(0, top - navHeight));
      if (navEl && (Number.isNaN(lastPushY) || Math.abs(pushY - lastPushY) >= 0.1)) {
        lastPushY = pushY;
        navEl.style.setProperty('--navbar-push-y', `${pushY.toFixed(1)}px`);
      }

      const pinned = top <= 1;
      if (pinned !== lastPinned) {
        lastPinned = pinned;
        setToolbarPinned(pinned);
      }
    };

    const scheduleSync = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(syncNavbarPush);
    };

    const onResize = () => {
      measure();
      scheduleSync();
    };

    measure();
    syncNavbarPush();
    const ro =
      typeof ResizeObserver !== 'undefined' && toolbarSentinelRef.current?.parentElement
        ? new ResizeObserver(onResize)
        : null;
    if (toolbarSentinelRef.current?.parentElement) {
      ro?.observe(toolbarSentinelRef.current.parentElement);
    }
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', onResize);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      navEl?.style.removeProperty('--navbar-push-y');
      document.documentElement.style.removeProperty('--navbar-push-y');
    };
  }, []);

  const hasMountedFiltersRef = useRef(false);

  useEffect(() => {
    setVisibleCount(PAGE_STEP);
    if (!hasMountedFiltersRef.current) {
      hasMountedFiltersRef.current = true;
      return;
    }
    // Khi người dùng đã cuộn sâu xuống danh sách rồi tích lọc khiến số kết quả rút gọn lại,
    // tự động kéo êm về đầu danh sách kết quả thay vì để trình duyệt tụt xuống đáy trang!
    const sentinel = toolbarSentinelRef.current;
    if (sentinel) {
      const rect = sentinel.getBoundingClientRect();
      if (rect.top < -4) {
        const targetY = Math.max(0, Math.round(rect.top + window.scrollY));
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({
          top: targetY,
          behavior: prefersReduced ? 'auto' : 'smooth',
        });
      }
    }
  }, [
    keyword,
    selectedSegments,
    selectedModels,
    selectedFuels,
    selectedSeats,
    selectedTransmissions,
    selectedColorFamily,
    minPrice,
    maxPrice,
    sortBy,
  ]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileDrawerOpen]);

  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const toggleArrayValue = <T,>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  // Đồng bộ bộ lọc phân khúc khi điều hướng từ liên kết `?segment=...` (VD: "Lọc SUV", "Lọc Sedan")
  useEffect(() => {
    if (requestedSegment !== prevSegmentParamRef.current) {
      prevSegmentParamRef.current = requestedSegment;
      setSelectedSegments(requestedSegment ? [requestedSegment] : []);
    }
  }, [requestedSegment]);

  const updateSelectedSegments = (updater: (prev: Segment[]) => Segment[]) => {
    const next = updater(selectedSegments);
    setSelectedSegments(next);
    const nextSingle = next.length === 1 ? next[0] : null;
    prevSegmentParamRef.current = nextSingle;
    if (nextSingle !== requestedSegment) {
      const nextParams = new URLSearchParams(searchParams);
      if (nextSingle) nextParams.set('segment', nextSingle);
      else nextParams.delete('segment');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const resetAllFilters = () => {
    setKeyword('');
    setSelectedSegments([]);
    setSelectedModels([]);
    setSelectedFuels([]);
    setSelectedSeats([]);
    setSelectedTransmissions([]);
    setSelectedColorFamily(null);
    setMinPrice(MIN_PRICE);
    setMaxPrice(MAX_PRICE);
    if (searchParams.has('segment')) {
      prevSegmentParamRef.current = null;
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('segment');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const activeFilterCount =
    (keyword.trim() ? 1 : 0) +
    selectedSegments.length +
    selectedModels.length +
    selectedFuels.length +
    selectedSeats.length +
    selectedTransmissions.length +
    (selectedColorFamily ? 1 : 0) +
    (minPrice > MIN_PRICE || maxPrice < MAX_PRICE ? 1 : 0);

  const filteredListings = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const matched = allListings.filter((item) => {
      if (q) {
        const hay = `${item.displayTitle} ${item.model.tagline} ${item.segment} ${item.fuelLabel} ${item.trim.highlights.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (selectedSegments.length > 0 && !selectedSegments.includes(item.segment)) return false;
      if (selectedModels.length > 0 && !selectedModels.includes(item.model.modelCode)) return false;
      if (selectedFuels.length > 0 && !selectedFuels.includes(item.fuelType)) return false;
      if (selectedSeats.length > 0 && !selectedSeats.includes(item.seatsCategory)) return false;
      if (selectedTransmissions.length > 0 && !selectedTransmissions.includes(item.transmission)) {
        return false;
      }
      if (selectedColorFamily && !item.colorFamilies.includes(selectedColorFamily)) return false;
      if (item.trim.price < minPrice || item.trim.price > maxPrice) return false;
      return true;
    });

    return [...matched].sort((a, b) => {
      switch (sortBy) {
        case 'price-asc':
          return a.trim.price - b.trim.price;
        case 'price-desc':
          return b.trim.price - a.trim.price;
        case 'name-asc':
          return a.displayTitle.localeCompare(b.displayTitle, 'vi');
        case 'name-desc':
          return b.displayTitle.localeCompare(a.displayTitle, 'vi');
      }
    });
  }, [
    allListings,
    keyword,
    selectedSegments,
    selectedModels,
    selectedFuels,
    selectedSeats,
    selectedTransmissions,
    selectedColorFamily,
    minPrice,
    maxPrice,
    sortBy,
  ]);

  const facetCounts = useMemo(() => {
    const bySegment: Record<string, number> = {};
    const byModel: Record<string, number> = {};
    const byFuel: Record<string, number> = {};
    const bySeats: Record<string, number> = {};
    const byTrans: Record<string, number> = {};
    const byColor: Record<string, number> = {};

    for (const item of allListings) {
      bySegment[item.segment] = (bySegment[item.segment] ?? 0) + 1;
      byModel[item.model.modelCode] = (byModel[item.model.modelCode] ?? 0) + 1;
      byFuel[item.fuelType] = (byFuel[item.fuelType] ?? 0) + 1;
      bySeats[item.seatsCategory] = (bySeats[item.seatsCategory] ?? 0) + 1;
      byTrans[item.transmission] = (byTrans[item.transmission] ?? 0) + 1;
      for (const fam of item.colorFamilies) {
        byColor[fam] = (byColor[fam] ?? 0) + 1;
      }
    }
    return { bySegment, byModel, byFuel, bySeats, byTrans, byColor };
  }, [allListings]);

  const visibleListings = filteredListings.slice(0, visibleCount);
  const progressPct =
    filteredListings.length > 0
      ? Math.min(100, Math.round((visibleListings.length / filteredListings.length) * 100))
      : 0;

  const comparedItems: CatalogListingItem[] = useMemo(
    () =>
      compareIds
        .map((id) => allListings.find((item) => item.id === id))
        .filter((item): item is CatalogListingItem => Boolean(item)),
    [allListings, compareIds],
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  };

  const segmentList = segments.filter((s): s is Segment => s !== 'Tất cả');

  const filterSidebarContent = (
    <div className="pb-6">
      <div className="flex items-center justify-between pb-3">
        <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink">Bộ lọc</h2>
        {activeFilterCount > 0 ? (
          <button
            type="button"
            onClick={resetAllFilters}
            className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold text-brand-600 transition-colors hover:text-brand-800"
          >
            <RotateCcw size={12} />
            Đặt lại ({activeFilterCount})
          </button>
        ) : null}
      </div>

      {/* Quick Search Input */}
      <div className="relative pb-2">
        <Search size={15} className="pointer-events-none absolute top-3 left-3.5 text-muted" />
        <input
          type="search"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Tìm Camry, Hybrid, 7 chỗ…"
          aria-label="Tìm nhanh theo tên xe hoặc trang bị"
          className="h-10 w-full rounded-xl border border-line bg-[#fafafa] pr-3 pl-9.5 text-[13px] text-ink placeholder:text-muted/65 transition-colors focus:border-ink focus:bg-white focus:outline-none"
        />
      </div>

      {/* 1. Loại xe (Phân khúc + Dòng xe) */}
      <FilterAccordion
        title="Loại xe"
        icon={<Car size={16} />}
        open={openSections.vehicleType}
        badgeCount={selectedSegments.length + selectedModels.length}
        onToggle={() => toggleSection('vehicleType')}
      >
        <div>
          <p className="mb-2.5 text-[11.5px] font-semibold tracking-[0.06em] text-muted uppercase">
            Dạng xe
          </p>
          <div className="grid grid-cols-2 gap-2">
            {segmentList.map((seg) => {
              const active = selectedSegments.includes(seg);
              return (
                <button
                  key={seg}
                  type="button"
                  onClick={() => updateSelectedSegments((prev) => toggleArrayValue(prev, seg))}
                  className={cn(
                    'flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition-all',
                    active
                      ? 'border-ink bg-ink text-white shadow-xs'
                      : 'border-line bg-white text-ink/85 hover:border-ink/40 hover:bg-mist/60',
                  )}
                >
                  <span>{seg}</span>
                  <span
                    className={cn(
                      'text-[11px] tabular-nums',
                      active ? 'text-white/75' : 'text-muted',
                    )}
                  >
                    {facetCounts.bySegment[seg] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[11.5px] font-semibold tracking-[0.06em] text-muted uppercase">
            Dòng xe Toyota
          </p>
          <div className="space-y-0.5">
            {(models ?? []).map((model) => (
              <FilterCheckbox
                key={model.modelCode}
                checked={selectedModels.includes(model.modelCode)}
                onChange={() =>
                  setSelectedModels((prev) => toggleArrayValue(prev, model.modelCode))
                }
                label={model.name.replace('Toyota ', '')}
                badge={
                  model.badge === 'Hybrid'
                    ? 'HEV'
                    : model.badge === 'Mới 2026'
                      ? 'Mới'
                      : undefined
                }
                count={facetCounts.byModel[model.modelCode] ?? 0}
              />
            ))}
          </div>
        </div>
      </FilterAccordion>

      {/* 2. Động cơ & Nhiên liệu */}
      <FilterAccordion
        title="Động cơ"
        icon={<Fuel size={16} />}
        open={openSections.fuel}
        badgeCount={selectedFuels.length}
        onToggle={() => toggleSection('fuel')}
      >
        <div className="space-y-0.5">
          {FUEL_OPTIONS.map((fuel) => (
            <FilterCheckbox
              key={fuel.id}
              checked={selectedFuels.includes(fuel.id)}
              onChange={() => setSelectedFuels((prev) => toggleArrayValue(prev, fuel.id))}
              label={fuel.label}
              count={facetCounts.byFuel[fuel.id] ?? 0}
            />
          ))}
        </div>
      </FilterAccordion>

      {/* 3. Khoảng giá */}
      <FilterAccordion
        title="Giá"
        icon={<Wallet size={16} />}
        open={openSections.price}
        badgeCount={minPrice > MIN_PRICE || maxPrice < MAX_PRICE ? 1 : 0}
        onToggle={() => toggleSection('price')}
      >
        <div className="space-y-3.5">
          <p className="text-[12px] font-medium text-muted tabular-nums">
            Từ <span className="font-bold text-ink">{formatVND(minPrice)}</span> đến{' '}
            <span className="font-bold text-ink">{formatVND(maxPrice)}</span>
          </p>

          <div className="flex flex-wrap gap-1.5">
            {PRICE_PRESETS.map((preset) => {
              const active = minPrice === preset.min && maxPrice === preset.max;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    if (active) {
                      setMinPrice(MIN_PRICE);
                      setMaxPrice(MAX_PRICE);
                    } else {
                      setMinPrice(preset.min);
                      setMaxPrice(preset.max);
                    }
                  }}
                  className={cn(
                    'cursor-pointer rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors',
                    active
                      ? 'border-ink bg-ink text-white'
                      : 'border-line bg-white text-ink/80 hover:border-ink/40 hover:bg-mist',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5 pt-1">
            <div>
              <div className="mb-1 flex justify-between text-[11px] text-muted">
                <span>Mức tối thiểu</span>
                <span className="font-semibold text-ink tabular-nums">
                  {Math.round(minPrice / 1_000_000)} triệu
                </span>
              </div>
              <input
                type="range"
                min={MIN_PRICE}
                max={MAX_PRICE - 50_000_000}
                step={10_000_000}
                value={minPrice}
                aria-label="Giá tối thiểu"
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMinPrice(Math.min(val, maxPrice - 50_000_000));
                }}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-line accent-ink"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-[11px] text-muted">
                <span>Mức tối đa</span>
                <span className="font-semibold text-ink tabular-nums">
                  {Math.round(maxPrice / 1_000_000)} triệu
                </span>
              </div>
              <input
                type="range"
                min={MIN_PRICE + 50_000_000}
                max={MAX_PRICE}
                step={10_000_000}
                value={maxPrice}
                aria-label="Giá tối đa"
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMaxPrice(Math.max(val, minPrice + 50_000_000));
                }}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-line accent-ink"
              />
            </div>
          </div>
        </div>
      </FilterAccordion>

      {/* 4. Số chỗ ngồi */}
      <FilterAccordion
        title="Số chỗ ngồi"
        icon={<Users size={16} />}
        open={openSections.seats}
        badgeCount={selectedSeats.length}
        onToggle={() => toggleSection('seats')}
      >
        <div className="grid grid-cols-2 gap-2">
          {SEATS_OPTIONS.map((seats) => {
            const active = selectedSeats.includes(seats);
            return (
              <button
                key={seats}
                type="button"
                onClick={() => setSelectedSeats((prev) => toggleArrayValue(prev, seats))}
                className={cn(
                  'flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition-all',
                  active
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-white text-ink/85 hover:border-ink/40 hover:bg-mist/60',
                )}
              >
                <span>{seats}</span>
                <span className={cn('text-[11px] tabular-nums', active ? 'text-white/75' : 'text-muted')}>
                  {facetCounts.bySeats[seats] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </FilterAccordion>

      {/* 5. Hộp số */}
      <FilterAccordion
        title="Hộp số"
        icon={<Cog size={16} />}
        open={openSections.transmission}
        badgeCount={selectedTransmissions.length}
        onToggle={() => toggleSection('transmission')}
      >
        <div className="space-y-0.5">
          {TRANSMISSION_OPTIONS.map((tr) => (
            <FilterCheckbox
              key={tr.id}
              checked={selectedTransmissions.includes(tr.id)}
              onChange={() => setSelectedTransmissions((prev) => toggleArrayValue(prev, tr.id))}
              label={tr.label}
              count={facetCounts.byTrans[tr.id] ?? 0}
            />
          ))}
        </div>
      </FilterAccordion>

      {/* 6. Màu sơn ngoại thất */}
      <FilterAccordion
        title="Màu sơn"
        icon={<Palette size={16} />}
        open={openSections.color}
        badgeCount={selectedColorFamily ? 1 : 0}
        onToggle={() => toggleSection('color')}
      >
        <div className="grid grid-cols-2 gap-2">
          {COLOR_FAMILIES.map((family) => {
            const active = selectedColorFamily === family.id;
            return (
              <button
                key={family.id}
                type="button"
                onClick={() =>
                  setSelectedColorFamily((prev) => (prev === family.id ? null : family.id))
                }
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-[12px] font-semibold transition-all',
                  active
                    ? 'border-ink bg-ink text-white shadow-xs'
                    : 'border-line bg-white text-ink/85 hover:border-ink/40 hover:bg-mist/60',
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      'size-3.5 shrink-0 rounded-full border',
                      active ? 'border-white/70' : 'border-ink/20',
                    )}
                    style={{ backgroundColor: family.swatchHex }}
                  />
                  <span className="truncate">{family.label}</span>
                </span>
                <span className={cn('text-[10.5px] tabular-nums', active ? 'text-white/75' : 'text-muted')}>
                  {facetCounts.byColor[family.id] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </FilterAccordion>
    </div>
  );

  return (
    <div className="bg-white">
      {/* ================================================================== */}
      {/* 1. MERCEDES-STYLE EDITORIAL HERO + UNOBSTRUCTED 3-CAR LINEUP       */}
      {/* ================================================================== */}
      <header className="relative overflow-hidden bg-white pt-26 pb-8 lg:pt-32 lg:pb-12">
        <Container>
          <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.25fr)] lg:gap-8">
            <div className="max-w-lg">
              <h1 className="text-[clamp(2.2rem,3.9vw,3.3rem)] leading-[1.06] font-bold tracking-[-0.03em] text-ink">
                Khám phá xe mới trực tuyến
              </h1>
              <p className="mt-4 text-[14.5px] leading-[1.7] text-muted sm:text-[15.5px]">
                Từ sedan thanh lịch, SUV đa dụng, MPV gia đình đến bán tải mạnh mẽ — Mekong Auto
                Biên Hòa mang đến trọn bộ 8 dòng xe Toyota chính hãng với động cơ xăng bền bỉ, dầu
                Euro 5 và hệ truyền động Hybrid tự sạc tiên tiến.
              </p>
            </div>

            {/* Diagonal 3-Car Studio Echelon: Red Camry -> Black Fortuner -> Gray Corolla Cross stepping forward to the right */}
            <div className="relative mx-auto aspect-[2.5/1] w-full max-w-[720px] select-none">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(66% 60% at 52% 60%, rgba(235,238,243,0.92) 0%, rgba(246,247,250,0.48) 54%, rgba(255,255,255,0) 78%)',
                }}
              />
              {/* Unified soft studio floor shadow grounding all 3 vehicles */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[4%] bottom-[4%] h-[16%] rounded-full blur-md"
                style={{
                  background:
                    'radial-gradient(50% 50% at 50% 50%, rgba(10,12,16,0.18) 0%, rgba(10,12,16,0) 100%)',
                }}
              />
              {/* Car 1 (Back-Left): Toyota Camry Emotional Red */}
              <img
                src="/images/vehicles/camry/colors/3u5-red.webp"
                alt="Toyota Camry Đỏ"
                fetchPriority="high"
                decoding="async"
                className="pointer-events-none absolute bottom-[21%] left-[0%] z-[1] w-[44%] object-contain drop-shadow-[0_12px_16px_rgba(10,12,16,0.12)]"
              />
              {/* Car 2 (Mid-Center, in front & right of Camry): Toyota Fortuner Attitude Black */}
              <img
                src="/images/vehicles/fortuner/colors/218-black.webp"
                alt="Toyota Fortuner Đen ánh kim"
                fetchPriority="high"
                decoding="async"
                className="pointer-events-none absolute bottom-[12%] left-[26%] z-[2] w-[47%] object-contain drop-shadow-[0_16px_22px_rgba(10,12,16,0.16)]"
              />
              {/* Car 3 (Front-Right, in front & right of Fortuner): Toyota Corolla Cross Cement Gray */}
              <img
                src="/images/vehicles/corolla-cross/colors/corolla-cross-1h5-cement-gray.webp"
                alt="Toyota Corolla Cross Xám ánh bạc"
                fetchPriority="high"
                decoding="async"
                className="pointer-events-none absolute right-[0%] bottom-[3%] z-[3] w-[46%] object-contain drop-shadow-[0_20px_26px_rgba(10,12,16,0.20)]"
              />
            </div>
          </div>
        </Container>
      </header>

      {/* Scroll Sentinel directly above Toolbar: pushes top Navbar upward smoothly as toolbar locks to top: 0 */}
      <div ref={toolbarSentinelRef} aria-hidden="true" className="h-0 w-full" />

      {/* ================================================================== */}
      {/* 2. STICKY MERCEDES-STYLE TOOLBAR (Locks flush at top-0!)           */}
      {/* ================================================================== */}
      <div
        className={cn(
          'sticky top-0 z-40 backdrop-blur-xl transition-shadow duration-300',
          toolbarPinned
            ? 'border-b border-line/85 bg-white/98 shadow-[0_8px_28px_rgba(10,12,16,0.06)]'
            : 'border-y border-line/75 bg-white/95',
        )}
      >
        <Container className="flex flex-wrap items-center justify-between gap-3 py-3.5">
          <div className="flex items-center">
            <div
              className={cn(
                'transition-[width,margin] duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                sidebarOpen ? 'mr-4 lg:mr-8 lg:w-[274px] lg:shrink-0 xl:mr-10' : 'mr-5 lg:w-[152px] lg:shrink-0',
              )}
            >
              {/* Desktop Sidebar Collapse Toggle (< Ẩn bộ lọc) */}
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                aria-expanded={sidebarOpen}
                className="hidden h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-ink/25 bg-white px-5 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink hover:bg-mist lg:inline-flex"
              >
                <ChevronLeft
                  size={16}
                  className={cn(
                    'transition-transform duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)]',
                    sidebarOpen ? 'rotate-0' : 'rotate-180',
                  )}
                />
                <span>{sidebarOpen ? 'Ẩn bộ lọc' : 'Hiện bộ lọc'}</span>
                {activeFilterCount > 0 ? (
                  <span className="ml-0.5 inline-flex size-5 items-center justify-center rounded-full bg-ink text-[10.5px] font-bold text-white tabular-nums">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>

              {/* Mobile Filter Drawer Trigger */}
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-ink/25 bg-white px-4 text-[13px] font-semibold text-ink transition-colors hover:border-ink hover:bg-mist lg:hidden"
              >
                <SlidersHorizontal size={15} />
                <span>Bộ lọc</span>
                {activeFilterCount > 0 ? (
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-ink text-[10.5px] font-bold text-white tabular-nums">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>
            </div>

            {/* Live Result Count Heading (glides smoothly into alignment with Card 1!) */}
            <p className="text-[15.5px] font-bold tracking-[-0.015em] text-ink tabular-nums sm:text-[17px]">
              {isPending ? 'Đang tải danh mục…' : `${filteredListings.length} Kết quả tìm kiếm`}
            </p>
          </div>

          <SortMenu value={sortBy} onChange={setSortBy} />
        </Container>
      </div>

      {/* ================================================================== */}
      {/* 3. TWO-COLUMN SHOWROOM (Smooth Animated Sidebar + Mercedes Grid)   */}
      {/* ================================================================== */}
      <section className={cn('py-8 sm:py-10', compareIds.length > 0 ? 'pb-36' : 'pb-24')}>
        <Container>
          <div className="flex items-start">
            {/* Smooth Animated Collapsible Left Sidebar (Desktop) */}
            <div
              aria-hidden={!sidebarOpen}
              className={cn(
                'hidden shrink-0 self-stretch transition-[width,margin,opacity] duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:block',
                sidebarOpen
                  ? 'mr-8 w-[274px] opacity-100 xl:mr-10'
                  : 'pointer-events-none mr-0 w-0 overflow-hidden opacity-0',
              )}
            >
              <aside
                aria-label="Bộ lọc tìm kiếm xe"
                className={cn(
                  'sticky top-[92px] max-h-[calc(100vh-112px)] w-[274px] overflow-y-auto pr-3 transition-transform duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none [scrollbar-color:rgba(10,12,16,0.16)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-button]:hidden [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-ink/15 [&::-webkit-scrollbar-track]:bg-transparent',
                  sidebarOpen ? 'translate-x-0' : '-translate-x-8',
                )}
              >
                {filterSidebarContent}
              </aside>
            </div>

            {/* Right Results Grid */}
            <div className="min-h-[680px] min-w-0 flex-1">
              {/* Active Filter Chips Row */}
              {activeFilterCount > 0 ? (
                <div className="mb-6 flex flex-wrap items-center gap-2">
                  {keyword.trim() ? (
                    <button
                      type="button"
                      onClick={() => setKeyword('')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-mist px-3 py-1 text-[12px] font-semibold text-ink hover:bg-mist-2"
                    >
                      <span>Từ khóa: “{keyword.trim()}”</span>
                      <X size={12} />
                    </button>
                  ) : null}
                  {selectedSegments.map((seg) => (
                    <button
                      key={`chip-seg-${seg}`}
                      type="button"
                      onClick={() =>
                        updateSelectedSegments((prev) => prev.filter((s) => s !== seg))
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-mist px-3 py-1 text-[12px] font-semibold text-ink hover:bg-mist-2"
                    >
                      <span>{seg}</span>
                      <X size={12} />
                    </button>
                  ))}
                  {selectedModels.map((code) => {
                    const label = models?.find((m) => m.modelCode === code)?.name ?? code;
                    return (
                      <button
                        key={`chip-model-${code}`}
                        type="button"
                        onClick={() => setSelectedModels((prev) => prev.filter((c) => c !== code))}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-mist px-3 py-1 text-[12px] font-semibold text-ink hover:bg-mist-2"
                      >
                        <span>{label}</span>
                        <X size={12} />
                      </button>
                    );
                  })}
                  {selectedFuels.map((fuel) => (
                    <button
                      key={`chip-fuel-${fuel}`}
                      type="button"
                      onClick={() => setSelectedFuels((prev) => prev.filter((f) => f !== fuel))}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-mist px-3 py-1 text-[12px] font-semibold text-ink hover:bg-mist-2"
                    >
                      <span>{fuel}</span>
                      <X size={12} />
                    </button>
                  ))}
                  {selectedSeats.map((s) => (
                    <button
                      key={`chip-seats-${s}`}
                      type="button"
                      onClick={() => setSelectedSeats((prev) => prev.filter((x) => x !== s))}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-mist px-3 py-1 text-[12px] font-semibold text-ink hover:bg-mist-2"
                    >
                      <span>{s}</span>
                      <X size={12} />
                    </button>
                  ))}
                  {selectedTransmissions.map((tr) => (
                    <button
                      key={`chip-tr-${tr}`}
                      type="button"
                      onClick={() => setSelectedTransmissions((prev) => prev.filter((x) => x !== tr))}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-mist px-3 py-1 text-[12px] font-semibold text-ink hover:bg-mist-2"
                    >
                      <span>{tr}</span>
                      <X size={12} />
                    </button>
                  ))}
                  {selectedColorFamily ? (
                    <button
                      type="button"
                      onClick={() => setSelectedColorFamily(null)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-mist px-3 py-1 text-[12px] font-semibold text-ink hover:bg-mist-2"
                    >
                      <span>Màu: {selectedColorFamily}</span>
                      <X size={12} />
                    </button>
                  ) : null}
                  {minPrice > MIN_PRICE || maxPrice < MAX_PRICE ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMinPrice(MIN_PRICE);
                        setMaxPrice(MAX_PRICE);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-mist px-3 py-1 text-[12px] font-semibold text-ink hover:bg-mist-2"
                    >
                      <span>
                        {Math.round(minPrice / 1_000_000)}tr – {Math.round(maxPrice / 1_000_000)}tr
                      </span>
                      <X size={12} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="cursor-pointer px-2 py-1 text-[12px] font-semibold text-brand-600 underline-offset-4 hover:underline"
                  >
                    Xóa tất cả
                  </button>
                </div>
              ) : null}

              {isPending ? (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-[repeat(auto-fill,minmax(350px,1fr))]">
                  {[0, 1, 2, 3].map((i) => (
                    <SkeletonCard key={i} />
                  ))}
                </div>
              ) : visibleListings.length > 0 ? (
                <>
                  <div className="grid grid-cols-1 gap-6 pb-16 sm:grid-cols-[repeat(auto-fill,minmax(350px,1fr))]">
                    {visibleListings.map((item) => (
                      <ShowroomVehicleCard
                        key={item.id}
                        item={item}
                        preferredColorFamily={selectedColorFamily}
                        isCompared={compareIds.includes(item.id)}
                        compareDisabled={compareIds.length >= 3}
                        onToggleCompare={toggleCompare}
                      />
                    ))}
                  </div>

                  {/* Mercedes-Style Pagination Progress Footer */}
                  <div className="mt-4 flex flex-col items-center">
                    <p className="text-[13px] font-medium text-muted tabular-nums">
                      Hiển thị{' '}
                      <span className="font-bold text-ink">{visibleListings.length}</span> trên{' '}
                      <span className="font-bold text-ink">{filteredListings.length}</span> Kết quả
                      tìm kiếm
                    </p>
                    <div className="mt-3 h-[3px] w-60 overflow-hidden rounded-full bg-line">
                      <div
                        className="h-full rounded-full bg-ink transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    {visibleListings.length < filteredListings.length ? (
                      <button
                        type="button"
                        onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
                        className="mt-6 inline-flex h-11 cursor-pointer items-center justify-center rounded-full border border-ink/25 bg-white px-7 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white"
                      >
                        Hiển thị thêm kết quả tìm kiếm
                      </button>
                    ) : null}
                  </div>
                </>
              ) : (
                <div className="rounded-3xl border border-dashed border-line bg-mist/40 px-6 py-20 text-center">
                  <p className="text-lg font-bold text-ink">Không tìm thấy phiên bản phù hợp</p>
                  <p className="mt-2 text-[13.5px] text-muted">
                    Thử mở rộng khoảng giá hoặc bỏ bớt tiêu chí lọc ở cột bên trái.
                  </p>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className={buttonStyles({ variant: 'primary', size: 'sm', className: 'mt-5' })}
                  >
                    Xóa toàn bộ bộ lọc
                  </button>
                </div>
              )}
            </div>
          </div>
        </Container>
      </section>

      {/* Bottom Consultation Strip */}
      <section className="border-t border-line bg-mist/60 py-14">
        <Container>
          <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
                Chưa chắc phiên bản nào phù hợp nhất?
              </h2>
              <p className="mt-1.5 text-[13.5px] text-muted">
                Chuyên viên Mekong Auto Biên Hòa sẽ giúp bạn so sánh cấu hình, chi phí lăn bánh và
                sắp xếp xe lái thử tận nơi.
              </p>
            </div>
            <div className="flex gap-3">
              <Link to="/customer/test-drives" className={buttonStyles({ variant: 'primary' })}>
                Đặt lịch lái thử
              </Link>
              <a href="tel:19006868" className={buttonStyles({ variant: 'outline' })}>
                Gọi tư vấn
              </a>
            </div>
          </div>
        </Container>
      </section>

      {/* Mobile Slide-Over Filter Drawer */}
      {mobileDrawerOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bộ lọc dòng xe"
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 z-50 flex bg-ink/55 backdrop-blur-xs lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-[330px] flex-col bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <span className="text-[15px] font-bold text-ink">Bộ lọc tìm kiếm</span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Đóng bộ lọc"
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-mist"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 pt-4">{filterSidebarContent}</div>
            <div className="border-t border-line bg-white p-4">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="flex h-11 w-full cursor-pointer items-center justify-center rounded-full bg-ink text-[13.5px] font-bold text-white"
              >
                Xem {filteredListings.length} kết quả
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Floating Bottom Compare Dock + Comparison Modal */}
      <CatalogCompareBar
        items={comparedItems}
        openModal={compareModalOpen}
        onOpenModal={() => setCompareModalOpen(true)}
        onCloseModal={() => setCompareModalOpen(false)}
        onRemove={(id) => setCompareIds((prev) => prev.filter((item) => item !== id))}
        onClear={() => {
          setCompareIds([]);
          setCompareModalOpen(false);
        }}
      />
    </div>
  );
}
