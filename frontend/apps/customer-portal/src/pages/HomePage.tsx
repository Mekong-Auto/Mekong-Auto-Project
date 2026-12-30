import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Quote,
  ShieldCheck,
} from 'lucide-react';
import { buyingJourney, testimonials } from '../data/content';
import { findModel, modelColors, vehicleModels, type VehicleModelDetail } from '../data/catalog';
import { formatVND } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { buttonStyles } from '../components/ui/Button';
import { Input } from '../components/ui/Field';
import { Container, Eyebrow, SectionHeading } from '../components/ui/Section';
import { Reveal } from '../components/ui/Reveal';
import { Stars } from '../components/ui/Stars';
import { ColorSwatches } from '../components/vehicle/ColorSwatches';
import { CamryHeroExperience } from '../components/home/CamryHeroExperience';
import { VehicleShowcaseSection } from '../components/home/VehicleShowcaseSection';
import { BrandFilmSection } from '../components/home/BrandFilmSection';
import { PillarsSection } from '../components/home/PillarsSection';
import { ServiceWorkshopSection } from '../components/home/ServiceWorkshopSection';

export function HomePage() {
  const [selectedModel, setSelectedModel] = useState<VehicleModelDetail>(
    () => findModel('corolla-cross') ?? vehicleModels[0],
  );

  return (
    <>
      <CamryHeroExperience />
      <VehicleShowcaseSection onActiveModelChange={setSelectedModel} />
      <ConfiguratorTeaser model={selectedModel} />
      <BrandFilmSection model={selectedModel} />
      <PillarsSection />
      <ServiceWorkshopSection />
      <VinSection />
      <JourneySection />
      <TestimonialsSection />
      <FinalCta />
    </>
  );
}

function ConfiguratorTeaser({ model }: { model: VehicleModelDetail }) {
  const swatches = useMemo(() => modelColors(model), [model]);
  const defaultCode = useMemo(() => {
    const matched = swatches.find((item) => item.code === model.showcaseColorCode);
    return matched?.code ?? swatches[0]?.code ?? '';
  }, [model.showcaseColorCode, swatches]);

  const [colorCode, setColorCode] = useState(defaultCode);
  const [loadedCodes, setLoadedCodes] = useState<string[]>(() => (defaultCode ? [defaultCode] : []));

  useEffect(() => {
    setColorCode(defaultCode);
    setLoadedCodes(defaultCode ? [defaultCode] : []);
  }, [defaultCode, model.modelCode]);

  const handleSelectColor = (nextCode: string) => {
    setColorCode(nextCode);
    setLoadedCodes((prev) => (prev.includes(nextCode) ? prev : [...prev, nextCode]));
  };

  const color = swatches.find((item) => item.code === colorCode) ?? swatches[0];
  const displayPrice = model.priceFrom + (color?.priceDelta ?? 0);
  const detailHref = color?.code
    ? `/customer/vehicles/${model.modelCode}?color=${encodeURIComponent(color.code)}`
    : `/customer/vehicles/${model.modelCode}`;

  return (
    <section className="relative overflow-hidden bg-ink py-16 text-white sm:py-20">
      <Container>
        <div className="grid items-center gap-10 lg:grid-cols-[0.95fr_1.1fr] lg:gap-14">
          <Reveal>
            <Eyebrow tone="light" className="text-brand-300">
              Cấu hình trực tuyến
            </Eyebrow>
            <h2 className="mt-3 text-3xl leading-[1.06] font-extrabold tracking-[-0.03em] text-white sm:text-4xl lg:text-[42px]">
              Chọn màu bạn thích.
              <br />
              Phần còn lại để chúng tôi lo.
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/60">
              Xem trước màu sắc và phiên bản của từng dòng xe, kèm giá niêm yết và ước tính trả góp. Mọi
              cấu hình đều có thể đặt lịch lái thử ngay sau đó.
            </p>

            <div className="mt-7">
              <p className="text-[12px] font-semibold tracking-[0.14em] text-white/55 uppercase">
                {model.name} · <span className="text-white">{color?.name}</span>
              </p>
              <div className="mt-3">
                <ColorSwatches
                  colors={swatches}
                  value={color?.code ?? ''}
                  onChange={handleSelectColor}
                  tone="dark"
                />
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to={detailHref} className={buttonStyles({ variant: 'light' })}>
                Tuỳ chỉnh chi tiết
                <ArrowUpRight size={16} />
              </Link>
              <span className="text-[13px] text-white/60">
                Giá từ{' '}
                <span className="font-bold text-white tabular-nums">{formatVND(displayPrice)}</span>
              </span>
            </div>
          </Reveal>

          <Reveal delay={120}>
            <Link
              to={detailHref}
              aria-label={`Xem chi tiết ${model.name} màu ${color?.name ?? ''}`}
              className="group relative block overflow-hidden rounded-4xl border border-white/10 bg-[radial-gradient(82%_68%_at_50%_62%,rgba(255,255,255,0.22)_0%,rgba(148,163,184,0.12)_40%,rgba(20,24,33,0.94)_78%,#0c0f15_100%)] transition-all duration-300 hover:border-white/20 hover:shadow-[0_24px_60px_rgba(0,0,0,0.45)] sm:rounded-5xl"
            >
              {/* Soft studio floor spotlight pool so dark & light vehicle silhouettes both read sharply */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(64%_42%_at_50%_76%,rgba(255,255,255,0.24)_0%,rgba(148,163,184,0.08)_55%,transparent_100%)]"
              />

              <span className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10.5px] font-bold text-white backdrop-blur-md transition-all duration-300 group-hover:border-white group-hover:bg-white group-hover:text-ink sm:top-5 sm:right-5 sm:px-3 sm:py-1.5 sm:text-[11px]">
                Xem chi tiết
                <ArrowUpRight size={13} />
              </span>

              <div key={model.modelCode} className="relative aspect-[1.78/1] w-full sm:aspect-[1.82/1]">
                {swatches
                  .filter((item) => item.code === color?.code || loadedCodes.includes(item.code))
                  .map((item) => (
                    <img
                      key={item.code}
                      src={item.image}
                      alt={`${model.name} màu ${item.name}`}
                      loading="lazy"
                      decoding="async"
                      className={`absolute inset-0 m-auto h-full w-full object-contain transition-all duration-500 sm:-translate-y-1.5 ${
                        item.code === color?.code
                          ? 'scale-[1.04] opacity-100 sm:scale-[1.06] group-hover:scale-[1.09]'
                          : 'pointer-events-none scale-[1.01] opacity-0'
                      }`}
                    />
                  ))}
              </div>
              <div className="hidden rounded-2xl border border-white/12 bg-ink/75 px-4 py-2.5 backdrop-blur-md sm:absolute sm:right-5 sm:bottom-5 sm:block">
                <p className="text-[10px] font-bold tracking-[0.16em] text-white/55 uppercase">
                  Giá niêm yết
                </p>
                <p className="text-[15px] font-extrabold text-white tabular-nums">
                  {formatVND(displayPrice)}
                </p>
              </div>
            </Link>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}

function VinSection() {
  const navigate = useNavigate();
  const [vin, setVin] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = vin.trim();
    navigate(value ? `/customer/vin-lookup?vin=${encodeURIComponent(value)}` : '/customer/vin-lookup');
  };

  return (
    <section className="cv-auto bg-white py-20 sm:py-24">
      <Container>
        <Reveal>
          <div className="grid gap-8 rounded-4xl border border-line bg-mist/60 p-7 sm:p-10 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-16">
            <div>
              <Eyebrow>Hồ sơ xe theo VIN</Eyebrow>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                Nhập số VIN, xem toàn bộ lịch sử
              </h2>
              <p className="mt-3 max-w-md text-[14px] leading-relaxed text-muted">
                Tra cứu tình trạng bảo hành, lịch sử bảo dưỡng, chiến dịch triệu hồi và tiến độ sửa chữa
                của chính chiếc xe bạn sở hữu.
              </p>
            </div>

            <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={vin}
                onChange={(event) => setVin(event.target.value)}
                placeholder="VD: MK2026VN0001234"
                aria-label="Số VIN"
                className="h-13 rounded-full bg-white uppercase"
              />
              <button type="submit" className={buttonStyles({ variant: 'primary', className: 'shrink-0' })}>
                Tra cứu
                <ArrowRight size={16} />
              </button>
            </form>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

function JourneySection() {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const activeRectRef = useRef<DOMRect | null>(null);

  return (
    <section className="cv-auto relative overflow-x-clip bg-ink py-20 sm:py-28">
      {/* Full-bleed twilight coastal journey backdrop so glass cards refract real light */}
      <img
        src="/images/vehicles/fortuner/hero/hero-fortuner.webp"
        alt="Hành trình sở hữu xe Toyota tại Mekong Auto"
        width={1600}
        height={900}
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute inset-0 size-full scale-[1.03] object-cover object-[center_58%] opacity-90"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/80 via-ink/35 to-ink/75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink/55 via-ink/15 to-transparent"
      />

      <Container className="relative z-10">
        <Reveal>
          <SectionHeading
            tone="dark"
            eyebrow="Hành trình sở hữu"
            title="Từ lần gặp đầu tiên đến ngày nhận xe"
            description="Bốn bước rõ ràng, mỗi bước đều có người chịu trách nhiệm và mốc thời gian cụ thể."
          />
        </Reveal>

        <div
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setHoveredIndex(null);
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setHoveredIndex(null);
            }
          }}
          className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {buyingJourney.map((step, index) => {
            const isHovered = hoveredIndex === index;
            const isDimmed = hoveredIndex !== null && !isHovered;
            return (
              <article
                key={step.step}
                tabIndex={0}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') {
                    activeRectRef.current = e.currentTarget.getBoundingClientRect();
                    setHoveredIndex(index);
                  }
                }}
                onPointerMove={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  const rect = activeRectRef.current ?? e.currentTarget.getBoundingClientRect();
                  const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
                  const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
                  e.currentTarget.style.setProperty('--gx', `${x.toFixed(1)}%`);
                  e.currentTarget.style.setProperty('--gy', `${y.toFixed(1)}%`);
                }}
                onFocus={() => setHoveredIndex(index)}
                onClick={() => setHoveredIndex((prev) => (prev === index ? null : index))}
                style={
                  isHovered
                    ? {
                        backgroundImage:
                          'linear-gradient(135deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.08) 48%, rgba(255,255,255,0.16) 100%)',
                      }
                    : undefined
                }
                className={`group relative h-full cursor-pointer overflow-hidden rounded-3xl border p-6 outline-none transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  isHovered
                    ? 'z-20 -translate-y-3 scale-[1.08] border-white/55 bg-transparent shadow-[0_24px_56px_-12px_rgba(0,0,0,0.52),inset_0_1.5px_1px_rgba(255,255,255,0.62)] backdrop-blur-md'
                    : isDimmed
                      ? 'z-10 scale-[0.97] border-white/10 bg-white/[0.04] opacity-55 backdrop-blur-xs'
                      : 'z-10 scale-100 border-white/20 bg-white/[0.08] shadow-[0_12px_28px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.24)] backdrop-blur-sm hover:border-white/35'
                }`}
              >
                {/* Live cursor-tracking VisionOS specular glass glare */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                    isHovered ? 'opacity-100' : 'opacity-0'
                  }`}
                  style={{
                    background:
                      'radial-gradient(240px circle at var(--gx, 26%) var(--gy, 18%), rgba(255,255,255,0.30), rgba(255,255,255,0.08) 44%, transparent 72%)',
                  }}
                />

                {/* Top optical crystal rim sheen */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[38%] transition-opacity duration-500 ${
                    isHovered ? 'opacity-100' : 'opacity-40'
                  }`}
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 55%, rgba(255,255,255,0) 100%)',
                  }}
                />

                {/* Diagonal specular light sweep across crystal face on enter */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute -inset-y-8 -left-1/2 w-1/2 -skew-x-20 bg-gradient-to-r from-transparent via-white/35 to-transparent transition-transform duration-700 ease-out motion-reduce:hidden ${
                    isHovered ? 'translate-x-[360%] opacity-100' : 'translate-x-0 opacity-0'
                  }`}
                />

                <div className="relative z-10">
                  <span
                    className={`inline-flex items-center justify-center rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-[0.18em] transition-all duration-300 ${
                      isHovered
                        ? 'border-white bg-white text-ink shadow-md'
                        : 'border-white/25 bg-white/12 text-white'
                    }`}
                  >
                    {step.step}
                  </span>
                  <h3 className="mt-4 text-[16px] font-bold tracking-[-0.01em] text-white">
                    {step.title}
                  </h3>
                  <p
                    className={`mt-2 text-[13px] leading-relaxed transition-colors duration-300 ${
                      isHovered ? 'text-white/95' : 'text-white/75'
                    }`}
                  >
                    {step.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

function TestimonialsSection() {
  return (
    <section className="cv-auto bg-mist py-20 sm:py-28">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Khách hàng nói gì"
            title="4,9/5 từ hơn 980 đánh giá"
            description="Điểm hài lòng được tổng hợp từ khảo sát sau bán và sau mỗi lần dịch vụ."
            action={
              <Link
                to="/customer/reviews"
                className="inline-flex items-center gap-2 text-[13px] font-bold text-ink transition-colors hover:text-brand-600"
              >
                Xem tất cả đánh giá
                <ArrowUpRight size={16} />
              </Link>
            }
          />
        </Reveal>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {testimonials.map((item, index) => (
            <Reveal key={item.name} delay={index * 80}>
              <figure className="flex h-full flex-col rounded-3xl bg-white p-6">
                <Quote size={22} className="text-brand-600/30" />
                <blockquote className="mt-3 flex-1 text-[14px] leading-relaxed text-ink-2">
                  “{item.quote}”
                </blockquote>
                <figcaption className="mt-6 border-t border-line pt-4">
                  <Stars value={item.rating} size={13} />
                  <p className="mt-2 text-[13px] font-bold text-ink">{item.name}</p>
                  <p className="text-[12px] text-muted">{item.vehicle}</p>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="cv-auto relative overflow-hidden bg-ink">
      <img
        src="/images/catalog/hero-hilux-rocks.webp"
        alt="Toyota Hilux trên địa hình đá"
        width={1600}
        height={842}
        loading="lazy"
        decoding="async"
        className="absolute inset-0 size-full object-cover opacity-60"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/30" />

      <Container className="relative z-10 py-20 sm:py-28">
        <Reveal>
          <div className="max-w-xl">
            <Badge tone="light">
              <ShieldCheck size={12} /> Đại lý 3S chính hãng
            </Badge>
            <h2 className="mt-5 text-3xl leading-[1.05] font-extrabold tracking-[-0.03em] text-white sm:text-4xl lg:text-5xl">
              Sẵn sàng cho
              <br />
              hành trình tiếp theo?
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/65">
              Đặt lịch lái thử hoặc để lại số điện thoại, đội ngũ tư vấn sẽ liên hệ trong 15 phút trong giờ
              làm việc.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/customer/test-drives" className={buttonStyles({ variant: 'light', size: 'lg' })}>
                Đặt lịch lái thử
                <ArrowRight size={17} />
              </Link>
              <a href="tel:19006868" className={buttonStyles({ variant: 'outlineLight', size: 'lg' })}>
                <Clock size={16} />
                Gọi 1900 6868
              </a>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
