import { useState } from 'react';
import { CarFront } from 'lucide-react';
import type { VinInventoryItem } from '../../features/sales/services/vin-reservations';

// Reuse the Customer Portal color photos in the Sales bundle, indexed by model and paint code.
const photos = import.meta.glob<string>('../../features/sales/assets/vin-color-photos/*/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
});

const representativeColors: Record<string, Readonly<Record<string, string>>> = {
  'corolla-altis': { 'bac': '1d4', 'bac anh kim': '1d4' },
  fortuner: { 'trang ngoc trai': '089' },
  vios: { 'bac': '1d6', 'bac anh kim': '1d6' },
  'veloz-cross': { 'den': 'x12', 'den anh kim': 'x12' },
};

function catalogPhoto(vehicle: Pick<VinInventoryItem, 'modelName' | 'color'>) {
  const model = vehicle.modelName.trim().toLowerCase().replace(/^toyota\s+/, '').replace(/\s+/g, '-');
  const directory = `../../features/sales/assets/vin-color-photos/${model}`;
  const paint = vehicle.color.trim().toLowerCase();
  const colorCode = paint.match(/\(([a-z0-9]{3})\)$/)?.[1] ?? paint.match(/^([a-z0-9]{3})(?:-[a-z]+)?$/)?.[1];
  const match = colorCode ? photos[`${directory}/${colorCode}.webp`] : undefined;
  if (match) return { src: match, isRepresentative: false };

  const colorName = paint.replace(/\s*\([a-z0-9]{3}\)$/, '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  const representativeCode = representativeColors[model]?.[colorName];
  return {
    src: representativeCode ? photos[`${directory}/${representativeCode}.webp`] : undefined,
    isRepresentative: true,
  };
}

export function VinVehiclePhoto({ vehicle }: { vehicle: VinInventoryItem }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const { src, isRepresentative } = catalogPhoto(vehicle);

  return (
    <figure className="overflow-hidden rounded-xl border border-line bg-white">
      {src && failedSrc !== src ? (
        <>
          <img
            src={src}
            alt={`${vehicle.modelName} · ${vehicle.color}`}
            onError={() => setFailedSrc(src)}
            className="aspect-[16/9] w-full object-contain"
          />
          {isRepresentative && (
            <figcaption className="border-t border-line px-3 py-2 text-[10px] text-muted">
              Ảnh minh họa cùng nhóm màu
            </figcaption>
          )}
        </>
      ) : (
        <div className="flex min-h-28 items-center justify-center gap-2 p-3 text-center text-xs text-muted">
          <CarFront aria-hidden="true" size={22} className="shrink-0" />
          {src ? 'Chưa tải được ảnh xe.' : 'Chưa có ảnh danh mục cho màu xe này.'}
        </div>
      )}
    </figure>
  );
}
