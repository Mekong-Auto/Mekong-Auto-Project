import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Package,
  Wrench,
  Check,
  ShieldCheck,
  Sparkles,
  Phone,
  ArrowRight,
  RefreshCw,
  X,
  Car,
  CalendarCheck,
  Layers,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { getPartAvailability } from '../lib/part-availability';
import type { PartSummaryDTO } from '@mekong/types';
import { getParts, getPartDetailById, getPartImageUrl } from '../services/parts';
import { loadPartCandidates, filterPartPage } from '../services/partsFilter';
import { cn } from '../lib/cn';
import { formatVND } from '../lib/format';
import { Container, Eyebrow } from '../components/ui/Section';
import { Button, buttonStyles } from '../components/ui/Button';
import { PartOrderModal, type PartOrderType } from '../components/PartOrderModal';
import { dealer } from '../data/content';

// 8 Dòng xe Toyota quen thuộc tại Việt Nam
const CAR_MODELS = [
  'Tất cả dòng xe',
  'Vios',
  'Corolla Cross',
  'Fortuner',
  'Hilux',
  'Camry',
  'Innova Cross',
  'Veloz Cross',
  'Corolla Altis',
] as const;

// Nhóm phụ tùng chuẩn hóa theo ngôn ngữ người dùng
const PART_CATEGORIES = [
  { label: 'Tất cả danh mục', query: '' },
  { label: 'Dầu nhớt & Nước làm mát', query: 'Dầu', alternative: 'Nước làm mát' },
  { label: 'Má phanh & An toàn', query: 'phanh' },
  { label: 'Lọc gió & Lọc nhớt', query: 'Lọc' },
  { label: 'Bugi đánh lửa', query: 'Bugi' },
  { label: 'Giảm xóc & Phuộc', query: 'Giảm xóc', alternative: 'Phuộc' },
  { label: 'Bơm nước làm mát', query: 'Bơm' },
  { label: 'Gạt mưa silicon', query: 'Gạt mưa' },
  { label: 'Bóng đèn pha LED', query: 'Bóng đèn' },
  { label: 'Dây curoa', query: 'curoa' },
  { label: 'Ắc quy khô', query: 'Ắc quy' },
] as const;

function categoryTerms(category: typeof PART_CATEGORIES[number]) {
  if (!category.query) return [];
  return 'alternative' in category ? [category.query, category.alternative] : [category.query];
}

const SORT_OPTIONS = [
  { value: 'partNumber,asc', label: 'Mã linh kiện tiêu chuẩn' },
  { value: 'retailPrice,asc', label: 'Giá: Thấp đến Cao' },
  { value: 'retailPrice,desc', label: 'Giá: Cao đến Thấp' },
  { value: 'partName,asc', label: 'Tên phụ tùng (A - Z)' },
] as const;

export function PartsCatalogPage() {
  const [searchParams] = useSearchParams();
  const urlModel = searchParams.get('model');
  const [keyword, setKeyword] = useState('');
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    if (urlModel) {
      const found = CAR_MODELS.find((m) => m.toLowerCase() === urlModel.toLowerCase());
      if (found) return found;
    }
    return 'Tất cả dòng xe';
  });
  const [selectedCategory, setSelectedCategory] = useState<string>('Tất cả danh mục');
  const [sortOption, setSortOption] = useState<string>('partNumber,asc');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const pageSize = 12;

  useEffect(() => {
    if (!sortMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSortMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [sortMenuOpen]);

  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.value === sortOption)?.label ?? SORT_OPTIONS[0].label;

  useEffect(() => {
    if (urlModel) {
      const found = CAR_MODELS.find((m) => m.toLowerCase() === urlModel.toLowerCase());
      if (found) {
        setSelectedModel(found);
        setPage(0);
      }
    }
  }, [urlModel]);

  // Modal Chi tiết phụ tùng
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  // Modal Đặt hẹn thay thế / Mua phụ tùng
  const [orderPart, setOrderPart] = useState<PartSummaryDTO | null>(null);
  const [orderType, setOrderType] = useState<PartOrderType>('service');

  const model = selectedModel === CAR_MODELS[0] ? '' : selectedModel;
  // Đếm theo dòng xe, độc lập với từ khóa và trang đang xem.
  const modelParts = useQuery({
    queryKey: ['customer-parts-model', model, sortOption],
    queryFn: ({ signal }) => loadPartCandidates([`[${model}]`], sortOption, signal),
    enabled: Boolean(model),
    staleTime: 60000,
    retry: false,
  });
  const allCounts = useQuery({
    queryKey: ['customer-parts-category-counts'],
    enabled: !model,
    staleTime: 60000,
    retry: false,
    queryFn: ({ signal }) => Promise.all(PART_CATEGORIES.map(async cat => {
      const terms = categoryTerms(cat);
      if (terms.length > 1) {
        // Một mã có thể khớp cả hai từ khóa.
        return (await loadPartCandidates(terms, 'partNumber,asc', signal)).length;
      }
      return (await getParts({ keyword: cat.query, status: 'ACTIVE', size: 1 })).totalElements;
    })),
  });
  const counts = useMemo(() => {
    if (!model) return allCounts.data;
    const items = modelParts.data;
    if (!items) return undefined;
    return PART_CATEGORIES.map(cat => filterPartPage(items, categoryTerms(cat), '', 0, 1).totalElements);
  }, [model, modelParts.data, allCounts.data]);

  const unavailable = selectedCategory !== PART_CATEGORIES[0].label
    && counts?.[PART_CATEGORIES.findIndex(cat => cat.label === selectedCategory)] === 0;
  const activeCategory = unavailable ? PART_CATEGORIES[0].label : selectedCategory;
  useEffect(() => {
    if (unavailable) {
      setSelectedCategory(PART_CATEGORIES[0].label);
      setPage(0);
    }
  }, [unavailable]);

  const category = PART_CATEGORIES.find(cat => cat.label === activeCategory) ?? PART_CATEGORIES[0];
  const terms = categoryTerms(category);
  const search = keyword.trim();
  const combined = terms.length > 1 || (terms.length > 0 && search !== '');
  const directQuery = terms[0] ?? search;
  const catalog = useQuery({
    refetchInterval: combined ? false : 60_000,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
    enabled: !model,
    queryKey: combined
      ? ['customer-parts-candidates', terms, sortOption]
      : ['customer-parts-catalog', directQuery, page, pageSize, sortOption],
    queryFn: async ({ signal }) => combined
      ? loadPartCandidates(terms, sortOption, signal)
      : getParts({ keyword: directQuery, status: 'ACTIVE', page, size: pageSize, sort: sortOption }),
    retry: false,
  });
  const current = model ? modelParts : catalog;
  const { isPending, isError, error, isFetching } = current;
  const data = Array.isArray(current.data)
    ? filterPartPage(current.data, terms, search, page, pageSize)
    : current.data;
  const refetch = () => {
    if (!model) void allCounts.refetch();
    void current.refetch();
  };

  // Dùng chung truy vấn chi tiết khi xem sản phẩm và khi đặt hẹn.
  const activePartId = selectedPartId ?? orderPart?.partId;
  const { data: partDetail, isLoading: isLoadingDetail, dataUpdatedAt } = useQuery({
    queryKey: ['customer-part-detail', activePartId],
    queryFn: () => (activePartId ? getPartDetailById(activePartId) : null),
    enabled: !!activePartId,
    refetchInterval: 60_000,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
  });

  const activeRow = data?.content.find(item => item.partId === activePartId);
  const latestPart = activeRow && current.dataUpdatedAt > dataUpdatedAt
    ? activeRow
    : partDetail ?? activeRow;
  const detailStock = latestPart && getPartAvailability(latestPart);

  const closePartModal = () => {
    if (activeRow && latestPart && (
      activeRow.quantityAvailable !== latestPart.quantityAvailable ||
      activeRow.stockStatus !== latestPart.stockStatus ||
      activeRow.status !== latestPart.status
    )) {
      void current.refetch();
    }
    setSelectedPartId(null);
    setOrderPart(null);
  };

  const handleOpenDetail = (id: string) => {
    setSelectedPartId(id);
  };

  const handleOpenOrder = (part: PartSummaryDTO, type: PartOrderType = 'service') => {
    if (!getPartAvailability(part).maxQuantity) return;
    setOrderPart(part);
    setOrderType(type);
  };

  // Trích xuất tên dòng xe từ tên phụ tùng: "[Corolla Cross] ..." -> "Corolla Cross"
  const extractCarModel = (partName: string) => {
    const match = partName.match(/^\[(.*?)\]/);
    return match ? match[1] : 'Toyota';
  };

  // Làm sạch tên phụ tùng hiển thị (bỏ phần [Model])
  const cleanPartName = (partName: string) => {
    return partName.replace(/^\[(.*?)\]\s*/, '');
  };

  // Tự động cuộn mượt về đầu danh mục phụ tùng khi đổi bộ lọc hoặc phân trang
  const scrollToCatalogTop = () => {
    const anchor = document.getElementById('catalog-scroll-anchor');
    if (anchor) {
      const anchorTop = anchor.getBoundingClientRect().top + window.scrollY - 60;
      if (window.scrollY > anchorTop) {
        window.scrollTo({
          top: anchorTop,
          behavior: 'smooth',
        });
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-white text-ink">
      {/* 1. HERO SECTION SANG TRỌNG CHUẨN THƯƠNG HIỆU MEKONG AUTO TOYOTA */}
      <section className="relative overflow-hidden border-b border-line bg-gradient-to-b from-mist/50 via-white to-white pt-24 pb-12 sm:pt-28 sm:pb-14">
        <Container>
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Cột trái (5 cols): Tiêu đề, thông điệp thương hiệu & cụm nút hành động */}
            <div className="lg:col-span-5">
              <div className="flex items-center gap-3 text-brand-600">
                <span className="h-px w-10 bg-brand-600/50" />
                <Eyebrow tone="brand">Mekong Auto · Phụ Tùng Chính Hãng</Eyebrow>
              </div>

              <h1 className="mt-4 text-[clamp(2.3rem,4.4vw,3.6rem)] leading-[1.02] font-extrabold tracking-[-0.04em] text-ink">
                Linh kiện hoàn hảo,
                <br />
                một chuẩn mực.
              </h1>

              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted sm:text-base">
                100% linh kiện và phụ tùng chính hãng Toyota nhập khẩu trực tiếp. Đảm bảo tính đồng bộ tuyệt đối,
                độ bền vượt trội và an toàn tối đa cho mỗi hành trình của bạn.
              </p>

              {/* Các nút hành động chính xếp ngang chuẩn trang chủ */}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="#catalog-search"
                  className={buttonStyles({ variant: 'brand', size: 'lg' })}
                >
                  Tra cứu phụ tùng
                  <ArrowRight size={17} />
                </a>
                <Link
                  to="/customer/service-bookings"
                  className={buttonStyles({ variant: 'outline', size: 'lg' })}
                >
                  Đặt lịch bảo dưỡng
                </Link>
              </div>

              <div className="mt-4 flex items-center gap-2 text-xs text-muted">
                <Phone size={14} className="text-brand-600" />
                <span>Cần tra cứu nhanh mã linh kiện? Gọi hotline</span>
                <a
                  href={dealer.hotlineHref}
                  className="font-bold text-ink hover:text-brand-600 transition-colors"
                >
                  {dealer.hotline}
                </a>
              </div>
            </div>

            {/* Cột phải (7 cols): Toàn cảnh bóc tách linh kiện fit vừa vặn, hòa viền mềm mại vào nền trắng */}
            <div className="relative flex items-center justify-center lg:col-span-7 lg:justify-end">
              <div className="relative w-full max-w-[860px]">
                <img
                  src="/images/catalog/hero-parts.webp"
                  alt="Toàn cảnh linh kiện và phụ tùng xe Toyota Mekong Auto"
                  className="w-full object-contain select-none"
                  loading="eager"
                />

                {/* Dải gradient hòa mềm 4 mép ảnh vào nền trắng trang web, không lộ vệt cắt xén */}
                <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-white via-white/80 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white via-white/70 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white via-white/70 to-transparent" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-white to-transparent" />
              </div>
            </div>
          </div>

          {/* Dải chỉ số cam kết chất lượng dưới chân Hero (Chuẩn phong cách Trang chủ) */}
          <div className="mt-12 flex flex-wrap items-center justify-between gap-6 border-t border-line/80 pt-6 sm:mt-14">
            <div className="grid grid-cols-2 gap-4 sm:flex sm:flex-wrap sm:items-center sm:gap-x-10 lg:gap-x-12">
              <div>
                <p className="text-xl font-extrabold tracking-tight text-ink tabular-nums sm:text-2xl">100%</p>
                <p className="text-[12px] text-muted">Chính hãng Toyota Motor</p>
              </div>
              <div>
                <p className="text-xl font-extrabold tracking-tight text-ink tabular-nums sm:text-2xl">12 - 36 Tháng</p>
                <p className="text-[12px] text-muted">Bảo hành tiêu chuẩn toàn cầu</p>
              </div>
              <div>
                <p className="text-xl font-extrabold tracking-tight text-ink tabular-nums sm:text-2xl">25 Khoang</p>
                <p className="text-[12px] text-muted">Xưởng dịch vụ kỹ thuật cao</p>
              </div>
              <div>
                <p className="text-xl font-extrabold tracking-tight text-brand-600 tabular-nums sm:text-2xl">
                  {data?.totalElements ? `${data.totalElements.toLocaleString('vi-VN')}+` : '6.000+'}
                </p>
                <p className="text-[12px] text-muted">Mã linh kiện trong catalog</p>
              </div>
            </div>

            <a
              href="#catalog-search"
              className="hidden items-center gap-2 text-[12px] font-semibold text-muted hover:text-ink sm:flex transition-colors"
            >
              Cuộn để khám phá
              <ChevronDown size={14} className="animate-bounce" />
            </a>
          </div>
        </Container>
      </section>

      {/* Điểm neo cuộn về đầu danh mục phụ tùng */}
      <div id="catalog-scroll-anchor" className="scroll-mt-[58px]" />

      {/* 2. THANH TÌM KIẾM & BỘ LỌC DÒNG XE THÔNG MINH (STICKY TOOLBAR) */}
      <section id="catalog-search" className="sticky top-[58px] z-30 border-b border-line bg-white/95 backdrop-blur-xl shadow-xs">
        <Container className="py-3.5">
          <div className="flex flex-col gap-3.5">
            {/* Hàng 1: Ô tìm kiếm từ khóa & Sắp xếp giá */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="absolute top-1/2 left-4 -translate-y-1/2 text-muted/70" size={17} />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Tìm linh kiện bạn cần: Má phanh, Lọc nhớt, Bugi, Dầu nhớt 5W-30, Gạt mưa, PT-000001..."
                  className="h-11 w-full rounded-full border border-line bg-mist/60 pr-10 pl-11 text-[13.5px] font-medium text-ink transition-colors placeholder:text-muted/60 focus:border-brand-500 focus:bg-white focus:outline-none"
                />
                {keyword && (
                  <button
                    type="button"
                    onClick={() => {
                      setKeyword('');
                      setPage(0);
                    }}
                    className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-full p-1 text-muted hover:text-ink"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden text-xs font-semibold text-muted lg:inline">Sắp xếp:</span>
                <div ref={sortMenuRef} className="relative">
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={sortMenuOpen}
                    aria-label="Sắp xếp phụ tùng"
                    onClick={() => setSortMenuOpen((prev) => !prev)}
                    className={cn(
                      'inline-flex h-11 min-w-[196px] cursor-pointer items-center justify-between gap-2.5 rounded-full border bg-white px-4 text-xs font-semibold text-ink shadow-xs transition-colors',
                      sortMenuOpen
                        ? 'border-ink ring-1 ring-ink/10'
                        : 'border-line hover:border-ink/30',
                    )}
                  >
                    <span className="truncate">{activeSortLabel}</span>
                    <ChevronDown
                      size={15}
                      aria-hidden="true"
                      className={cn(
                        'shrink-0 text-muted transition-transform duration-200',
                        sortMenuOpen && 'rotate-180 text-ink',
                      )}
                    />
                  </button>

                  {sortMenuOpen ? (
                    <div
                      role="listbox"
                      aria-label="Tùy chọn sắp xếp phụ tùng"
                      className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-[0_18px_44px_rgba(10,12,16,0.14)]"
                    >
                      {SORT_OPTIONS.map((opt) => {
                        const selected = opt.value === sortOption;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setSortOption(opt.value);
                              setSortMenuOpen(false);
                              setPage(0);
                              scrollToCatalogTop();
                            }}
                            className={cn(
                              'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors',
                              selected
                                ? 'bg-mist text-ink'
                                : 'text-ink/75 hover:bg-mist/60 hover:text-ink',
                            )}
                          >
                            <span>{opt.label}</span>
                            {selected ? <Check size={14} className="shrink-0 text-brand-600" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Hàng 2: Chọn dòng xe Toyota */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
              <span className="mr-1 hidden items-center gap-1 text-[11px] font-bold tracking-wider text-muted uppercase sm:flex">
                <Car size={13} /> Dòng xe:
              </span>
              {CAR_MODELS.map((model) => (
                <button
                  key={model}
                  type="button"
                  onClick={() => {
                    setSelectedModel((prev) => (prev === model && model !== 'Tất cả dòng xe' ? 'Tất cả dòng xe' : model));
                    setPage(0);
                    scrollToCatalogTop();
                  }}
                  className={cn(
                    'shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-all',
                    selectedModel === model
                      ? 'bg-ink text-white shadow-sm ring-1 ring-ink/20 font-bold'
                      : 'border border-line/80 bg-white text-muted hover:border-slate-300 hover:bg-slate-50 hover:text-ink',
                  )}
                >
                  {model}
                </button>
              ))}
            </div>

            {/* Hàng 3: Danh mục nhóm phụ tùng */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <span className="mr-1 hidden items-center gap-1 text-[11px] font-bold tracking-wider text-muted uppercase sm:flex">
                <Layers size={13} /> Nhóm:
              </span>
              {PART_CATEGORIES.map((cat, index) => (
                <button
                  key={cat.label}
                  aria-pressed={activeCategory === cat.label}
                  disabled={index > 0 && counts?.[index] === 0}
                  title={index > 0 && counts?.[index] === 0 ? 'Chưa có sản phẩm cho lựa chọn này' : undefined}
                  type="button"
                  onClick={() => {
                    setSelectedCategory((prev) => (prev === cat.label && cat.label !== 'Tất cả danh mục' ? 'Tất cả danh mục' : cat.label));
                    setPage(0);
                    scrollToCatalogTop();
                  }}
                  className={cn(
                    'shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                    activeCategory === cat.label
                      ? 'bg-ink text-white shadow-sm ring-1 ring-ink/20 font-bold'
                      : 'border border-line/80 bg-white text-muted hover:border-slate-300 hover:bg-slate-50 hover:text-ink',
                  )}
                >
                  {cat.label}
                  <span className="ml-1.5 inline-block min-w-5 rounded-full bg-current/10 px-1.5 text-[11px] font-semibold tabular-nums">
                    {counts?.[index]?.toLocaleString('vi-VN') ?? (allCounts.isError && !model ? '—' : '…')}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* 3. LƯỚI SẢN PHẨM PHỤ TÙNG KHÁCH HÀNG (CARD GRID) */}
      <section className="py-10 lg:py-14">
        <Container>
          {/* Thông tin kết quả & Trạng thái */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
            <div>
              Hiển thị{' '}
              <span className="font-bold text-ink">{data?.content ? data.content.length : 0}</span> trên tổng số{' '}
              <span className="font-bold text-ink">
                {data?.totalElements ? data.totalElements.toLocaleString('vi-VN') : 0}
              </span>{' '}
              linh kiện chính hãng
              {(selectedModel !== 'Tất cả dòng xe' || activeCategory !== 'Tất cả danh mục' || keyword.trim()) && (
                <span className="ml-2 font-medium text-brand-600">
                  (Đang lọc:{' '}
                  {[
                    selectedModel !== 'Tất cả dòng xe' ? `Xe ${selectedModel}` : '',
                    activeCategory !== 'Tất cả danh mục' ? activeCategory : '',
                    keyword.trim() ? `"${keyword.trim()}"` : '',
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                  )
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isError ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700">
                  <AlertTriangle size={12} /> Lỗi kết nối dịch vụ phụ tùng
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 size={12} /> Nhận tại quầy hoặc lắp đặt tại xưởng
                </span>
              )}
              <button
                type="button"
                onClick={() => refetch()}
                className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-700"
                title="Tải lại dữ liệu"
              >
                <RefreshCw size={12} className={isFetching ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {/* Loading state */}
          {isPending && (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="h-64 animate-pulse rounded-3xl border border-line bg-mist/60 p-6" />
              ))}
            </div>
          )}

          {/* Connection Error state (Báo lỗi kết nối máy chủ rõ ràng cho QA khi backend chưa chạy) */}
          {!isPending && isError && (
            <div className="rounded-4xl border border-red-200 bg-red-50/50 p-8 sm:p-12 text-center shadow-xs">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-red-100 text-red-600">
                <AlertTriangle size={28} />
              </div>
              <h3 className="mt-4 text-lg font-bold text-ink">Không thể kết nối máy chủ phụ tùng</h3>
              <p className="mx-auto mt-2 max-w-lg text-sm text-muted">
                {error instanceof Error
                  ? error.message
                  : 'Dịch vụ phụ tùng backend (cổng 8085) hiện không phản hồi. Vui lòng kiểm tra trạng thái máy chủ.'}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Button
                  variant="brand"
                  size="sm"
                  onClick={() => refetch()}
                  disabled={isFetching}
                >
                  <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
                  Thử kết nối lại
                </Button>
              </div>
            </div>
          )}

          {/* Empty state (Chỉ hiển thị khi kết nối thành công nhưng không có linh kiện khớp bộ lọc) */}
          {!isPending && !isError && (!data?.content || data.content.length === 0) && (
            <div className="rounded-4xl border border-dashed border-line bg-mist/30 py-20 text-center">
              <Package className="mx-auto size-12 text-muted/50" />
              <h3 className="mt-4 text-lg font-bold text-ink">Không tìm thấy linh kiện tương thích</h3>
              <p className="mt-1 text-sm text-muted">
                Bạn hãy thử tìm với từ khóa ngắn gọn hơn hoặc chọn dòng xe khác.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-6"
                onClick={() => {
                  setKeyword('');
                  setSelectedModel('Tất cả dòng xe');
                  setSelectedCategory('Tất cả danh mục');
                  setPage(0);
                  scrollToCatalogTop();
                }}
              >
                Đặt lại bộ lọc
              </Button>
            </div>
          )}

          {/* Grid sản phẩm (Chỉ hiển thị phụ tùng Đang kinh doanh) */}
          {!isPending && !isError && data?.content && data.content.length > 0 && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {data.content
                .filter((part) => (part.status || 'ACTIVE') === 'ACTIVE')
                .map((row) => {
                const part = latestPart?.partId === row.partId ? latestPart : row;
                const stock = getPartAvailability(part);
                const modelTag = extractCarModel(part.partName);
                const title = cleanPartName(part.partName);

                return (
                  <div
                    key={part.partId}
                    className="group relative flex flex-col justify-between rounded-3xl border border-line bg-white p-6 shadow-xs transition-all duration-300 hover:border-brand-200 hover:shadow-lg"
                  >
                    <div>
                      {/* Huy hiệu Dòng xe & Mã SKU */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold tracking-wider text-ink-2 uppercase">
                          <Car size={11} className="text-brand-600" /> {modelTag}
                        </span>
                        <span className="font-mono text-[11.5px] font-semibold text-muted">
                          {part.partNumber}
                        </span>
                      </div>

                      {/* Ảnh minh hoạ phụ tùng */}
                      <div className="relative mt-3 flex h-36 w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-slate-50 to-mist/60 p-3 transition-colors group-hover:bg-brand-50/20">
                        <img
                          src={getPartImageUrl(part.partName)}
                          alt={title}
                          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105 select-none"
                          loading="lazy"
                        />
                      </div>

                      {/* Tên linh kiện */}
                      <h3 className="mt-3.5 text-[15px] font-bold leading-snug text-ink transition-colors group-hover:text-brand-600 line-clamp-2">
                        {title}
                      </h3>

                      {/* Thông tin quy cách & Tiêu chuẩn */}
                      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-lg bg-mist px-2.5 py-1 font-medium text-ink-2">
                          Quy cách: <strong>{part.unit}</strong>
                        </span>
                        <span className={`rounded-lg px-2.5 py-1 font-medium ${stock.color}`}>
                          {stock.label}
                        </span>
                      </div>
                    </div>

                    {/* Phần Chân thẻ: Giá & Nút tương tác */}
                    <div className="mt-6 border-t border-line/80 pt-4">
                      <div className="flex items-baseline justify-between">
                        <span className="text-[11px] font-semibold text-muted">Giá niêm yết</span>
                        <div className="text-lg font-extrabold text-ink tabular-nums">
                          {formatVND(part.retailPrice)}
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 text-xs"
                          onClick={() => handleOpenDetail(part.partId)}
                        >
                          Xem chi tiết
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          className="h-10 text-xs font-bold"
                          disabled={!stock.maxQuantity}
                          onClick={() => handleOpenOrder(part, 'service')}
                        >
                          {stock.maxQuantity ? 'Hẹn lắp đặt' : 'Chưa thể đặt'}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 4. THANH PHÂN TRANG (PAGINATION) */}
          {data && data.totalPages > 1 && (
            <div className="mt-12 flex flex-col items-center justify-between gap-4 rounded-3xl border border-line bg-mist/50 p-4 sm:flex-row shadow-xs">
              <p className="text-xs font-semibold text-muted">
                Trang <span className="text-ink">{data.page + 1}</span> / {data.totalPages} (Tổng cộng{' '}
                {data.totalElements.toLocaleString('vi-VN')} phụ tùng)
              </p>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-3 text-xs"
                  disabled={data.first || isFetching}
                  onClick={() => {
                    setPage((p) => Math.max(0, p - 1));
                    scrollToCatalogTop();
                  }}
                >
                  Trang trước
                </Button>

                <div className="flex items-center gap-1 px-1">
                  {[...Array(Math.min(5, data.totalPages))].map((_, idx) => {
                    let pNum = idx;
                    if (data.page > 2 && data.totalPages > 5) {
                      pNum = data.page - 2 + idx;
                      if (pNum >= data.totalPages) pNum = data.totalPages - 5 + idx;
                    }
                    if (pNum < 0 || pNum >= data.totalPages) return null;
                    return (
                      <button
                        key={pNum}
                        type="button"
                        onClick={() => {
                          setPage(pNum);
                          scrollToCatalogTop();
                        }}
                        className={cn(
                          'size-8 rounded-full text-xs font-bold transition-all',
                          data.page === pNum
                            ? 'bg-ink text-white shadow-xs'
                            : 'text-muted hover:bg-white hover:text-ink',
                        )}
                      >
                        {pNum + 1}
                      </button>
                    );
                  })}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-3 text-xs"
                  disabled={data.last || isFetching}
                  onClick={() => {
                    setPage((p) => p + 1);
                    scrollToCatalogTop();
                  }}
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}
        </Container>
      </section>

      {/* 5. VÌ SAO NÊN CHỌN PHỤ TÙNG CHÍNH HÃNG TẠI MEKONG AUTO (SHOWCASE XE SẮC NÉT & TIÊU CHUẨN 3S) */}
      <section className="border-t border-line/80 bg-gradient-to-b from-slate-50 via-white to-slate-50/60 py-20 lg:py-24">
        <Container>
          {/* Header tiêu đề tiêu chuẩn dịch vụ đại lý 3S */}
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            {/* Huy hiệu Badge sang trọng chuẩn thương hiệu */}
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200/80 bg-brand-50/70 px-4 py-1.5 shadow-xs backdrop-blur-xs">
              <span className="size-2 rounded-full bg-brand-600 animate-pulse" />
              <span className="text-[11px] font-bold tracking-[0.18em] text-brand-700 uppercase">
                Tiêu chuẩn dịch vụ đại lý 3S · Mekong Auto
              </span>
            </div>

            {/* Tiêu đề chính trau chuốt typography: Chữ mực sâu kết hợp điểm nhấn dải màu thương hiệu */}
            <h2 className="mt-4 text-[clamp(2rem,3.8vw,3rem)] leading-[1.12] font-extrabold tracking-[-0.035em] text-ink">
              An tâm tuyệt đối với
              <br className="hidden sm:inline" />
              <span className="ml-0 sm:ml-2.5 bg-gradient-to-r from-brand-700 via-brand-600 to-brand-500 bg-clip-text text-transparent">
                phụ tùng Toyota chính hãng
              </span>
            </h2>

            {/* Mô tả phụ: Chữ ngắt dòng chuẩn xác, không bị rớt chữ đơn lẻ hay dấu ngoặc */}
            <p className="mt-4 max-w-2xl text-[14.5px] leading-relaxed text-muted/90 sm:text-base text-pretty">
              100% phụ tùng thay thế đều được kiểm định xuất xưởng từ Toyota Motor, đồng bộ lịch sử trực tiếp
              vào sổ điện tử theo số định danh VIN và áp dụng chế độ bảo hành chính hãng toàn cầu.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
            {/* Cột trái: Thẻ hình ảnh xe Toyota Hilux sắc nét nguyên bản, không bị che mờ */}
            <div className="flex flex-col overflow-hidden rounded-4xl border border-line bg-white shadow-xs transition-all duration-300 hover:border-slate-300 hover:shadow-xl group lg:col-span-6">
              {/* Khung ảnh xe sắc nét 100%, giữ nguyên tỉ lệ 16:10 tự nhiên không méo ảnh */}
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                <img
                  src="/images/vehicles/hilux/hero/hero-hilux.webp"
                  alt="Toyota Hilux Trailhunter 2026 phụ tùng và dịch vụ chính hãng Mekong Auto"
                  className="size-full object-cover object-[72%_50%] transition-transform duration-700 group-hover:scale-105 select-none"
                  loading="eager"
                />

                {/* Huy hiệu trên ảnh xe */}
                <div className="absolute top-4 left-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/95 px-3 py-1 text-xs font-bold text-ink shadow-sm backdrop-blur-md">
                    <Car size={13} className="text-brand-600" /> Toyota Hilux Trailhunter 2026
                  </span>
                </div>

                <div className="absolute bottom-4 right-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-black/60 px-3 py-1 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md">
                    Hình ảnh thực tế xe chính hãng
                  </span>
                </div>
              </div>

              {/* Phần thông tin bên dưới ảnh: Thông thoáng, sang trọng, không che lấp xe */}
              <div className="flex flex-1 flex-col justify-between p-6 sm:p-7">
                <div>
                  <div className="flex items-center justify-between text-xs font-bold tracking-wider text-brand-600 uppercase">
                    <span>Khung Gầm & Hệ Dẫn Động 4x4</span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold lowercase">
                      <CheckCircle2 size={13} /> Lắp đặt tại xưởng
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-xl font-extrabold text-ink sm:text-2xl">
                    Vững Vàng Mọi Địa Hình Với Linh Kiện Chuẩn Hãng
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-muted">
                    Tra cứu tồn kho giảm xóc, rô-tuyn, phanh đĩa và lọc nhớt cho xe bán tải và SUV trước khi đặt lịch lắp đặt tại xưởng Mekong Auto.
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line/70 pt-5">
                  <Link
                    to="/customer/service-bookings"
                    className={buttonStyles({ variant: 'brand', size: 'md' })}
                  >
                    Đặt lịch bảo dưỡng định kỳ
                    <ArrowRight size={15} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedModel('Hilux');
                      setPage(0);
                      scrollToCatalogTop();
                    }}
                    className={buttonStyles({ variant: 'outline', size: 'md' })}
                  >
                    Xem phụ tùng Hilux
                  </button>
                </div>
              </div>
            </div>

            {/* Cột phải: 4 Trụ cột cam kết dịch vụ (Lưới 2x2 cân đối, chữ không bao giờ bị ngắt dòng) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
              {/* Thẻ 1 */}
              <div className="flex flex-col justify-between rounded-3xl border border-line bg-white p-5 sm:p-6 shadow-xs transition-all duration-300 hover:border-brand-200 hover:shadow-lg">
                <div>
                  <div className="flex size-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                    <ShieldCheck size={22} />
                  </div>
                  <h4 className="mt-4 text-[15px] font-bold text-ink tracking-tight leading-snug">
                    <span className="inline-block">100% Xuất Xưởng</span> <span className="inline-block">Toyota</span>
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Có tem chống hàng giả, mã vạch QR truy xuất nguồn gốc từ các nhà máy Toyota toàn cầu.
                  </p>
                </div>
                <div className="mt-5 flex items-center gap-1.5 border-t border-line/70 pt-3 text-[11px] font-semibold text-blue-700">
                  <CheckCircle2 size={12} /> Tiêu chuẩn OEM chính hãng
                </div>
              </div>

              {/* Thẻ 2: Xưởng Dịch Vụ 25 Khoang (Được bảo vệ không bị ngắt chữ Dịch Vụ) */}
              <div className="flex flex-col justify-between rounded-3xl border border-line bg-white p-5 sm:p-6 shadow-xs transition-all duration-300 hover:border-brand-200 hover:shadow-lg">
                <div>
                  <div className="flex size-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                    <Wrench size={22} />
                  </div>
                  <h4 className="mt-4 text-[15px] font-bold text-ink tracking-tight leading-snug">
                    <span className="inline-block">Xưởng Dịch Vụ</span> <span className="inline-block">25 Khoang</span>
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Thiết bị kiểm định cân bằng động, máy chẩn đoán điện tử GTS chuyên dụng cho xe Toyota.
                  </p>
                </div>
                <div className="mt-5 flex items-center gap-1.5 border-t border-line/70 pt-3 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 size={12} /> Kỹ thuật viên đạt chuẩn hãng
                </div>
              </div>

              {/* Thẻ 3 */}
              <div className="flex flex-col justify-between rounded-3xl border border-line bg-white p-5 sm:p-6 shadow-xs transition-all duration-300 hover:border-brand-200 hover:shadow-lg">
                <div>
                  <div className="flex size-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                    <CalendarCheck size={22} />
                  </div>
                  <h4 className="mt-4 text-[15px] font-bold text-ink tracking-tight leading-snug">
                    <span className="inline-block">Bảo Hành</span> <span className="inline-block">Minh Bạch</span>
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Bảo hành từ 12 đến 36 tháng hoặc 20.000 km. Đổi mới 1:1 nếu có lỗi kỹ thuật từ nhà sản xuất.
                  </p>
                </div>
                <div className="mt-5 flex items-center gap-1.5 border-t border-line/70 pt-3 text-[11px] font-semibold text-amber-700">
                  <CheckCircle2 size={12} /> Cam kết bảo hành chính ngạch
                </div>
              </div>

              {/* Thẻ 4 */}
              <div className="flex flex-col justify-between rounded-3xl border border-line bg-white p-5 sm:p-6 shadow-xs transition-all duration-300 hover:border-brand-200 hover:shadow-lg">
                <div>
                  <div className="flex size-11 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
                    <Sparkles size={22} />
                  </div>
                  <h4 className="mt-4 text-[15px] font-bold text-ink tracking-tight leading-snug">
                    <span className="inline-block">Lưu Vết</span> <span className="inline-block">Sổ Điện Tử</span>
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Đồng bộ lịch sử thay thế phụ tùng lên ứng dụng di động và cổng tra cứu khách hàng Mekong Auto.
                  </p>
                </div>
                <div className="mt-5 flex items-center gap-1.5 border-t border-line/70 pt-3 text-[11px] font-semibold text-purple-700">
                  <CheckCircle2 size={12} /> Tra cứu theo số VIN 24/7
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* 6. MODAL CHI TIẾT LINH KIỆN (USER-FRIENDLY POPUP) */}
      {selectedPartId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-xl rounded-4xl border border-line bg-white p-6 sm:p-8 shadow-2xl">
            <button
              type="button"
              onClick={closePartModal}
              className="absolute top-6 right-6 rounded-full p-2 text-muted hover:bg-mist hover:text-ink"
            >
              <X size={18} />
            </button>

            {isLoadingDetail ? (
              <div className="py-16 text-center">
                <RefreshCw className="mx-auto size-8 animate-spin text-brand-600" />
                <p className="mt-3 text-xs font-semibold text-muted">Đang nạp thông tin linh kiện...</p>
              </div>
            ) : partDetail && detailStock && latestPart ? (
              <div>
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                  <div className="flex h-36 w-full sm:w-40 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-slate-50 to-mist/60 p-3 border border-line">
                    <img
                      src={getPartImageUrl(partDetail.partName)}
                      alt={cleanPartName(partDetail.partName)}
                      className="h-full w-full object-contain select-none"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-ink-2 uppercase">
                        <Car size={12} className="text-brand-600" /> {extractCarModel(partDetail.partName)}
                      </span>
                      <span className="font-mono text-xs font-semibold text-muted">{partDetail.partNumber}</span>
                    </div>

                    <h2 className="mt-2 text-xl sm:text-2xl font-extrabold text-ink">
                      {cleanPartName(partDetail.partName)}
                    </h2>
                    <p className="mt-1 text-xs text-muted">Phụ tùng chính hãng đạt chứng nhận kiểm định chất lượng Toyota</p>
                  </div>
                </div>

                {/* Các thông số kỹ thuật phục vụ người dùng */}
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-line bg-mist/60 p-3.5">
                    <span className="text-[11px] font-bold text-muted uppercase">Quy cách</span>
                    <p className="mt-0.5 text-sm font-bold text-ink">{partDetail.unit}</p>
                  </div>
                  <div className="rounded-2xl border border-line bg-mist/60 p-3.5">
                    <span className="text-[11px] font-bold text-muted uppercase">Thời hạn bảo hành</span>
                    <p className="mt-0.5 text-sm font-bold text-emerald-600">{partDetail.warrantyMonths} Tháng</p>
                  </div>
                  <div className="rounded-2xl border border-line bg-mist/60 p-3.5">
                    <span className="text-[11px] font-bold text-muted uppercase">Tình trạng</span>
                    <p className={`mt-1 w-fit rounded-lg px-2 py-1 text-sm font-bold ${detailStock.color}`}>
                      {detailStock.label}
                    </p>
                  </div>
                </div>

                {/* Khung giá & Hành động */}
                <div className="mt-6 flex flex-col gap-4 rounded-3xl border border-brand-100 bg-brand-50/70 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="text-xs font-semibold text-brand-700">Giá niêm yết phụ tùng</span>
                    <div className="text-2xl font-extrabold text-brand-900 tabular-nums">
                      {formatVND(partDetail.retailPrice)}
                    </div>
                  </div>

                  {!detailStock.maxQuantity ? (
                    <Button variant="outline" size="md" disabled className="cursor-not-allowed opacity-60">
                      Chưa thể đặt
                    </Button>
                  ) : (
                    <Button
                      variant="brand"
                      size="md"
                      onClick={() => {
                        setSelectedPartId(null);
                        handleOpenOrder(latestPart, 'service');
                      }}
                    >
                      Đặt lịch hẹn lắp đặt ngay
                    </Button>
                  )}
                </div>

                <p className="mt-4 text-center text-xs text-muted">
                  Được kiểm tra miễn phí độ rơ, phanh và áp suất lốp khi lắp ráp tại xưởng dịch vụ Mekong Auto.
                </p>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* 7. MODAL ĐẶT MUA / HẸN THAY THẾ TẠI XƯỞNG */}
      <PartOrderModal
        part={orderPart ? latestPart ?? orderPart : null}
        initialOrderType={orderType}
        onClose={closePartModal}
      />
    </div>
  );
}
