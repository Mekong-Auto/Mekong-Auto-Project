import type { PartSummaryDTO } from '@mekong/types';

export function getPartAvailability(part: PartSummaryDTO) {
  const { quantityAvailable, stockStatus, status, unit } = part;
  if (status === 'DISCONTINUED') {
    return { label: 'Ngừng kinh doanh', color: 'bg-mist text-muted', maxQuantity: 0 };
  }
  if (stockStatus === 'NO_INVENTORY_RECORD' || !Number.isFinite(quantityAvailable)) {
    return { label: 'Chưa rõ tồn kho', color: 'bg-mist text-muted', maxQuantity: 0 };
  }
  if (stockStatus === 'OUT_OF_STOCK' || quantityAvailable < 1) {
    return { label: 'Tạm hết hàng', color: 'bg-rose-50 text-rose-700', maxQuantity: 0 };
  }
  return {
    label: `Còn ${quantityAvailable} ${unit}`,
    color: stockStatus === 'LOW_STOCK' ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700',
    maxQuantity: Math.min(99, Math.floor(quantityAvailable)),
  };
}
