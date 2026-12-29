import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Scale, X } from 'lucide-react';
import { formatVND } from '../../lib/format';
import type { CatalogListingItem } from './catalogListings';

interface CatalogCompareBarProps {
  items: CatalogListingItem[];
  openModal: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

export function CatalogCompareBar({
  items,
  openModal,
  onOpenModal,
  onCloseModal,
  onRemove,
  onClear,
}: CatalogCompareBarProps) {
  useEffect(() => {
    if (!openModal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseModal();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openModal, onCloseModal]);

  if (items.length === 0) return null;

  const findSpec = (item: CatalogListingItem, prefix: string) =>
    item.model.specs.find((s) => s.label.toLowerCase().startsWith(prefix.toLowerCase()))?.value ?? '—';

  const compareRows: Array<{ label: string; render: (item: CatalogListingItem) => string }> = [
    { label: 'Giá niêm yết', render: (item) => formatVND(item.trim.price) },
    { label: 'Phân khúc', render: (item) => item.model.showcaseSegment },
    { label: 'Động cơ & nhiên liệu', render: (item) => item.fuelLabel },
    { label: 'Công suất tối đa', render: (item) => item.powerLabel },
    { label: 'Hộp số', render: (item) => item.transmissionLabel },
    { label: 'Tiêu hao nhiên liệu', render: (item) => item.consumptionLabel },
    { label: 'Số chỗ ngồi', render: (item) => item.seatsLabel },
    { label: 'Kích thước (DxRxC)', render: (item) => findSpec(item, 'kích thước') },
    { label: 'Chiều dài cơ sở', render: (item) => findSpec(item, 'chiều dài') },
    { label: 'Khoảng sáng gầm / Cốp', render: (item) => findSpec(item, 'khoảng sáng') !== '—' ? findSpec(item, 'khoảng sáng') : findSpec(item, 'khoang hành lý') },
  ];

  return (
    <>
      {/* Floating Sticky Compare Dock (always single clean horizontal row on desktop even with 3 cars!) */}
      <div className="fixed inset-x-0 bottom-4 z-40 px-4">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 rounded-2xl border border-white/15 bg-ink/95 px-4 py-3 text-white shadow-[0_24px_60px_rgba(10,12,16,0.38)] backdrop-blur-xl md:flex-row md:flex-nowrap md:items-center md:justify-between md:gap-4 sm:px-5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 md:flex-nowrap">
            <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[12px] font-bold tracking-[0.06em] text-white/75 uppercase">
              <Scale size={14} className="text-brand-400" />
              So sánh ({items.length}/3)
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-2 md:flex-nowrap">
              {items.map((item) => {
                const thumb =
                  item.trim.colors.find((c) => c.code === item.defaultColorCode)?.image ??
                  item.trim.colors[0]?.image;
                const shortTitle = item.displayTitle.replace(/^Toyota\s+/i, '');
                return (
                  <span
                    key={item.id}
                    title={item.displayTitle}
                    className="inline-flex min-w-0 items-center gap-2 rounded-full border border-white/14 bg-white/10 py-1 pr-2 pl-2.5 text-[12px] font-medium"
                  >
                    {thumb ? (
                      <img src={thumb} alt="" className="h-4 w-7 shrink-0 object-contain" />
                    ) : null}
                    <span className="max-w-[145px] truncate lg:max-w-[180px]">{shortTitle}</span>
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      aria-label={`Xóa ${item.displayTitle} khỏi so sánh`}
                      className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/65 hover:bg-white/20 hover:text-white"
                    >
                      <X size={11} />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClear}
              className="cursor-pointer whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium text-white/65 transition-colors hover:text-white"
            >
              Xóa hết
            </button>
            <button
              type="button"
              disabled={items.length < 2}
              onClick={onOpenModal}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 text-[12.5px] font-bold text-ink transition-colors hover:bg-mist disabled:cursor-not-allowed disabled:opacity-45"
            >
              So sánh ngay
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Side-by-Side Comparison Modal */}
      {openModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="So sánh nhanh các phiên bản xe"
          onClick={onCloseModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4 backdrop-blur-sm sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-[0_32px_90px_rgba(10,12,16,0.32)]"
          >
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <div>
                <p className="text-[11px] font-bold tracking-[0.18em] text-muted uppercase">
                  Đối chiếu thông số kỹ thuật
                </p>
                <h2 className="mt-0.5 text-lg font-extrabold tracking-tight text-ink">
                  So sánh {items.length} phiên bản đã chọn
                </h2>
              </div>
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Đóng bảng so sánh"
                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-line text-ink hover:bg-mist"
              >
                <X size={17} />
              </button>
            </div>

            <div className="overflow-auto p-6">
              <table className="w-full min-w-[600px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line">
                    <th className="w-44 pb-5 align-bottom text-[12px] font-bold tracking-[0.12em] text-muted uppercase">
                      Hạng mục
                    </th>
                    {items.map((item) => {
                      const img =
                        item.trim.colors.find((c) => c.code === item.defaultColorCode)?.image ??
                        item.trim.colors[0]?.image;
                      return (
                        <th key={item.id} className="px-4 pb-5 align-top">
                          <div className="rounded-2xl bg-[#f4f4f4] p-3">
                            <img
                              src={img}
                              alt={item.displayTitle}
                              className="mx-auto aspect-[3/2] w-full max-w-[200px] object-contain"
                            />
                          </div>
                          <p className="mt-3 text-[15px] font-bold text-ink">{item.displayTitle}</p>
                          <p className="mt-0.5 text-[13px] font-extrabold text-brand-600 tabular-nums">
                            {formatVND(item.trim.price)}
                          </p>
                          <Link
                            to={`/customer/vehicles/${item.model.modelCode}?trim=${encodeURIComponent(item.trim.id)}`}
                            onClick={onCloseModal}
                            className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-semibold text-ink underline underline-offset-4 hover:text-brand-600"
                          >
                            Xem chi tiết
                            <ArrowRight size={12} />
                          </Link>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70 text-[13px]">
                  {compareRows.map((row) => (
                    <tr key={row.label} className="hover:bg-mist/50">
                      <th className="py-3.5 pr-4 font-semibold text-muted">{row.label}</th>
                      {items.map((item) => (
                        <td
                          key={`${row.label}-${item.id}`}
                          className="px-4 py-3.5 font-medium text-ink tabular-nums"
                        >
                          {row.render(item)}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <th className="py-3.5 pr-4 align-top font-semibold text-muted">Trang bị nổi bật</th>
                    {items.map((item) => (
                      <td key={`hl-${item.id}`} className="px-4 py-3.5 align-top">
                        <ul className="space-y-1 text-[12.5px] text-ink/80">
                          {item.trim.highlights.map((hl) => (
                            <li key={hl}>• {hl}</li>
                          ))}
                        </ul>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
