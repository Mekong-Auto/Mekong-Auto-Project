import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Package,
  Quote,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { buyingJourney, pillars, serviceBenefits, testimonials } from '../data/content';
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
      <ServiceSection />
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

  useEffect(() => {
    setColorCode(defaultCode);
  }, [defaultCode, model.modelCode]);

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
                  onChange={setColorCode}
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
                {swatches.map((item) => (
                  <img
                    key={item.code}
                    src={item.image}
                    alt={`${model.name} màu ${item.name}`}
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

const pillarIcons = [Sparkles, Wrench, Package];

function PillarsSection() {
  return (
    <section className="bg-white py-20 sm:py-28">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Vì sao chọn Mekong Auto"
            title="Một điểm đến, trọn vẹn 3S"
            description="Bán xe, dịch vụ và phụ tùng không còn là ba quầy riêng biệt. Chúng tôi vận hành chúng trên cùng một hồ sơ xe, để bạn không phải kể lại câu chuyện của mình mỗi lần quay lại."
          />
        </Reveal>

        <div className="mt-12 grid gap-px overflow-hidden rounded-4xl bg-line sm:grid-cols-3">
          {pillars.map((pillar, index) => {
            const Icon = pillarIcons[index] ?? Sparkles;
            return (
              <Reveal key={pillar.key} delay={index * 90} className="bg-white">
                <div className="group h-full p-7 transition-colors duration-300 hover:bg-mist/70 sm:p-9">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-mist text-ink transition-colors group-hover:bg-ink group-hover:text-white">
                      <Icon size={19} />
                    </span>
                    <span className="text-[28px] font-extrabold tracking-tight text-ink/10">{pillar.no}</span>
                  </div>
                  <h3 className="mt-6 text-lg font-bold text-ink">{pillar.title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{pillar.description}</p>
                  <ul className="mt-5 space-y-2">
                    {pillar.points.map((point) => (
                      <li key={point} className="flex items-center gap-2 text-[13px] text-ink-2">
                        <Check size={14} className="text-brand-600" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

function ServiceSection() {
  return (
    <section className="relative overflow-hidden bg-ink py-20 text-white sm:py-28">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-16">
          <Reveal>
            <Eyebrow tone="light">Dịch vụ xưởng</Eyebrow>
            <h2 className="mt-3 text-3xl leading-[1.06] font-extrabold tracking-[-0.03em] sm:text-4xl lg:text-[44px]">
              25 khoang xưởng.
              <br />
              Không một phút mù mờ.
            </h2>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-white/65">
              Đặt hẹn trực tuyến, theo dõi từng hạng mục theo thời gian thực và chỉ thanh toán những gì đã
              được bạn phê duyệt. Mọi lần vào xưởng đều được lưu vào sổ bảo hành điện tử theo VIN.
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {serviceBenefits.map((benefit) => (
                <div key={benefit.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-start gap-2.5">
                    <Check size={16} className="mt-0.5 shrink-0 text-brand-300" />
                    <div>
                      <p className="text-[13px] font-bold text-white">{benefit.title}</p>
                      <p className="mt-1 text-[12px] leading-relaxed text-white/55">{benefit.description}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/customer/service-bookings" className={buttonStyles({ variant: 'light' })}>
                Đặt lịch bảo dưỡng
                <ArrowRight size={16} />
              </Link>
              <Link
                to="/customer/repair-tracking"
                className={buttonStyles({ variant: 'outlineLight' })}
              >
                Theo dõi xe đang sửa
              </Link>
            </div>
          </Reveal>

          <Reveal delay={120}>
            <div className="relative overflow-hidden rounded-4xl border border-white/10">
              <img
                src="/images/catalog/hero-camry-night.webp"
                alt="Khoang lái hiện đại"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-transparent to-transparent" />

              <div className="absolute inset-x-5 bottom-5 flex items-center justify-between gap-3 rounded-2xl bg-white/10 p-4 backdrop-blur-md">
                <div className="flex items-center gap-3">
                  <span className="relative flex size-2.5">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                    <span className="relative inline-flex size-2.5 rounded-full bg-emerald-400" />
                  </span>
                  <div>
                    <p className="text-[11px] tracking-[0.12em] text-white/60 uppercase">Đang cập nhật</p>
                    <p className="text-[13px] font-bold text-white">JC-2026-0842 · BAY-07</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
                  Đang sửa chữa
                </span>
              </div>
            </div>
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
    <section className="bg-white py-20 sm:py-24">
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
  return (
    <section className="bg-white pb-20 sm:pb-28">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Hành trình sở hữu"
            title="Từ lần gặp đầu tiên đến ngày nhận xe"
            description="Bốn bước rõ ràng, mỗi bước đều có người chịu trách nhiệm và mốc thời gian cụ thể."
          />
        </Reveal>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {buyingJourney.map((step, index) => (
            <Reveal key={step.step} delay={index * 80}>
              <div className="relative h-full rounded-3xl border border-line p-6 transition-colors duration-300 hover:border-ink/20 hover:bg-mist/50">
                <span className="text-[11px] font-bold tracking-[0.2em] text-brand-600">{step.step}</span>
                <h3 className="mt-4 text-[15px] font-bold text-ink">{step.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">{step.description}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}

function TestimonialsSection() {
  return (
    <section className="bg-mist py-20 sm:py-28">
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
    <section className="relative overflow-hidden bg-ink">
      <img
        src="/images/catalog/hero-hilux-rocks.webp"
        alt="Toyota Hilux trên địa hình đá"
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
