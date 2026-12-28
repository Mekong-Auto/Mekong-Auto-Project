import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Phone } from 'lucide-react';
import type { ColorOption, VehicleModelDetail } from '../../data/catalog';
import { cn } from '../../lib/cn';
import { formatPriceShort, formatVND, monthlyEstimate } from '../../lib/format';
import { dealer } from '../../data/content';
import { buttonStyles } from '../ui/Button';
import { ColorSwatches } from './ColorSwatches';

/** Ưu tiên màu tiêu chuẩn (không phụ phí) làm lựa chọn mặc định. */
const defaultColorCode = (colors: ColorOption[]) =>
  (colors.find((item) => !item.priceDelta) ?? colors[0])?.code ?? '';

export function Configurator({
  model,
  trimId,
  onTrimChange,
}: {
  model: VehicleModelDetail;
  trimId: string;
  onTrimChange: (id: string) => void;
}) {
  const [searchParams] = useSearchParams();
  const requestedColor = searchParams.get('color');
  const trim = model.trims.find((item) => item.id === trimId) ?? model.trims[0];
  const [colorCode, setColorCode] = useState(() => {
    if (requestedColor && trim.colors.some((item) => item.code === requestedColor)) {
      return requestedColor;
    }
    return defaultColorCode(trim.colors);
  });
  const color =
    trim.colors.find((item) => item.code === colorCode) ??
    trim.colors.find((item) => !item.priceDelta) ??
    trim.colors[0];

  /** Gộp ảnh của mọi phiên bản để crossfade khi đổi màu hoặc đổi phiên bản. */
  const images = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of model.trims) {
      for (const swatch of item.colors) {
        if (!seen.has(swatch.image)) seen.set(swatch.image, swatch.name);
      }
    }
    return [...seen.entries()].map(([src, name]) => ({ src, name }));
  }, [model.trims]);

  const monthly = monthlyEstimate(trim.price + (color?.priceDelta ?? 0));
  const priceDelta = color?.priceDelta ?? 0;

  const selectTrim = (id: string) => {
    const next = model.trims.find((item) => item.id === id);
    if (!next) return;
    onTrimChange(id);
    setColorCode(defaultColorCode(next.colors));
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
      <div>
        {/* Sân khấu trưng bày */}
        <div className="relative overflow-hidden rounded-4xl bg-[radial-gradient(125%_125%_at_50%_0%,#fbfcfd_0%,#eef1f5_45%,#dfe4ea_100%)] sm:rounded-5xl">
          <div className="relative aspect-[1.9/1] w-full sm:aspect-[2.35/1]">
            {images.map((image) => (
              <img
                key={image.src}
                src={image.src}
                alt={`${model.name} ${trim.name} màu ${image.name}`}
                className={cn(
                  'absolute inset-0 h-full w-full object-contain p-[4%] transition-opacity duration-500',
                  image.src === color?.image ? 'opacity-100' : 'opacity-0',
                )}
              />
            ))}
          </div>

          <span className="absolute top-4 left-4 rounded-full bg-white/75 px-3 py-1.5 text-[11px] font-bold tracking-[0.14em] text-ink uppercase backdrop-blur sm:top-6 sm:left-6">
            {model.segment} · {trim.year}
          </span>
        </div>

        {/* Dải màu ngay dưới ảnh */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex items-center gap-3">
            <ColorSwatches colors={trim.colors} value={color?.code ?? ''} onChange={setColorCode} />
            <span className="text-[12.5px] font-semibold text-ink">{color?.name}</span>
          </div>
          <a
            href="#gallery"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink transition-colors hover:text-brand-600"
          >
            Xem ảnh thực tế
            <ArrowUpRight size={14} />
          </a>
        </div>

        {/* Giá + CTA ngay dưới cấu hình */}
        <div className="mt-5 rounded-4xl border border-line bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
                Giá niêm yết · {trim.name} {trim.year}
              </p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight text-ink tabular-nums">
                {formatVND(trim.price + priceDelta)}
              </p>
              {priceDelta > 0 ? (
                <p className="mt-1 text-[12px] text-muted">
                  Đã gồm <span className="font-semibold text-ink">+{formatVND(priceDelta)}</span> phụ phí
                  màu {color?.name}
                </p>
              ) : null}
              <p className="mt-1 text-[12px] text-muted">
                Trả góp từ <span className="font-semibold text-ink">{formatVND(monthly)}/tháng</span> · vay
                80%, 84 tháng, lãi suất tham khảo 8,5%/năm
              </p>
            </div>

            <div className="flex flex-wrap gap-2 sm:shrink-0">
              <Link
                to={`/customer/test-drives?model=${model.modelCode}`}
                className={buttonStyles({ variant: 'primary' })}
              >
                Đặt lịch lái thử
                <ArrowUpRight size={16} />
              </Link>
              <a href={dealer.hotlineHref} className={buttonStyles({ variant: 'outline' })}>
                <Phone size={15} />
                Nhận báo giá
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Bảng chọn màu + phiên bản */}
      <aside className="lg:sticky lg:top-28 lg:self-start">
        <div className="rounded-4xl border border-line bg-white p-6">
          <p className="text-[11px] font-bold tracking-[0.2em] text-muted uppercase">
            Cấu hình của bạn
          </p>

          <div className="mt-3 flex items-center gap-2.5">
            <span
              className="size-7 shrink-0 rounded-full ring-1 ring-inset ring-ink/15"
              style={{ backgroundColor: color?.hex }}
            />
            <p className="text-[15px] font-bold text-ink">{color?.name}</p>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {trim.colors.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => setColorCode(item.code)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                  item.code === color?.code
                    ? 'border-ink bg-ink text-white'
                    : 'border-line text-muted hover:border-ink/30 hover:text-ink',
                )}
              >
                {item.name}
              </button>
            ))}
          </div>

          <div className="mt-6 border-t border-line pt-5">
            <p className="text-[13px] text-muted">Phiên bản</p>
            <div className="mt-2 space-y-2">
              {model.trims.map((item) => {
                const active = item.id === trim.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTrim(item.id)}
                    className={cn(
                      'w-full rounded-2xl border p-3 text-left transition-all duration-200',
                      active
                        ? 'border-ink bg-ink/[0.03]'
                        : 'border-line hover:border-ink/25 hover:bg-mist/60',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[13.5px] font-bold text-ink">
                        {item.name}
                        <span className="rounded-full bg-mist px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                          {item.year}
                        </span>
                      </span>
                      <span className="text-[13px] font-semibold text-ink">
                        {formatPriceShort(item.price)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-muted">{item.highlights.join(' · ')}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
