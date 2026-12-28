import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Search, SlidersHorizontal } from 'lucide-react';
import { getModels } from '../services/catalog';
import { modelColors, segments, vehicleModels, type Segment } from '../data/catalog';
import { cn } from '../lib/cn';
import { formatVND } from '../lib/format';
import { buttonStyles } from '../components/ui/Button';
import { Container, Eyebrow } from '../components/ui/Section';
import { SkeletonCard } from '../components/ui/Skeleton';
import { Reveal } from '../components/ui/Reveal';
import { ModelCard } from '../components/vehicle/ModelCard';

type Filter = Segment | 'Tất cả';

export function VehicleCatalogPage() {
  const [filter, setFilter] = useState<Filter>('Tất cả');
  const [keyword, setKeyword] = useState('');

  const { data: models, isPending } = useQuery({ queryKey: ['models'], queryFn: getModels });

  const filtered = useMemo(() => {
    if (!models) return [];
    const text = keyword.trim().toLowerCase();
    return models.filter((model) => {
      const matchSegment = filter === 'Tất cả' || model.segment === filter;
      const matchText =
        text.length === 0 ||
        model.name.toLowerCase().includes(text) ||
        model.tagline.toLowerCase().includes(text) ||
        model.segment.toLowerCase().includes(text);
      return matchSegment && matchText;
    });
  }, [filter, keyword, models]);

  const lowestPrice = models?.reduce((min, model) => Math.min(min, model.priceFrom), Number.MAX_SAFE_INTEGER);

  return (
    <div className="bg-white">
      <header className="border-b border-line bg-mist/60 pt-28 pb-12 lg:pt-36">
        <Container>
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <Eyebrow>Danh mục xe</Eyebrow>
              <h1 className="mt-3 text-4xl leading-[1.02] font-extrabold tracking-[-0.04em] text-ink sm:text-5xl">
                Chọn chiếc xe
                <br />
                hợp với bạn.
              </h1>
              <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-muted">
                {vehicleModels.length} dòng xe, {vehicleModels.reduce((total, model) => total + model.trims.length, 0)} phiên
                bản và{' '}
                {vehicleModels.reduce((total, model) => total + modelColors(model).length, 0)} lựa chọn màu
                ngoại thất. Mỗi phiên bản đều có sẵn xe lái thử tại showroom Biên Hòa.
              </p>
            </div>

            <div className="flex flex-wrap gap-6 lg:text-right">
              <div>
                <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">Dòng xe</p>
                <p className="text-2xl font-extrabold text-ink tabular-nums">
                  {models?.length ?? vehicleModels.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">Phiên bản</p>
                <p className="text-2xl font-extrabold text-ink tabular-nums">
                  {models?.reduce((total, model) => total + model.trims.length, 0) ??
                    vehicleModels.reduce((total, model) => total + model.trims.length, 0)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">Giá từ</p>
                <p className="text-2xl font-extrabold text-ink tabular-nums">
                  {lowestPrice && lowestPrice !== Number.MAX_SAFE_INTEGER
                    ? formatVND(lowestPrice)
                    : '—'}
                </p>
              </div>
            </div>
          </div>
        </Container>
      </header>

      <div className="sticky top-[60px] z-30 border-b border-line bg-white/90 backdrop-blur-xl">
        <Container className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="mr-1 hidden items-center gap-1.5 text-[12px] font-semibold text-muted sm:flex">
              <SlidersHorizontal size={14} />
              Lọc
            </span>
            {segments.map((segment) => (
              <button
                key={segment}
                type="button"
                onClick={() => setFilter(segment)}
                className={cn(
                  'shrink-0 rounded-full px-4 py-2 text-[12.5px] font-semibold transition-colors',
                  filter === segment ? 'bg-ink text-white' : 'text-muted hover:bg-mist hover:text-ink',
                )}
              >
                {segment}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tìm dòng xe…"
              aria-label="Tìm dòng xe"
              className="h-10 w-full rounded-full border border-line bg-white pr-4 pl-10 text-[13px] text-ink placeholder:text-muted/60 focus:border-ink focus:outline-none"
            />
          </div>
        </Container>
      </div>

      <section className="py-12 sm:py-16">
        <Container>
          <div className="mb-6 flex items-center justify-between">
            <p className="text-[13px] text-muted">
              {isPending ? 'Đang tải danh mục…' : `${filtered.length} dòng xe phù hợp`}
            </p>
            <Link
              to="/customer/test-drives"
              className="hidden items-center gap-1.5 text-[12.5px] font-bold text-ink transition-colors hover:text-brand-600 sm:flex"
            >
              Đặt lịch lái thử
              <ArrowUpRight size={15} />
            </Link>
          </div>

          {isPending ? (
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((index) => (
                <SkeletonCard key={index} />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((model, index) => (
                <Reveal key={model.modelCode} delay={index * 70}>
                  <ModelCard model={model} />
                </Reveal>
              ))}
            </div>
          ) : (
            <div className="rounded-4xl border border-dashed border-line py-20 text-center">
              <p className="text-lg font-bold text-ink">Không tìm thấy dòng xe phù hợp</p>
              <p className="mt-2 text-[13px] text-muted">
                Thử từ khoá khác hoặc bỏ bộ lọc phân khúc.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter('Tất cả');
                  setKeyword('');
                }}
                className={buttonStyles({ variant: 'outline', size: 'sm', className: 'mt-5' })}
              >
                Xoá bộ lọc
              </button>
            </div>
          )}
        </Container>
      </section>

      <section className="border-t border-line bg-mist/60 py-14">
        <Container>
          <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
                Chưa chắc chiếc nào phù hợp?
              </h2>
              <p className="mt-1.5 text-[13.5px] text-muted">
                Đội ngũ tư vấn sẽ giúp bạn so sánh theo nhu cầu sử dụng và ngân sách thực tế.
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
    </div>
  );
}
