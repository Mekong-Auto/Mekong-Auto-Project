import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight, ChevronRight, Fuel, Gauge, Settings2, Users } from 'lucide-react';
import { getModel, getModels } from '../services/catalog';
import { modelColors, type VehicleModelDetail } from '../data/catalog';
import { formatPriceShort, formatVND } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { buttonStyles } from '../components/ui/Button';
import { Container, Eyebrow, SectionHeading } from '../components/ui/Section';
import { Skeleton } from '../components/ui/Skeleton';
import { Reveal } from '../components/ui/Reveal';
import { Configurator } from '../components/vehicle/Configurator';
import { Gallery } from '../components/vehicle/Gallery';
import { ModelCard } from '../components/vehicle/ModelCard';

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
