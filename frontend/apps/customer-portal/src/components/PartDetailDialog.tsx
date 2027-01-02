import { useEffect, useRef } from 'react';
import { Package, Phone, X } from 'lucide-react';
import type { PartDetailDTO, PartSummaryDTO } from '@mekong/types';
import { dealer } from '../data/content';
import { formatVND } from '../lib/format';
import { getPartAvailability } from '../lib/part-availability';
import { getDemoOrigin, getPartSpecs } from '../lib/part-specs';
import { getPartImageUrl } from '../services/parts';
import { Button } from './ui/Button';

type Props = {
  part: PartDetailDTO | null | undefined;
  loading: boolean;
  onClose: () => void;
  onOrder: (part: PartSummaryDTO) => void;
};

export function PartDetailDialog({ part, loading, onClose, onOrder }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  const stock = part && getPartAvailability(part);
  const specs = part && getPartSpecs(part.partName);

  return (
    <dialog
      ref={dialog}
      aria-label="Chi tiết phụ tùng"
      onCancel={onClose}
      className="m-auto w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-3xl bg-white text-ink shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs"
    >
      <div className="flex max-h-[90dvh] flex-col">
        <header className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3 sm:px-7">
          <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-600">
            <Package size={17} /> Chi tiết phụ tùng
          </span>
          <button
            type="button"
            aria-label="Đóng chi tiết"
            onClick={onClose}
            className="rounded-full bg-mist p-2 text-muted hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>
        {part && specs && stock ? (
          <>
            <div className="min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-7">
              <div className="flex items-center gap-4 sm:gap-6">
                <figure className="w-24 shrink-0 rounded-2xl border border-line bg-mist/60 p-2 sm:w-44">
                  <img
                    src={getPartImageUrl(part.partName)}
                    alt=""
                    className="aspect-square w-full object-contain sm:aspect-[4/3]"
                  />
                  <figcaption className="text-center text-[11px] text-muted">
                    Hình minh họa
                  </figcaption>
                </figure>
                <div className="min-w-0 break-words">
                  <p className="font-mono text-xs font-semibold text-muted">{part.partNumber}</p>
                  <h2 className="mt-1 text-lg font-extrabold leading-tight sm:text-2xl">
                    {specs.title}
                  </h2>
                  <span
                    className={`mt-3 inline-block rounded-lg px-2.5 py-1 text-xs font-bold ${stock.color}`}
                  >
                    {stock.label}
                  </span>
                </div>
              </div>
              <h3 className="mb-3 mt-6 text-base font-bold">Thông số sản phẩm</h3>
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line">
                {[
                  ...(specs.group ? [['Nhóm phụ tùng', specs.group]] : []),
                  ...specs.fields,
                  ['Quy cách', part.unit],
                  [
                    'Bảo hành',
                    part.warrantyMonths == null ? 'Chưa cập nhật' : `${part.warrantyMonths} tháng`,
                  ],
                  ['Xuất xứ', getDemoOrigin(part.partNumber)],
                ].map(([label, value]) => (
                  <div key={label} className="bg-slate-50 px-3 py-2.5 last:odd:col-span-2 sm:px-4">
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="mt-0.5 break-words text-sm font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Xuất xứ hiển thị là dữ liệu mẫu. Để xác nhận theo lô hàng, hãy cung cấp mã phụ tùng và số VIN
                khi gọi{' '}
                <a
                  className="inline-flex items-center gap-1 font-bold text-brand-600 hover:underline"
                  href={dealer.hotlineHref}
                >
                  <Phone size={13} /> {dealer.hotline}
                </a>
              </p>
            </div>
            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-brand-50/60 px-5 py-4 sm:px-7">
              <div>
                <p className="text-xs font-medium text-muted">Giá niêm yết</p>
                <p className="text-xl font-extrabold text-brand-900 sm:text-2xl">
                  {formatVND(part.retailPrice)}
                </p>
              </div>
              <Button
                variant="brand"
                size="md"
                disabled={!stock.maxQuantity}
                onClick={() => onOrder(part)}
              >
                {stock.maxQuantity ? 'Đặt lịch lắp đặt' : 'Chưa thể đặt'}
              </Button>
            </footer>
          </>
        ) : (
          <p role="status" className="p-10 text-center text-sm text-muted">
            {loading
              ? 'Đang tải thông tin phụ tùng…'
              : 'Không tải được chi tiết phụ tùng. Vui lòng thử lại.'}
          </p>
        )}
      </div>
    </dialog>
  );
}
