import { useState, useRef, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Fuel,
  Gauge,
  Settings2,
  Users,
  Wrench,
  Check,
  ShieldCheck,
  Package,
  Eye,
  RefreshCw,
  Sparkles,
  CalendarCheck,
  CheckCircle2,
  X,
} from 'lucide-react';
import { getModel, getModels } from '../services/catalog';
import { modelColors, type VehicleModelDetail } from '../data/catalog';
import { formatPriceShort, formatVND } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Container, Eyebrow, SectionHeading } from '../components/ui/Section';
import { Skeleton } from '../components/ui/Skeleton';
import { Reveal } from '../components/ui/Reveal';
import { Configurator } from '../components/vehicle/Configurator';
import { Gallery } from '../components/vehicle/Gallery';
import { ModelCard } from '../components/vehicle/ModelCard';
import type { PartSummaryDTO } from '@mekong/types';
import { getParts, getPartImageUrl } from '../services/parts';
import { cn } from '../lib/cn';

export function VehicleDetailPage() {
  const { modelCode } = useParams<{ modelCode: string }>();
  const { data: model, isPending } = useQuery({
    queryKey: ['model', modelCode],
    queryFn: () => getModel(modelCode ?? ''),
    enabled: Boolean(modelCode),
  });
  const { data: allModels } = useQuery({ queryKey: ['models'], queryFn: getModels });

  if (isPending) {
    return (
      <div className="pt-28 pb-20 lg:pt-32">
        <Container>
          <Skeleton className="h-4 w-48" />
          <Skeleton className="mt-6 h-12 w-2/3" />
          <Skeleton className="mt-4 h-5 w-1/3" />
          <Skeleton className="mt-10 aspect-[2.2/1] w-full rounded-5xl" />
        </Container>
      </div>
    );
  }

  if (!model) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-6 pt-24">
        <div className="text-center">
          <p className="text-[11px] font-bold tracking-[0.2em] text-muted uppercase">404</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink">
            Không tìm thấy dòng xe này
          </h1>
          <p className="mt-3 text-[14px] text-muted">
            Dòng xe bạn tìm có thể đã được thay thế bằng phiên bản mới.
          </p>
          <Link to="/customer/vehicles" className={buttonStyles({ variant: 'primary', className: 'mt-6' })}>
            Xem danh mục xe
          </Link>
        </div>
      </div>
    );
  }

  return (
    <VehicleDetail
      model={model}
      related={(allModels ?? []).filter((item) => item.modelCode !== model.modelCode)}
    />
  );
}

function VehicleDetail({ model, related }: { model: VehicleModelDetail; related: VehicleModelDetail[] }) {
  const [trimId, setTrimId] = useState(model.trims[0].id);
  const trim = model.trims.find((item) => item.id === trimId) ?? model.trims[0];

  const specValue = (label: string) =>
    model.specs.find((spec) => spec.label.toLowerCase().startsWith(label.toLowerCase()))?.value ?? '—';

  const quickSpecs = [
    { icon: Settings2, label: 'Động cơ', value: specValue('Động cơ') },
    { icon: Gauge, label: 'Công suất', value: specValue('Công suất') },
    { icon: Fuel, label: 'Tiêu hao', value: specValue('Tiêu hao') },
    { icon: Users, label: 'Số chỗ', value: specValue('Số chỗ') },
  ];

  return (
    <div className="bg-white pb-24">
      <div className="pt-24 lg:pt-28">
        <Container>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] text-muted">
            <Link to="/customer" className="transition-colors hover:text-ink">
              Trang chủ
            </Link>
            <ChevronRight size={13} />
            <Link to="/customer/vehicles" className="transition-colors hover:text-ink">
              Dòng xe
            </Link>
            <ChevronRight size={13} />
            <span className="font-semibold text-ink">{model.name}</span>
          </nav>

          <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <Eyebrow>{model.segment}</Eyebrow>
                {model.badge ? <Badge tone="brand">{model.badge}</Badge> : null}
              </div>
              <h1 className="mt-3 text-4xl leading-[1.02] font-extrabold tracking-[-0.04em] text-ink sm:text-5xl lg:text-[56px]">
                {model.name}
              </h1>
              <p className="mt-3 text-[15px] font-medium text-muted sm:text-base">{model.tagline}</p>
            </div>

            <div className="lg:text-right">
              <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">Giá niêm yết từ</p>
              <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink tabular-nums sm:text-3xl">
                {formatVND(model.priceFrom)}
              </p>
              <p className="mt-1 text-[12px] text-muted">
                {model.trims.length} phiên bản · {modelColors(model).length} màu ngoại thất
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 border-y border-line py-5 sm:grid-cols-4">
            {quickSpecs.map((spec) => {
              const Icon = spec.icon;
              return (
                <div key={spec.label} className="flex items-center gap-2.5">
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-mist text-ink">
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold tracking-[0.1em] text-muted uppercase">
                      {spec.label}
                    </p>
                    <p className="truncate text-[13px] font-bold text-ink">{spec.value}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </Container>
      </div>

      <Container className="mt-8">
        <Configurator model={model} trimId={trimId} onTrimChange={setTrimId} />
      </Container>

      {/* Gợi ý phụ tùng tương thích với đúng dòng xe đang xem */}
      <VehiclePartsRecommendation carName={model.name} />

      {/* Thông số */}
      <section className="mt-20 sm:mt-24">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow="Thông số kỹ thuật"
              title="Những con số đáng quan tâm"
              description="Thông số theo phiên bản cao cấp nhất. Vui lòng liên hệ đại lý để nhận bảng thông số chi tiết từng phiên bản."
            />
          </Reveal>

          <div className="mt-10 grid gap-px overflow-hidden rounded-3xl bg-line sm:grid-cols-2 lg:grid-cols-4">
            {model.specs.map((spec, index) => (
              <Reveal key={spec.label} delay={index * 40} className="bg-white">
                <div className="h-full p-5">
                  <p className="text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">
                    {spec.label}
                  </p>
                  <p className="mt-2 text-[15px] font-bold text-ink tabular-nums">{spec.value}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* Tính năng */}
      <section className="mt-20 sm:mt-24">
        <Container>
          <Reveal>
            <SectionHeading eyebrow="Điểm nổi bật" title={`Vì sao nên chọn ${model.name}`} />
          </Reveal>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {model.features.map((feature, index) => (
              <Reveal key={feature.title} delay={index * 80}>
                <article className="group h-full overflow-hidden rounded-3xl border border-line">
                  <div className="overflow-hidden bg-mist">
                    <img
                      src={feature.image}
                      alt={feature.title}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-5">
                    <h3 className="text-[15px] font-bold text-ink">{feature.title}</h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-muted">{feature.description}</p>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* Thư viện ảnh theo phiên bản */}
      <section id="gallery" className="mt-20 scroll-mt-24 sm:mt-24">
        <Container>
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <Eyebrow>Thư viện ảnh</Eyebrow>
              <h2 className="mt-3 text-3xl leading-[1.08] font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
                {trim.name} · {trim.year}
              </h2>
              <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-muted">
                Hình ảnh ngoại thất, nội thất và tính năng của đúng phiên bản đang chọn. Đổi phiên bản ở
                bảng cấu hình để xem bộ ảnh tương ứng.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {model.trims.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTrimId(item.id)}
                  className={
                    item.id === trim.id
                      ? 'rounded-full border border-ink bg-ink px-3.5 py-2 text-[12px] font-semibold text-white'
                      : 'rounded-full border border-line px-3.5 py-2 text-[12px] font-semibold text-muted transition-colors hover:border-ink/30 hover:text-ink'
                  }
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8">
            <Gallery key={trim.id} items={trim.gallery} />
          </div>
        </Container>
      </section>

      {/* CTA */}
      <section className="mt-20 sm:mt-24">
        <Container>
          <Reveal>
            <div className="flex flex-col items-start justify-between gap-6 rounded-4xl bg-ink p-8 text-white sm:p-12 lg:flex-row lg:items-center">
              <div className="max-w-xl">
                <p className="text-[11px] font-bold tracking-[0.2em] text-white/50 uppercase">
                  Trải nghiệm thực tế
                </p>
                <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Lái thử {model.name} tại Biên Hòa
                </h2>
                <p className="mt-2 text-[14px] leading-relaxed text-white/60">
                  Chọn khung giờ phù hợp, đại lý chuẩn bị sẵn xe và lộ trình lái thử. Hoàn toàn miễn phí.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  to={`/customer/test-drives?model=${model.modelCode}`}
                  className={buttonStyles({ variant: 'light', size: 'lg' })}
                >
                  Đặt lịch lái thử
                  <ArrowRight size={17} />
                </Link>
                <a href="tel:19006868" className={buttonStyles({ variant: 'outlineLight', size: 'lg' })}>
                  Gọi 1900 6868
                </a>
              </div>
            </div>
          </Reveal>
        </Container>
      </section>

      {/* Dòng xe khác */}
      {related.length > 0 ? (
        <section className="mt-20 sm:mt-24">
          <Container>
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                Có thể bạn cũng quan tâm
              </h2>
              <Link
                to="/customer/vehicles"
                className="inline-flex items-center gap-1.5 text-[13px] font-bold text-ink transition-colors hover:text-brand-600"
              >
                Tất cả dòng xe
                <ArrowUpRight size={15} />
              </Link>
            </div>
            <div className="mt-8 grid gap-8 sm:grid-cols-2">
              {related.map((item) => (
                <ModelCard key={item.modelCode} model={item} />
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {/* Sticky CTA mobile */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-5 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted">
              {trim.name} · {trim.year}
            </p>
            <p className="text-[15px] font-extrabold text-ink">{formatPriceShort(trim.price)}</p>
          </div>
          <Link
            to={`/customer/test-drives?model=${model.modelCode}`}
            className={buttonStyles({ variant: 'primary', size: 'sm' })}
          >
            Đặt lịch lái thử
          </Link>
        </div>
      </div>
    </div>
  );
}

interface PartCategoryInfo {
  id: string;
  label: string;
  badgeTone: string;
}

function categorizePart(name: string): PartCategoryInfo {
  const n = name.toLowerCase();
  if (n.includes('giảm xóc') || n.includes('phuộc')) {
    return {
      id: 'suspension',
      label: 'Giảm xóc',
      badgeTone: 'text-indigo-700 bg-indigo-50 border-indigo-200/70',
    };
  }
  if (n.includes('bugi')) {
    return {
      id: 'spark_plug',
      label: 'Bugi',
      badgeTone: 'text-amber-700 bg-amber-50 border-amber-200/70',
    };
  }
  if (n.includes('dầu') || n.includes('nước làm mát') || n.includes('coolant')) {
    return {
      id: 'fluids',
      label: 'Dầu & Dung dịch',
      badgeTone: 'text-cyan-700 bg-cyan-50 border-cyan-200/70',
    };
  }
  if (n.includes('gạt mưa')) {
    return {
      id: 'wipers',
      label: 'Gạt mưa',
      badgeTone: 'text-sky-700 bg-sky-50 border-sky-200/70',
    };
  }
  if (n.includes('curoa') || n.includes('dây đai')) {
    return {
      id: 'belts',
      label: 'Dây curoa',
      badgeTone: 'text-orange-700 bg-orange-50 border-orange-200/70',
    };
  }
  if (n.includes('phanh') || n.includes('guốc')) {
    return {
      id: 'brakes',
      label: 'Má phanh',
      badgeTone: 'text-rose-700 bg-rose-50 border-rose-200/70',
    };
  }
  if (n.includes('lọc')) {
    return {
      id: 'filters',
      label: 'Lọc bảo dưỡng',
      badgeTone: 'text-emerald-700 bg-emerald-50 border-emerald-200/70',
    };
  }
  if (n.includes('ắc quy') || n.includes('ac quy')) {
    return {
      id: 'battery',
      label: 'Bình ắc quy',
      badgeTone: 'text-violet-700 bg-violet-50 border-violet-200/70',
    };
  }
  if (n.includes('đèn') || n.includes('bóng')) {
    return {
      id: 'lighting',
      label: 'Bóng đèn pha',
      badgeTone: 'text-yellow-700 bg-yellow-50 border-yellow-200/70',
    };
  }
  if (n.includes('bơm')) {
    return {
      id: 'pump',
      label: 'Bơm nước',
      badgeTone: 'text-teal-700 bg-teal-50 border-teal-200/70',
    };
  }
  return {
    id: 'others',
    label: 'Linh kiện',
    badgeTone: 'text-slate-700 bg-slate-50 border-slate-200/70',
  };
}

function VehiclePartsRecommendation({ carName }: { carName: string }) {
  const [selectedPart, setSelectedPart] = useState<PartSummaryDTO | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  // Chuẩn hóa tên dòng xe (ví dụ: "Toyota Camry" -> "Camry")
  const carModel = carName.replace(/^Toyota\s+/i, '').trim();

  // State cho Modal Đặt hẹn thay thế / Mua phụ tùng (giống trang PartsCatalog)
  const [orderPart, setOrderPart] = useState<PartSummaryDTO | null>(null);
  const [orderType, setOrderType] = useState<'service' | 'pickup'>('service');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [carPlate, setCarPlate] = useState(() => `Toyota ${carModel}`);
  const [bookingDate, setBookingDate] = useState('');
  const [orderSuccess, setOrderSuccess] = useState(false);

  const handleOpenOrder = (part: PartSummaryDTO, type: 'service' | 'pickup' = 'service') => {
    setOrderPart(part);
    setOrderType(type);
    setOrderSuccess(false);
    if (!carPlate) {
      setCarPlate(`Toyota ${carModel}`);
    }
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
      setBookingDate('');
    }, 3500);
  };

  // Gọi API parts-service (cổng 8085) - chỉ lấy phụ tùng Đang kinh doanh
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['vehicle-recommended-parts', carModel],
    queryFn: () => getParts({ keyword: carModel, status: 'ACTIVE', size: 60, sort: 'partNumber,asc' }),
    staleTime: 5 * 60 * 1000,
  });

  const rawParts = (data?.content ?? []).filter((p) => (p.status || 'ACTIVE') === 'ACTIVE');
  const totalParts = rawParts.length;

  // Chọn chính xác 5 - 6 sản phẩm đại diện cho 5 - 6 nhóm linh kiện khác nhau (không bị trùng loại)
  const recommendedParts = useMemo(() => {
    const seenCategories = new Set<string>();
    const list: (PartSummaryDTO & { catInfo: PartCategoryInfo })[] = [];

    for (const part of rawParts) {
      const cat = categorizePart(part.partName);
      if (!seenCategories.has(cat.id)) {
        seenCategories.add(cat.id);
        list.push({ ...part, catInfo: cat });
        if (list.length >= 6) break;
      }
    }
    return list;
  }, [rawParts]);

  // Kiểm tra vị trí thanh cuộn
  const checkScrollability = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setCanScrollLeft(scrollLeft > 10);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
    }
  };

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const offset = direction === 'left' ? -260 : 260;
      scrollRef.current.scrollBy({ left: offset, behavior: 'smooth' });
      setTimeout(checkScrollability, 300);
    }
  };

  return (
    <section className="mt-12 sm:mt-16 border-y border-line/70 bg-mist/25 py-8 sm:py-10">
      <Container>
        {/* Header gọn gàng: Tiêu đề + Nút cuộn + Xem tất cả */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-brand-700 tracking-wide">
              <Wrench size={13} className="text-brand-600" />
              <span>GỢI Ý PHỤ TÙNG TƯƠNG THÍCH</span>
            </div>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-[26px]">
              Linh kiện chính hãng cho {carName}
            </h2>
            <p className="mt-1 text-[13px] text-muted">
              Gợi ý {recommendedParts.length || '5 - 6'} linh kiện từ các nhóm thiết yếu, bảo hành chính hãng tại Mekong Auto.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Nút mũi tên điều hướng thanh cuộn ngang */}
            <div className="flex items-center gap-1 rounded-full border border-line bg-white p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => scroll('left')}
                disabled={!canScrollLeft}
                aria-label="Cuộn sang trái"
                className={`flex size-7.5 items-center justify-center rounded-full transition-colors ${
                  canScrollLeft
                    ? 'text-ink hover:bg-mist active:scale-95'
                    : 'text-muted/40 cursor-not-allowed'
                }`}
              >
                <ChevronLeft size={16} />
              </button>
              <div className="h-3.5 w-px bg-line" />
              <button
                type="button"
                onClick={() => scroll('right')}
                disabled={!canScrollRight}
                aria-label="Cuộn sang phải"
                className={`flex size-7.5 items-center justify-center rounded-full transition-colors ${
                  canScrollRight
                    ? 'text-ink hover:bg-mist active:scale-95'
                    : 'text-muted/40 cursor-not-allowed'
                }`}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <Link
              to={`/customer/parts?model=${encodeURIComponent(carModel)}`}
              className={buttonStyles({
                variant: 'outline',
                size: 'sm',
                className: 'bg-white hover:bg-mist gap-1.5 text-[12px] shadow-2xs',
              })}
            >
              <span>Tất cả ({totalParts > 0 ? `${totalParts.toLocaleString('vi-VN')}` : '750+'})</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>

        {/* Trạng thái tải / lỗi / dữ liệu */}
        {isLoading ? (
          <div className="mt-5 flex gap-3.5 overflow-hidden py-1">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="w-[230px] shrink-0 rounded-2xl border border-line bg-white p-3">
                <Skeleton className="h-28 w-full rounded-xl" />
                <Skeleton className="mt-3 h-3.5 w-16" />
                <Skeleton className="mt-2 h-4 w-full" />
                <Skeleton className="mt-2 h-5 w-24" />
                <div className="mt-3 flex gap-2">
                  <Skeleton className="h-7 w-1/2 rounded-lg" />
                  <Skeleton className="h-7 w-1/2 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50/50 p-6 text-center">
            <p className="text-[13px] font-semibold text-rose-700">
              Không thể tải gợi ý phụ tùng từ máy chủ (cổng 8085).
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-3 inline-flex items-center gap-1 rounded-full bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700"
            >
              <RefreshCw size={12} />
              Thử lại
            </button>
          </div>
        ) : recommendedParts.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-line bg-white p-6 text-center">
            <Package size={28} className="mx-auto text-muted/60" />
            <p className="mt-2 text-[13px] font-bold text-ink">
              Chưa có linh kiện phù hợp với {carModel}
            </p>
            <Link
              to="/customer/parts"
              className={buttonStyles({ variant: 'outline', size: 'sm', className: 'mt-3 text-[11px]' })}
            >
              Xem danh mục chung
            </Link>
          </div>
        ) : (
          <div className="relative mt-5">
            {/* THANH CUỘN NGANG GỌN GÀNG (5 - 6 SẢN PHẨM) */}
            <div
              ref={scrollRef}
              onScroll={checkScrollability}
              className="flex gap-3.5 sm:gap-4 overflow-x-auto scroll-smooth snap-x snap-mandatory py-1 px-0.5 scrollbar-none [&::-webkit-scrollbar]:hidden"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {recommendedParts.map((part) => {
                const displayName = part.partName.replace(/\[.*?\]\s*/g, '');
                const imageUrl = getPartImageUrl(part.partName);

                return (
                  <div
                    key={part.partId}
                    className="group flex flex-col justify-between shrink-0 snap-start w-[225px] sm:w-[240px] rounded-2xl border border-line bg-white p-3 shadow-2xs transition-all duration-200 hover:border-ink/20 hover:shadow-md"
                  >
                    <div>
                      {/* Ảnh & Badges nhỏ gọn */}
                      <div className="relative h-28 w-full overflow-hidden rounded-xl bg-gradient-to-b from-mist/70 to-mist/20 p-2.5 flex items-center justify-center">
                        <img
                          src={imageUrl}
                          alt={part.partName}
                          loading="lazy"
                          className="size-full object-contain transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute top-2 left-2">
                          <span className="rounded bg-white/95 px-1.5 py-0.5 text-[9.5px] font-mono font-bold text-muted shadow-2xs">
                            {part.partNumber}
                          </span>
                        </div>
                        <div className="absolute top-2 right-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700 border border-emerald-200/60 shadow-2xs">
                            <span className="size-1 rounded-full bg-emerald-500" />
                            Sẵn hàng
                          </span>
                        </div>
                      </div>

                      {/* Thông tin phụ tùng */}
                      <div className="mt-2.5">
                        <div className="flex items-center gap-1">
                          <span className={`inline-flex rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${part.catInfo.badgeTone}`}>
                            {part.catInfo.label}
                          </span>
                          <span className="text-[10px] text-muted">· Toyota {carModel}</span>
                        </div>

                        <h3
                          title={part.partName}
                          className="mt-1.5 line-clamp-2 min-h-[34px] text-[12.5px] font-bold leading-snug text-ink group-hover:text-brand-600 transition-colors"
                        >
                          {displayName}
                        </h3>

                        <div className="mt-2 flex items-baseline gap-1">
                          <span className="text-[14.5px] font-extrabold text-ink tabular-nums">
                            {formatVND(part.retailPrice)}
                          </span>
                          <span className="text-[10px] text-muted">/ {part.unit || 'Cái'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Nút thao tác: Chi tiết & Hẹn lắp đặt */}
                    <div className="mt-3 grid grid-cols-2 gap-1.5 pt-2 border-t border-line/60">
                      <button
                        type="button"
                        onClick={() => setSelectedPart(part)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-line bg-mist/50 px-2 py-1.5 text-[11px] font-bold text-ink transition-colors hover:bg-mist hover:border-line/80"
                      >
                        <Eye size={12} />
                        Chi tiết
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenOrder(part, 'service')}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-ink px-2 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-brand-600"
                      >
                        <CalendarCheck size={12} />
                        Hẹn lắp đặt
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Container>

      {/* Modal Xem nhanh chi tiết linh kiện */}
      {selectedPart ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setSelectedPart(null)}
        >
          <div
            className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white p-5 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedPart(null)}
              className="absolute right-3.5 top-3.5 inline-flex size-7.5 items-center justify-center rounded-full bg-mist text-muted hover:text-ink"
            >
              <X size={15} />
            </button>

            <div className="flex items-center gap-2">
              <span className="rounded bg-brand-50 px-2 py-0.5 text-[10.5px] font-bold text-brand-700">
                {categorizePart(selectedPart.partName).label}
              </span>
              <span className="text-[10.5px] font-mono font-bold text-muted bg-mist px-2 py-0.5 rounded">
                {selectedPart.partNumber}
              </span>
            </div>

            <h3 className="mt-2.5 text-base font-extrabold text-ink sm:text-lg">
              {selectedPart.partName}
            </h3>

            <div className="mt-3.5 flex items-center justify-center rounded-2xl bg-mist/40 p-4">
              <img
                src={getPartImageUrl(selectedPart.partName)}
                alt={selectedPart.partName}
                className="h-32 w-auto object-contain"
              />
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-line bg-mist/30 p-3.5 text-[12.5px]">
              <div className="flex justify-between">
                <span className="text-muted">Giá niêm yết:</span>
                <span className="font-extrabold text-ink tabular-nums text-sm">
                  {formatVND(selectedPart.retailPrice)} / {selectedPart.unit || 'Cái'}
                </span>
              </div>
              <div className="flex justify-between border-t border-line/60 pt-1.5">
                <span className="text-muted">Tương thích:</span>
                <span className="font-bold text-ink">Toyota {carModel} (Tất cả phiên bản)</span>
              </div>
              <div className="flex justify-between border-t border-line/60 pt-1.5">
                <span className="text-muted">Trạng thái kho:</span>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
                  <Check size={13} /> Sẵn sàng cấp phát tại xưởng
                </span>
              </div>
              <div className="flex justify-between border-t border-line/60 pt-1.5">
                <span className="text-muted">Bảo hành:</span>
                <span className="font-bold text-ink">12 - 36 tháng / 20.000 km</span>
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <Button
                variant="primary"
                size="sm"
                type="button"
                onClick={() => {
                  const p = selectedPart;
                  setSelectedPart(null);
                  handleOpenOrder(p, 'service');
                }}
                className="flex-1 justify-center gap-1.5 text-[12px]"
              >
                <CalendarCheck size={14} />
                Hẹn lắp đặt
              </Button>
              <button
                type="button"
                onClick={() => setSelectedPart(null)}
                className={buttonStyles({
                  variant: 'outline',
                  size: 'sm',
                  className: 'justify-center text-[12px]',
                })}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modal Đặt lịch thay phụ tùng chính hãng (Hẹn lắp đặt) */}
      {orderPart && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setOrderPart(null)}
        >
          <div
            className="relative w-full max-w-lg rounded-4xl border border-line bg-white p-6 sm:p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setOrderPart(null)}
              className="absolute top-6 right-6 rounded-full p-2 text-muted hover:bg-mist hover:text-ink"
            >
              <X size={18} />
            </button>

            {orderSuccess ? (
              <div className="py-10 text-center">
                <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={32} />
                </div>
                <h3 className="mt-4 text-xl font-extrabold text-ink">Yêu cầu đã được tiếp nhận!</h3>
                <p className="mt-2 text-sm text-muted">
                  Cố vấn dịch vụ Mekong Auto sẽ liên hệ số điện thoại{' '}
                  <span className="font-bold text-ink">{customerPhone}</span> trong vòng 10 phút để xác
                  nhận lịch hẹn và chuẩn bị sẵn linh kiện tại khoang dịch vụ.
                </p>
                <div className="mt-6">
                  <Button variant="outline" size="sm" onClick={() => setOrderPart(null)}>
                    Hoàn tất
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <Eyebrow tone="brand">ĐẶT LỊCH THAY PHỤ TÙNG CHÍNH HÃNG</Eyebrow>
                <h3 className="mt-2 text-2xl font-extrabold text-ink">Thông tin đặt phụ tùng</h3>

                {/* Linh kiện đã chọn */}
                <div className="mt-4 flex items-center gap-4 rounded-2xl border border-line bg-mist/60 p-3.5">
                  <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 border border-line">
                    <img
                      src={getPartImageUrl(orderPart.partName)}
                      alt={orderPart.partName.replace(/^\[(.*?)\]\s*/, '')}
                      className="size-full object-contain select-none"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-xs text-muted font-mono">
                      <span>{orderPart.partNumber}</span>
                      <span className="font-bold text-emerald-700">Chính hãng</span>
                    </div>
                    <div className="mt-1 font-bold text-ink truncate">
                      {orderPart.partName.replace(/^\[(.*?)\]\s*/, '')}
                    </div>
                    <div className="mt-1 flex items-center justify-between border-t border-line/60 pt-1.5 text-xs">
                      <span className="text-muted">Giá niêm yết:</span>
                      <span className="font-extrabold text-ink tabular-nums">
                        {formatVND(orderPart.retailPrice)}
                      </span>
                    </div>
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
                        placeholder={`Ví dụ: ${carModel} 60A-123.45`}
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
    </section>
  );
}
