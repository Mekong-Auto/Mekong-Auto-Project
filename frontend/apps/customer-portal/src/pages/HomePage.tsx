import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Clock,
  Package,
  Quote,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { brandStats, buyingJourney, pillars, serviceBenefits, testimonials } from '../data/content';
import { vehicleModels } from '../data/catalog';
import { formatVND } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { buttonStyles } from '../components/ui/Button';
import { Input } from '../components/ui/Field';
import { Container, Eyebrow, SectionHeading } from '../components/ui/Section';
import { Reveal } from '../components/ui/Reveal';
import { Stars } from '../components/ui/Stars';
import { ModelCard } from '../components/vehicle/ModelCard';
import { ColorSwatches } from '../components/vehicle/ColorSwatches';

export function HomePage() {
  return (
    <>
      <Hero />
      <ModelsSection />
      <ConfiguratorTeaser />
      <PillarsSection />
      <ServiceSection />
      <VinSection />
      <JourneySection />
      <TestimonialsSection />
      <FinalCta />
    </>
  );
}

const HERO_IMAGES = [
  // Ảnh hero gốc của website — luôn giữ trong vòng xoay.
  { src: '/images/catalog/hero-camry.webp', alt: 'Toyota Camry trên đường phố' },
  { src: '/images/banner/hero-hilux-gold.webp', alt: 'Toyota Hilux vàng trên bãi sỏi ven sông' },
  { src: '/images/banner/hero-hilux-lifestyle.webp', alt: 'Toyota Hilux đen bên chủ xe' },
  { src: '/images/banner/hero-hilux-black.webp', alt: 'Toyota Hilux đen chuyển động trên đường' },
  { src: '/images/banner/hero-hilux-desert.webp', alt: 'Toyota Hilux trên sa mạc' },
  { src: '/images/banner/hero-hilux-sunset.webp', alt: 'Toyota Hilux trên đường lúc hoàng hôn' },
];

function Hero() {
  const [heroIndex, setHeroIndex] = useState(0);
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);

  const showHero = (next: number) => {
    if (next === heroIndex) return;
    setPreviousIndex(heroIndex);
    setHeroIndex(next);
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPreviousIndex(heroIndex);
      setHeroIndex((heroIndex + 1) % HERO_IMAGES.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [heroIndex]);

  return (
    <section className="relative flex min-h-[92svh] flex-col justify-end overflow-hidden bg-ink">
      {HERO_IMAGES.map((image, index) => {
        const isCurrent = index === heroIndex;
        const isPrevious = index === previousIndex;
        return (
          <img
            key={image.src}
            src={image.src}
            alt={image.alt}
            className={`pointer-events-none absolute inset-0 size-full object-cover ${
              isCurrent ? 'hero-fade z-[1]' : isPrevious ? 'z-0' : 'z-0 opacity-0'
            }`}
          />
        );
      })}
      <div className="absolute inset-0 z-[2] bg-gradient-to-t from-ink/90 via-ink/35 to-transparent" />
      <div className="absolute inset-0 z-[2] hidden bg-gradient-to-r from-ink/85 via-ink/30 to-transparent sm:block" />
      <div className="absolute inset-x-0 top-0 z-[2] h-40 bg-gradient-to-b from-ink/70 to-transparent" />

      <Container className="relative z-10 pt-28 pb-12 sm:pt-24 sm:pb-16">
        <div className="max-w-3xl">
          <div className="flex items-center gap-3 text-white/70">
            <span className="h-px w-10 bg-white/40" />
            <Eyebrow tone="light">Mekong Auto · Đồng Nai</Eyebrow>
          </div>

          <h1 className="mt-5 text-[clamp(2.6rem,7vw,5.2rem)] leading-[0.98] font-extrabold tracking-[-0.04em] text-white">
            Mỗi hành trình,
            <br />
            một chuẩn mực.
          </h1>

          <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-white/70 sm:text-base">
            Ba dòng xe. Một quy trình 3S trọn vẹn. Từ lần lái thử đầu tiên đến mỗi kỳ bảo dưỡng, tất cả
            được ghi nhận liền mạch trên hồ sơ số VIN của bạn.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/customer/vehicles" className={buttonStyles({ variant: 'light', size: 'lg' })}>
              Khám phá dòng xe
              <ArrowRight size={17} />
            </Link>
            <Link
              to="/customer/test-drives"
              className={buttonStyles({ variant: 'outlineLight', size: 'lg' })}
            >
              Đặt lịch lái thử
            </Link>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-3 gap-4 border-t border-white/15 pt-6 sm:mt-14 sm:flex sm:flex-wrap sm:items-center sm:gap-x-10">
          {brandStats.slice(0, 3).map((stat) => (
            <div key={stat.label}>
              <p className="text-xl font-extrabold tracking-tight text-white tabular-nums">{stat.value}</p>
              <p className="text-[12px] text-white/55">{stat.label}</p>
            </div>
          ))}
          <div className="ml-auto flex items-center gap-4">
            <div className="hidden items-center gap-1.5 sm:flex">
              {HERO_IMAGES.map((image, index) => (
                <button
                  key={image.src}
                  type="button"
                  onClick={() => showHero(index)}
                  aria-label={`Xem ${image.alt}`}
                  aria-current={index === heroIndex}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    index === heroIndex ? 'w-7 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
            <a
              href="#models"
              className="hidden items-center gap-2 text-[12px] font-semibold text-white/60 transition-colors hover:text-white sm:flex"
            >
              Cuộn để khám phá
              <ChevronDown size={15} className="animate-bounce" />
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}

function ModelsSection() {
  return (
    <section id="models" className="scroll-mt-24 bg-white py-20 sm:py-28">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Dòng xe"
            title={
              <>
                Ba dòng xe.
                <br className="hidden sm:block" /> Một chuẩn mực.
              </>
            }
            description="Từ sedan hạng D đến SUV đô thị và bán tải địa hình — mỗi dòng xe đều được đại lý chuẩn bị sẵn để bạn trải nghiệm ngay tại showroom Biên Hòa."
            action={
              <Link
                to="/customer/vehicles"
                className="inline-flex items-center gap-2 text-[13px] font-bold text-ink transition-colors hover:text-brand-600"
              >
                Xem tất cả dòng xe
                <ArrowUpRight size={16} />
              </Link>
            }
          />
        </Reveal>

        <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {vehicleModels.map((model, index) => (
            <Reveal key={model.modelCode} delay={index * 90}>
              <ModelCard model={model} />
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}

function ConfiguratorTeaser() {
  const model = vehicleModels[1];
  const swatches = model.trims[0].colors;
  const [colorCode, setColorCode] = useState(swatches[0]?.code ?? '');
  const color = swatches.find((item) => item.code === colorCode) ?? swatches[0];

  return (
    <section className="bg-mist py-20 sm:py-24">
      <Container>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <Eyebrow>Cấu hình trực tuyến</Eyebrow>
            <h2 className="mt-3 text-3xl leading-[1.06] font-extrabold tracking-[-0.03em] text-ink sm:text-4xl lg:text-[44px]">
              Chọn màu bạn thích.
              <br />
              Phần còn lại để chúng tôi lo.
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted">
              Xem trước màu sắc và phiên bản của từng dòng xe, kèm giá niêm yết và ước tính trả góp. Mọi
              cấu hình đều có thể đặt lịch lái thử ngay sau đó.
            </p>

            <div className="mt-7">
              <p className="text-[12px] font-semibold tracking-[0.14em] text-muted uppercase">
                {model.name} · {color?.name}
              </p>
              <div className="mt-3">
                <ColorSwatches colors={swatches} value={colorCode} onChange={setColorCode} />
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={`/customer/vehicles/${model.modelCode}`}
                className={buttonStyles({ variant: 'primary' })}
              >
                Tuỳ chỉnh chi tiết
                <ArrowUpRight size={16} />
              </Link>
              <span className="text-[13px] text-muted">
                Giá từ <span className="font-bold text-ink">{formatVND(model.priceFrom)}</span>
              </span>
            </div>
          </Reveal>

          <Reveal delay={120}>
            <div className="relative overflow-hidden rounded-4xl bg-[radial-gradient(125%_125%_at_50%_0%,#fbfcfd_0%,#eef1f5_45%,#dfe4ea_100%)] sm:rounded-5xl">
              <div className="relative aspect-[2.05/1] w-full">
                {swatches.map((item) => (
                  <img
                    key={item.code}
                    src={item.image}
                    alt={`${model.name} màu ${item.name}`}
                    className={`absolute inset-0 m-auto max-h-[84%] w-auto max-w-[92%] object-contain transition-opacity duration-500 ${
                      item.code === color?.code ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                ))}
              </div>
              <div className="absolute right-4 bottom-4 rounded-2xl bg-white/85 px-4 py-3 backdrop-blur">
                <p className="text-[10px] font-bold tracking-[0.16em] text-muted uppercase">Giá niêm yết</p>
                <p className="text-[15px] font-extrabold text-ink">{formatVND(model.priceFrom)}</p>
              </div>
            </div>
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
