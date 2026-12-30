import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Check, Image as ImageIcon, Palette } from 'lucide-react';
import { modelColors, type VehicleModelDetail } from '../../data/catalog';
import { cn } from '../../lib/cn';
import { formatPriceShort } from '../../lib/format';

type StageViewMode = 'editorial' | 'paint';

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 185;
}

function formatPriceDeltaLabel(targetPrice: number, currentPrice: number): {
  short: string;
  context: string;
  cheaper: boolean;
} {
  const diff = targetPrice - currentPrice;
  if (Math.abs(diff) < 15_000_000) {
    return { short: 'Ngang giá', context: 'Cùng tầm giá niêm yết', cheaper: false };
  }
  if (diff > 0) {
    const label = formatPriceShort(diff);
    return { short: `+${label}`, context: `Cao hơn ${label}`, cheaper: false };
  }
  const label = formatPriceShort(Math.abs(diff));
  return { short: `-${label}`, context: `Tiết kiệm ${label}`, cheaper: true };
}

export function RelatedModelsShowcase({
  currentModel,
  models,
}: {
  currentModel: VehicleModelDetail;
  models: VehicleModelDetail[];
}) {
  const navigate = useNavigate();
  const [activeCode, setActiveCode] = useState(() => models[0]?.modelCode ?? '');
  const [stageMode, setStageMode] = useState<StageViewMode>('editorial');
  const [selectedColorByModel, setSelectedColorByModel] = useState<Record<string, string>>({});

  const activeModel =
    models.find((item) => item.modelCode === activeCode) ?? models[0];

  const activeColors = useMemo(
    () => (activeModel ? modelColors(activeModel) : []),
    [activeModel],
  );

  if (!activeModel) return null;

  const chosenColorCode =
    selectedColorByModel[activeModel.modelCode] ?? activeModel.showcaseColorCode;
  const activeColor =
    activeColors.find((c) => c.code === chosenColorCode) ?? activeColors[0];

  const activeDetailHref = activeColor
    ? `/customer/vehicles/${activeModel.modelCode}?color=${encodeURIComponent(activeColor.code)}`
    : `/customer/vehicles/${activeModel.modelCode}`;

  const activeDelta = formatPriceDeltaLabel(activeModel.priceFrom, currentModel.priceFrom);
  const sameSegment = activeModel.segment === currentModel.segment;
  const isPaintMode = stageMode === 'paint';

  const handleSelectSwatch = (code: string) => {
    setSelectedColorByModel((prev) => ({
      ...prev,
      [activeModel.modelCode]: code,
    }));
    setStageMode('paint');
  };

  return (
    <section className="mt-20 sm:mt-24">
      <div className="mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-12">
        {/* Header thoáng gọn, không dùng kicker/eyebrow thừa */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl lg:text-[34px]">
              Có thể bạn cũng quan tâm
            </h2>
            <p className="mt-1.5 text-[14px] text-muted">
              Đối chiếu nhanh với <span className="font-semibold text-ink">{currentModel.name}</span> — rê chuột hoặc chọn từng dòng xe để xem ngoại cảnh và đổi màu sơn trực tiếp.
            </p>
          </div>
          <Link
            to="/customer/vehicles"
            className="group inline-flex shrink-0 items-center gap-1.5 text-[13px] font-bold text-ink transition-colors hover:text-brand-600"
          >
            <span>Tất cả 8 dòng xe</span>
            <ArrowUpRight
              size={15}
              className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </Link>
        </div>

        {/* Sân khấu bất đối xứng 7/5: Trái là sân khấu trực quan sống, Phải là dải chọn xe đối chiếu */}
        <div className="mt-8 grid items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
          {/* ============================================================== */}
          {/* CỘT TRÁI (7/12): SÂN KHẤU ĐA CHẾ ĐỘ (NGOẠI CẢNH <-> MÀU SƠN)   */}
          {/* ============================================================== */}
          <div
            className={cn(
              'relative flex min-h-[430px] flex-col justify-between overflow-hidden rounded-[30px] transition-colors duration-500 sm:min-h-[470px] lg:col-span-7 lg:h-[504px]',
              isPaintMode
                ? 'border border-line/90 bg-[radial-gradient(88%_76%_at_50%_38%,#ffffff_0%,#f3f5f8_58%,#e7ebf2_100%)]'
                : 'bg-[#0b0d12]',
            )}
          >
            {/* LỚP 1: Ảnh ngoại cảnh thực tế full-bleed (crossfade mượt giữa các dòng xe) */}
            <div
              aria-hidden={isPaintMode}
              className={cn(
                'pointer-events-none absolute inset-0 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
                isPaintMode ? 'opacity-0' : 'opacity-100',
              )}
            >
              {models.map((item) => {
                const isCurrent = item.modelCode === activeModel.modelCode;
                return (
                  <img
                    key={item.modelCode}
                    src={`/images/vehicles/${item.modelCode}/hero/hero-${item.modelCode}.webp`}
                    alt={`${item.name} ngoại cảnh thực tế`}
                    loading="lazy"
                    decoding="async"
                    className={cn(
                      'absolute inset-0 size-full object-cover transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]',
                      isCurrent ? 'scale-100 opacity-100' : 'scale-[1.04] opacity-0',
                    )}
                  />
                );
              })}
              {/* Scrim chuyển sắc nhiều nấc đảm bảo độ tương phản chữ sắc nét */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, rgba(8,10,14,0.92) 0%, rgba(8,10,14,0.52) 42%, rgba(8,10,14,0.08) 76%, rgba(8,10,14,0.28) 100%)',
                }}
              />
            </div>

            {/* LỚP 2: Ảnh tách nền studio theo đúng màu sơn đang chọn */}
            <div
              aria-hidden={!isPaintMode}
              className={cn(
                'pointer-events-none absolute inset-x-0 top-10 bottom-36 flex items-center justify-center px-6 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-10',
                isPaintMode ? 'opacity-100' : 'opacity-0',
              )}
            >
              {activeColors.map((swatch) => {
                const visible = swatch.code === activeColor?.code;
                return (
                  <img
                    key={`${activeModel.modelCode}-${swatch.code}`}
                    src={swatch.image}
                    alt={`${activeModel.name} màu ${swatch.name}`}
                    loading="lazy"
                    decoding="async"
                    className={cn(
                      'absolute inset-0 m-auto max-h-full max-w-full object-contain px-6 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-10',
                      visible ? 'scale-100 opacity-100' : 'scale-[0.96] opacity-0',
                    )}
                  />
                );
              })}
            </div>

            {/* THANH TRÊN: Nhãn ngữ cảnh so với xe hiện tại + Công tắc Ngoại cảnh / Màu sơn */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold tracking-[0.04em] backdrop-blur-md transition-colors',
                    isPaintMode
                      ? 'border border-ink/10 bg-white/90 text-ink'
                      : 'border border-white/15 bg-black/40 text-white',
                  )}
                >
                  {sameSegment
                    ? `Cùng phân khúc · ${activeModel.showcaseSegment}`
                    : activeModel.showcaseSegment}
                </span>
                <span
                  className={cn(
                    'inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold tabular-nums backdrop-blur-md transition-colors',
                    isPaintMode
                      ? activeDelta.cheaper
                        ? 'border border-emerald-200 bg-emerald-50/95 text-emerald-700'
                        : 'border border-ink/10 bg-white/90 text-muted'
                      : activeDelta.cheaper
                        ? 'border border-emerald-400/30 bg-emerald-500/20 text-emerald-200'
                        : 'border border-white/15 bg-black/35 text-white/85',
                  )}
                >
                  {activeDelta.context}
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="Kiểu xem nhanh dòng xe liên quan"
                className={cn(
                  'inline-flex items-center rounded-full p-1 backdrop-blur-md transition-colors',
                  isPaintMode
                    ? 'border border-ink/10 bg-white/90 shadow-xs'
                    : 'border border-white/18 bg-black/40',
                )}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={!isPaintMode}
                  onClick={() => setStageMode('editorial')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-all duration-200',
                    !isPaintMode
                      ? 'bg-white text-ink shadow-xs'
                      : 'text-ink/70 hover:text-ink',
                  )}
                >
                  <ImageIcon size={12.5} />
                  <span>Ngoại cảnh</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={isPaintMode}
                  onClick={() => setStageMode('paint')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-all duration-200',
                    isPaintMode
                      ? 'bg-ink text-white shadow-xs'
                      : 'text-white/80 hover:text-white',
                  )}
                >
                  <Palette size={12.5} />
                  <span>Màu sơn</span>
                </button>
              </div>
            </div>

            {/* PHẦN ĐÁY SÂN KHẤU: Tên xe, thông số chốt nhanh, chấm màu tương tác & CTA */}
            <div className="relative z-10 p-5 sm:p-7">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h3
                      className={cn(
                        'text-2xl leading-tight font-extrabold tracking-[-0.03em] transition-colors sm:text-[30px]',
                        isPaintMode ? 'text-ink' : 'text-white',
                      )}
                    >
                      {activeModel.name}
                    </h3>
                    <span
                      className={cn(
                        'text-[15px] font-bold tabular-nums transition-colors sm:text-[17px]',
                        isPaintMode ? 'text-ink/80' : 'text-white/85',
                      )}
                    >
                      Từ {formatPriceShort(activeModel.priceFrom)}
                    </span>
                  </div>
                  <p
                    className={cn(
                      'mt-1 text-[13px] transition-colors',
                      isPaintMode ? 'text-muted' : 'text-white/75',
                    )}
                  >
                    {activeModel.seats} chỗ · {activeModel.showcaseMetric.value}
                    {activeModel.showcaseMetric.unit ? ` ${activeModel.showcaseMetric.unit}` : ''} ·{' '}
                    {activeModel.trims.length} phiên bản
                  </p>
                </div>
              </div>

              {/* Hàng dưới cùng: Chấm màu bấm đổi màu trực tiếp + Nút Khám phá */}
              <div
                className={cn(
                  'mt-4 flex flex-wrap items-center justify-between gap-4 border-t pt-4 transition-colors',
                  isPaintMode ? 'border-ink/10' : 'border-white/15',
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="flex items-center gap-1.5"
                    role="radiogroup"
                    aria-label={`Chọn màu sơn ${activeModel.name}`}
                  >
                    {activeColors.map((swatch) => {
                      const selected = swatch.code === activeColor?.code;
                      const light = isLightHex(swatch.hex);
                      const isBlackRoof = swatch.name.toLowerCase().includes('nóc đen');
                      return (
                        <button
                          key={swatch.code}
                          type="button"
                          role="radio"
                          aria-checked={selected && isPaintMode}
                          aria-label={`${activeModel.name} màu ${swatch.name}`}
                          title={`Xem màu ${swatch.name}`}
                          onClick={() => handleSelectSwatch(swatch.code)}
                          className={cn(
                            'inline-flex size-6.5 cursor-pointer items-center justify-center rounded-full border transition-transform duration-200 hover:scale-112',
                            selected && isPaintMode
                              ? 'scale-110 border-ink ring-2 ring-ink ring-offset-2 ring-offset-[#eef1f6]'
                              : isPaintMode
                                ? 'border-ink/20'
                                : 'border-white/35',
                          )}
                          style={{
                            background: isBlackRoof
                              ? `linear-gradient(180deg, #15171b 38%, ${swatch.hex} 38%)`
                              : swatch.hex,
                          }}
                        >
                          {selected && isPaintMode ? (
                            <Check
                              size={11}
                              strokeWidth={3}
                              className={light && !isBlackRoof ? 'text-ink' : 'text-white'}
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  <span
                    className={cn(
                      'text-[12px] font-medium transition-colors',
                      isPaintMode ? 'text-ink/80' : 'text-white/75',
                    )}
                  >
                    {isPaintMode
                      ? activeColor?.name
                      : `${activeColors.length} màu · bấm để xem`}
                  </span>
                </div>

                <Link
                  to={activeDetailHref}
                  className={cn(
                    'inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-5 text-[13px] font-bold transition-all duration-200',
                    isPaintMode
                      ? 'bg-ink text-white hover:bg-ink-3'
                      : 'bg-white text-ink hover:bg-white/90',
                  )}
                >
                  <span>Khám phá {activeModel.shortName}</span>
                  <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          </div>

          {/* ============================================================== */}
          {/* CỘT PHẢI (5/12): DANH SÁCH ĐỐI CHIẾU DÁNG XE ĐỒNG BỘ MẶT SÀN   */}
          {/* ============================================================== */}
          <div className="flex flex-col justify-between lg:col-span-5 lg:h-[504px]">
            <div className="grid flex-1 grid-rows-4 divide-y divide-line/80 border-y border-line/80">
              {models.map((item) => {
                const isActive = item.modelCode === activeModel.modelCode;
                const delta = formatPriceDeltaLabel(item.priceFrom, currentModel.priceFrom);
                const savedColor = selectedColorByModel[item.modelCode];
                const rowHref = savedColor
                  ? `/customer/vehicles/${item.modelCode}?color=${encodeURIComponent(savedColor)}`
                  : `/customer/vehicles/${item.modelCode}`;

                return (
                  <div
                    key={item.modelCode}
                    onMouseEnter={() => setActiveCode(item.modelCode)}
                    className="flex items-center py-2"
                  >
                    <div
                      className={cn(
                        'flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:gap-4 sm:px-3.5',
                        isActive ? 'bg-mist/85' : 'bg-transparent hover:bg-mist/45',
                      )}
                    >
                      {/* Nút chọn dòng xe: rê chuột xem ngay trên desktop; bấm lần 1 xem trước trên mobile, bấm lần 2 mở trang xe */}
                      <button
                        type="button"
                        onFocus={() => setActiveCode(item.modelCode)}
                        onClick={() => {
                          if (isActive) {
                            navigate(rowHref);
                          } else {
                            setActiveCode(item.modelCode);
                          }
                        }}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 text-left sm:gap-4"
                      >
                        {/* Ảnh ngang thân xe đồng bộ đường sàn */}
                        <div className="relative h-16 w-28 shrink-0 sm:h-[72px] sm:w-[122px]">
                          <img
                            src={item.showcaseImage}
                            alt=""
                            aria-hidden="true"
                            loading="lazy"
                            decoding="async"
                            className={cn(
                              'size-full object-contain transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
                              isActive
                                ? 'translate-x-1 scale-[1.08]'
                                : 'scale-100 opacity-80',
                            )}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'truncate text-[15px] font-extrabold tracking-[-0.02em] transition-colors sm:text-[16px]',
                                isActive ? 'text-ink' : 'text-ink/80',
                              )}
                            >
                              {item.name}
                            </span>
                            <span className="hidden shrink-0 rounded-full border border-line bg-white px-2 py-0.5 text-[10px] font-bold text-muted sm:inline-block">
                              {item.showcaseSegment}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[12.5px] tabular-nums">
                            <span className="font-bold text-ink">
                              Từ {formatPriceShort(item.priceFrom)}
                            </span>
                            <span
                              className={cn(
                                'text-[11.5px] font-semibold',
                                delta.cheaper ? 'text-emerald-700' : 'text-muted',
                              )}
                            >
                              · {delta.short}
                            </span>
                          </div>

                          <p className="mt-0.5 truncate text-[11.5px] text-muted">
                            {item.seats} chỗ · {item.showcaseMetric.value}
                            {item.showcaseMetric.unit ? ` ${item.showcaseMetric.unit}` : ''}
                          </p>
                        </div>
                      </button>

                      {/* Nút mũi tên dẫn thẳng tới trang chi tiết xe */}
                      <Link
                        to={rowHref}
                        aria-label={`Xem chi tiết ${item.name}`}
                        className={cn(
                          'inline-flex size-9.5 shrink-0 items-center justify-center rounded-full border transition-all duration-300',
                          isActive
                            ? 'border-ink bg-ink text-white shadow-xs'
                            : 'border-line bg-white text-ink/70 hover:border-ink hover:text-ink',
                        )}
                      >
                        <ArrowUpRight size={16} />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Chân cột phải: Gợi ý đối chiếu thực tế ngắn gọn */}
            <div className="mt-4 flex items-center justify-between gap-3 px-1 text-[12px] text-muted">
              <span className="truncate">
                Đang so với <strong className="font-semibold text-ink">{currentModel.name}</strong>{' '}
                ({formatPriceShort(currentModel.priceFrom)})
              </span>
              <Link
                to={`/customer/vehicles?segment=${encodeURIComponent(activeModel.segment)}`}
                className="shrink-0 font-bold text-ink underline-offset-4 transition-colors hover:text-brand-600 hover:underline"
              >
                Lọc {activeModel.segment}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
