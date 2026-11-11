import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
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
  SlidersHorizontal,
  Clock,
  Car,
  BadgeCheck,
  CalendarCheck,
  Layers,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
} from 'lucide-react';
import type { PartSummaryDTO, PartDetailDTO } from '@mekong/types';
import { getParts, getPartDetailById } from '../services/parts';
import { cn } from '../lib/cn';
import { formatVND } from '../lib/format';
import { Container, Eyebrow } from '../components/ui/Section';
import { Button, buttonStyles } from '../components/ui/Button';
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
  'Raize',
  'Veloz Cross',
] as const;

// Nhóm phụ tùng chuẩn hóa theo ngôn ngữ người dùng
const PART_CATEGORIES = [
  { label: 'Tất cả danh mục', query: '' },
  { label: 'Dầu nhớt & Nước làm mát', query: 'Dầu' },
  { label: 'Má phanh & An toàn', query: 'phanh' },
  { label: 'Lọc gió & Lọc nhớt', query: 'Lọc' },
  { label: 'Bugi đánh lửa', query: 'Bugi' },
  { label: 'Giảm xóc & Phuộc', query: 'Giảm xóc' },
  { label: 'Bơm nước làm mát', query: 'Bơm' },
  { label: 'Gạt mưa silicon', query: 'Gạt mưa' },
  { label: 'Bóng đèn pha LED', query: 'Bóng đèn' },
  { label: 'Dây curoa', query: 'curoa' },
  { label: 'Ắc quy khô', query: 'Ắc quy' },
] as const;

export function PartsCatalogPage() {
  const [keyword, setKeyword] = useState('');
  const [selectedModel, setSelectedModel] = useState<string>('Tất cả dòng xe');
  const [selectedCategory, setSelectedCategory] = useState<string>('Tất cả danh mục');
  const [sortOption, setSortOption] = useState<string>('partNumber,asc');
  const [page, setPage] = useState(0);
  const pageSize = 12;

  // Modal Chi tiết phụ tùng
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  // Modal Đặt hẹn thay thế / Mua phụ tùng
  const [orderPart, setOrderPart] = useState<PartSummaryDTO | null>(null);
  const [orderType, setOrderType] = useState<'service' | 'pickup'>('service');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [carPlate, setCarPlate] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [orderSuccess, setOrderSuccess] = useState(false);

  // Ghép từ khóa tìm kiếm
  const effectiveKeyword = useMemo(() => {
    const tokens: string[] = [];
    if (selectedModel !== 'Tất cả dòng xe') {
      tokens.push(selectedModel);
    }
    const catObj = PART_CATEGORIES.find((c) => c.label === selectedCategory);
    if (catObj && catObj.query) {
      tokens.push(catObj.query);
    }
    if (keyword.trim()) {
      tokens.push(keyword.trim());
    }
    return tokens.join(' ');
  }, [selectedModel, selectedCategory, keyword]);

  // Query dữ liệu phụ tùng
  const { data, isPending, isFetching, refetch } = useQuery({
    queryKey: ['customer-parts-catalog', effectiveKeyword, page, pageSize, sortOption],
    queryFn: () => getParts({ keyword: effectiveKeyword, page, size: pageSize, sort: sortOption }),
  });

  // Query chi tiết phụ tùng khi mở modal
  const { data: partDetail, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['customer-part-detail', selectedPartId],
    queryFn: () => (selectedPartId ? getPartDetailById(selectedPartId) : null),
    enabled: !!selectedPartId,
  });

  const handleOpenDetail = (id: string) => {
    setSelectedPartId(id);
  };

  const handleOpenOrder = (part: PartSummaryDTO, type: 'service' | 'pickup' = 'service') => {
    setOrderPart(part);
    setOrderType(type);
    setOrderSuccess(false);
  };

  const handleConfirmOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerPhone.trim()) return;
    setOrderSuccess(true);
    setTimeout(() => {
      setOrderPart(null);
      setOrderSuccess(false);
      setCustomerName('');
      setCustomerPhone('');
      setCarPlate('');
      setBookingDate('');
    }, 2400);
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
                  src="/images/catalog/hero-parts.jpg"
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
                <select
                  value={sortOption}
                  onChange={(e) => {
                    setSortOption(e.target.value);
                    setPage(0);
                  }}
                  className="h-11 rounded-full border border-line bg-white px-4 text-xs font-semibold text-ink shadow-xs focus:border-brand-500 focus:outline-none"
                >
                  <option value="partNumber,asc">Mã linh kiện tiêu chuẩn</option>
                  <option value="retailPrice,asc">Giá: Thấp đến Cao</option>
                  <option value="retailPrice,desc">Giá: Cao đến Thấp</option>
                  <option value="partName,asc">Tên phụ tùng (A - Z)</option>
                </select>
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
                    setSelectedModel(model);
                    setPage(0);
                  }}
                  className={cn(
                    'shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-all',
                    selectedModel === model
                      ? 'bg-ink text-white shadow-xs'
                      : 'border border-line bg-white text-muted hover:border-slate-300 hover:text-ink',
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
              {PART_CATEGORIES.map((cat) => (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.label);
                    setPage(0);
                  }}
                  className={cn(
                    'shrink-0 rounded-full px-3 py-1 text-[12px] font-medium transition-all',
                    selectedCategory === cat.label
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'bg-mist text-ink-2 hover:bg-mist-2',
                  )}
                >
                  {cat.label}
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
                {data?.totalElements ? data.totalElements.toLocaleString('vi-VN') : '6.000'}
              </span>{' '}
              linh kiện chính hãng
              {effectiveKeyword && (
                <span className="ml-2 font-medium text-brand-600">
                  (Đang lọc: &ldquo;{effectiveKeyword}&rdquo;)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 size={12} /> Sẵn sàng giao / Lắp đặt tại xưởng
              </span>
              <button
                type="button"
                onClick={() => refetch()}
                className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-700"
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

          {/* Empty state */}
          {!isPending && (!data?.content || data.content.length === 0) && (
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
                }}
              >
                Đặt lại bộ lọc
              </Button>
            </div>
          )}

          {/* Grid sản phẩm */}
          {!isPending && data?.content && data.content.length > 0 && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {data.content.map((part) => {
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

                      {/* Tên linh kiện */}
                      <h3 className="mt-3.5 text-[15px] font-bold leading-snug text-ink transition-colors group-hover:text-brand-600">
                        {title}
                      </h3>

                      {/* Thông tin quy cách & Tiêu chuẩn */}
                      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-lg bg-mist px-2.5 py-1 font-medium text-ink-2">
                          Quy cách: <strong>{part.unit}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                          <Check size={11} /> Sẵn hàng tại đại lý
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
                          onClick={() => handleOpenOrder(part, 'service')}
                        >
                          Hẹn lắp đặt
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
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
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
                        onClick={() => setPage(pNum)}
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
                  onClick={() => setPage((p) => p + 1)}
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}
        </Container>
      </section>

      {/* 5. VÌ SAO NÊN CHỌN PHỤ TÙNG CHÍNH HÃNG TẠI MEKONG AUTO (TRUST BANNER) */}
      <section className="border-t border-line bg-mist/60 py-16 lg:py-20">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <Eyebrow tone="brand">Tiêu chuẩn dịch vụ đại lý 3S</Eyebrow>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              An Tâm Tuyệt Đối Với Phụ Tùng Chính Hãng.
            </h2>
            <p className="mt-3 text-sm text-muted">
              Mỗi phụ tùng thay thế tại Mekong Auto đều được ghi nhận trực tiếp vào hồ sơ điện tử theo số
              khung (VIN), đảm bảo giữ nguyên giá trị xe và quyền lợi bảo hành chính hãng.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-3xl border border-line bg-white p-6 shadow-xs">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                <ShieldCheck size={22} />
              </div>
              <h3 className="mt-4 text-base font-bold text-ink">100% Xuất Xưởng Toyota</h3>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Có tem chống hàng giả, mã vạch QR truy xuất xuất xứ từ các nhà máy Toyota toàn cầu.
              </p>
            </div>

            <div className="rounded-3xl border border-line bg-white p-6 shadow-xs">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <Wrench size={22} />
              </div>
              <h3 className="mt-4 text-base font-bold text-ink">Xưởng Dịch Vụ 25 Khoang</h3>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Thiết bị kiểm định cân bằng động, máy chẩn đoán điện tử GTS chuyên dụng cho xe Toyota.
              </p>
            </div>

            <div className="rounded-3xl border border-line bg-white p-6 shadow-xs">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                <CalendarCheck size={22} />
              </div>
              <h3 className="mt-4 text-base font-bold text-ink">Bảo Hành Minh Bạch</h3>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Bảo hành từ 12 đến 36 tháng hoặc 20.000 km. Đổi mới 1:1 nếu có lỗi kỹ thuật từ nhà sản xuất.
              </p>
            </div>

            <div className="rounded-3xl border border-line bg-white p-6 shadow-xs">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
                <Sparkles size={22} />
              </div>
              <h3 className="mt-4 text-base font-bold text-ink">Lưu Vết Sổ Điện Tử</h3>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Đồng bộ lịch sử thay thế phụ tùng lên ứng dụng di động và cổng tra cứu khách hàng Mekong Auto.
              </p>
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
              onClick={() => setSelectedPartId(null)}
              className="absolute top-6 right-6 rounded-full p-2 text-muted hover:bg-mist hover:text-ink"
            >
              <X size={18} />
            </button>

            {isLoadingDetail ? (
              <div className="py-16 text-center">
                <RefreshCw className="mx-auto size-8 animate-spin text-brand-600" />
                <p className="mt-3 text-xs font-semibold text-muted">Đang nạp thông tin linh kiện...</p>
              </div>
            ) : partDetail ? (
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-ink-2 uppercase">
                    <Car size={12} className="text-brand-600" /> {extractCarModel(partDetail.partName)}
                  </span>
                  <span className="font-mono text-xs font-semibold text-muted">{partDetail.partNumber}</span>
                </div>

                <h2 className="mt-3 text-2xl font-extrabold text-ink">
                  {cleanPartName(partDetail.partName)}
                </h2>
                <p className="mt-1 text-xs text-muted">Phụ tùng chính hãng đạt chứng nhận kiểm định chất lượng Toyota</p>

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
                    <p className="mt-0.5 text-sm font-bold text-brand-600">Sẵn hàng tại đại lý</p>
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

                  <Button
                    variant="brand"
                    size="md"
                    onClick={() => {
                      setSelectedPartId(null);
                      handleOpenOrder(partDetail, 'service');
                    }}
                  >
                    Đặt lịch hẹn lắp đặt ngay
                  </Button>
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
      {orderPart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-lg rounded-4xl border border-line bg-white p-6 sm:p-8 shadow-2xl">
            <button
              type="button"
              onClick={() => setOrderPart(null)}
              className="absolute top-6 right-6 rounded-full p-2 text-muted hover:bg-mist hover:text-ink"
            >
              <X size={18} />
            </button>

            {orderSuccess ? (
              <div className="py-12 text-center">
                <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={32} />
                </div>
                <h3 className="mt-4 text-xl font-extrabold text-ink">Yêu cầu đã được tiếp nhận!</h3>
                <p className="mt-2 text-sm text-muted">
                  Cố vấn dịch vụ Mekong Auto sẽ liên hệ số điện thoại{' '}
                  <span className="font-bold text-ink">{customerPhone}</span> trong vòng 10 phút để xác
                  nhận lịch hẹn và chuẩn bị sẵn linh kiện tại khoang dịch vụ.
                </p>
              </div>
            ) : (
              <div>
                <Eyebrow tone="brand">ĐẶT LỊCH THAY PHỤ TÙNG CHÍNH HÃNG</Eyebrow>
                <h3 className="mt-2 text-2xl font-extrabold text-ink">Thông tin đặt phụ tùng</h3>

                {/* Linh kiện đã chọn */}
                <div className="mt-4 rounded-2xl border border-line bg-mist/60 p-4">
                  <div className="flex items-center justify-between text-xs text-muted font-mono">
                    <span>{orderPart.partNumber}</span>
                    <span className="font-bold text-emerald-700">Chính hãng</span>
                  </div>
                  <div className="mt-1 font-bold text-ink">{cleanPartName(orderPart.partName)}</div>
                  <div className="mt-2 flex items-center justify-between border-t border-line/60 pt-2 text-xs">
                    <span className="text-muted">Giá niêm yết:</span>
                    <span className="font-extrabold text-ink tabular-nums">
                      {formatVND(orderPart.retailPrice)}
                    </span>
                  </div>
                </div>

                {/* Chọn hình thức */}
                <div className="mt-4 flex rounded-2xl border border-line bg-mist/40 p-1">
                  <button
                    type="button"
                    onClick={() => setOrderType('service')}
                    className={cn(
                      'flex-1 rounded-xl py-2 text-xs font-bold transition-all',
                      orderType === 'service'
                        ? 'bg-white text-ink shadow-xs'
                        : 'text-muted hover:text-ink',
                    )}
                  >
                    Mang xe đến xưởng thay
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderType('pickup')}
                    className={cn(
                      'flex-1 rounded-xl py-2 text-xs font-bold transition-all',
                      orderType === 'pickup'
                        ? 'bg-white text-ink shadow-xs'
                        : 'text-muted hover:text-ink',
                    )}
                  >
                    Nhận tại quầy phụ tùng
                  </button>
                </div>

                {/* Form thông tin khách */}
                <form onSubmit={handleConfirmOrder} className="mt-5 space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-muted uppercase">Họ và tên của bạn</label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      className="mt-1 h-11 w-full rounded-2xl border border-line px-4 text-sm font-medium focus:border-brand-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-muted uppercase">Số điện thoại</label>
                      <input
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="0912 345 678"
                        className="mt-1 h-11 w-full rounded-2xl border border-line px-4 text-sm font-medium focus:border-brand-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-muted uppercase">Biển số / Dòng xe</label>
                      <input
                        type="text"
                        value={carPlate}
                        onChange={(e) => setCarPlate(e.target.value)}
                        placeholder="Ví dụ: Vios 60A-123.45"
                        className="mt-1 h-11 w-full rounded-2xl border border-line px-4 text-sm font-medium focus:border-brand-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {orderType === 'service' && (
                    <div>
                      <label className="block text-xs font-bold text-muted uppercase">Ngày hẹn mong muốn</label>
                      <input
                        type="date"
                        value={bookingDate}
                        onChange={(e) => setBookingDate(e.target.value)}
                        className="mt-1 h-11 w-full rounded-2xl border border-line px-4 text-sm font-medium focus:border-brand-500 focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="pt-2">
                    <Button variant="primary" full size="lg" type="submit" className="font-bold">
                      Xác nhận đặt phụ tùng
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
