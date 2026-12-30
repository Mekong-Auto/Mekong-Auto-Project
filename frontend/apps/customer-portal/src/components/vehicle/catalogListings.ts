import type { ColorOption, Segment, Trim, VehicleModelDetail } from '../../data/catalog';

export type FuelCategory = 'Hybrid' | 'Xăng' | 'Dầu Diesel';
export type TransmissionCategory = 'Số tự động' | 'Số sàn';
export type SeatsCategory = '5 chỗ' | '7–8 chỗ';
export type ColorFamily = 'Trắng' | 'Đen' | 'Đỏ' | 'Xám / Bạc' | 'Nâu / Đồng' | 'Xanh / Tím';

export interface ColorFamilyDef {
  id: ColorFamily;
  label: string;
  swatchHex: string;
}

export const COLOR_FAMILIES: ColorFamilyDef[] = [
  { id: 'Trắng', label: 'Trắng', swatchHex: '#eef0f3' },
  { id: 'Đen', label: 'Đen', swatchHex: '#15171b' },
  { id: 'Xám / Bạc', label: 'Xám / Bạc', swatchHex: '#8f969e' },
  { id: 'Đỏ', label: 'Đỏ', swatchHex: '#a91620' },
  { id: 'Nâu / Đồng', label: 'Nâu / Đồng', swatchHex: '#7d624d' },
  { id: 'Xanh / Tím', label: 'Xanh / Tím', swatchHex: '#2e4159' },
];

export interface CardSlide {
  kind: 'studio' | 'photo';
  label: string;
  src: string;
  alt: string;
}

export interface CatalogListingItem {
  id: string;
  model: VehicleModelDetail;
  trim: Trim;
  displayTitle: string;
  segment: Segment;
  fuelType: FuelCategory;
  fuelLabel: string;
  transmission: TransmissionCategory;
  transmissionLabel: string;
  powerLabel: string;
  consumptionLabel: string;
  seatsCategory: SeatsCategory;
  seatsLabel: string;
  defaultColorCode: string;
  colorFamilies: ColorFamily[];
  tag?: string;
  galleryPhotos: CardSlide[];
}

export function getColorFamily(color: ColorOption): ColorFamily {
  const n = color.name.toLowerCase();
  if (n.includes('trắng')) return 'Trắng';
  if (n.includes('đỏ')) return 'Đỏ';
  if (n.includes('nâu') || n.includes('đồng') || n.includes('vàng')) return 'Nâu / Đồng';
  if (n.includes('xanh') || n.includes('tím')) return 'Xanh / Tím';
  if (n.includes('đen')) return 'Đen';
  return 'Xám / Bạc';
}

function deriveFuelType(model: VehicleModelDetail, trim: Trim): FuelCategory {
  const joined = `${trim.name} ${trim.highlights.join(' ')}`.toLowerCase();
  if (joined.includes('hev') || joined.includes('hv') || joined.includes('hybrid')) {
    return 'Hybrid';
  }
  if (model.modelCode === 'hilux') return 'Dầu Diesel';
  if (model.modelCode === 'fortuner') {
    if (joined.includes('xăng') || trim.name.includes('2.7')) return 'Xăng';
    return 'Dầu Diesel';
  }
  return 'Xăng';
}

function deriveTransmission(model: VehicleModelDetail, trim: Trim): {
  category: TransmissionCategory;
  label: string;
} {
  const joined = `${trim.name} ${trim.highlights.join(' ')}`.toLowerCase();
  if (/\bmt\b/.test(joined) || joined.includes('số sàn')) {
    const label = model.modelCode === 'hilux' ? 'Số sàn 6 cấp' : 'Số sàn 5 cấp';
    return { category: 'Số sàn', label };
  }
  if (joined.includes('hev') || joined.includes('hv') || joined.includes('hybrid')) {
    return { category: 'Số tự động', label: 'e-CVT' };
  }
  if (model.modelCode === 'fortuner' || model.modelCode === 'hilux') {
    return { category: 'Số tự động', label: 'Tự động 6 cấp' };
  }
  return { category: 'Số tự động', label: 'CVT' };
}

function derivePowerLabel(model: VehicleModelDetail, fuelType: FuelCategory, trim: Trim): string {
  switch (model.modelCode) {
    case 'vios':
      return '79 kW (107 hp)';
    case 'corolla-altis':
      return fuelType === 'Hybrid' ? '90 kW (122 hp)' : '103 kW (138 hp)';
    case 'camry':
      return fuelType === 'Hybrid' ? '165 kW (225 hp)' : '127 kW (170 hp)';
    case 'corolla-cross':
      return fuelType === 'Hybrid' ? '90 kW (122 hp)' : '103 kW (138 hp)';
    case 'veloz-cross':
      return '78 kW (105 hp)';
    case 'innova-cross':
      return fuelType === 'Hybrid' ? '136 kW (183 hp)' : '128 kW (172 hp)';
    case 'fortuner':
      if (trim.name.includes('2.8')) return '150 kW (201 hp)';
      if (trim.name.includes('2.7')) return '122 kW (164 hp)';
      return '110 kW (147 hp)';
    case 'hilux':
      return '150 kW (204 hp)';
    default:
      return (
        model.specs.find((s) => s.label.toLowerCase().includes('công suất'))?.value ?? 'Tiêu chuẩn'
      );
  }
}

function deriveConsumptionLabel(model: VehicleModelDetail, fuelType: FuelCategory): string {
  switch (model.modelCode) {
    case 'vios':
      return '5,7 L/100 km';
    case 'corolla-altis':
      return fuelType === 'Hybrid' ? '4,3 L/100 km' : '6,8 L/100 km';
    case 'camry':
      return fuelType === 'Hybrid' ? '4,2 L/100 km' : '6,4 L/100 km';
    case 'corolla-cross':
      return fuelType === 'Hybrid' ? '3,67 L/100 km' : '7,5 L/100 km';
    case 'veloz-cross':
      return '6,3 L/100 km';
    case 'innova-cross':
      return fuelType === 'Hybrid' ? '4,9 L/100 km' : '7,2 L/100 km';
    case 'fortuner':
      return fuelType === 'Xăng' ? '10,7 L/100 km' : '7,6 L/100 km';
    case 'hilux':
      return '7,8 L/100 km';
    default:
      return model.specs.find((s) => s.label.toLowerCase().includes('tiêu hao'))?.value ?? '—';
  }
}

/** Gán màu đại diện đa dạng cho từng phiên bản để lưới trưng bày có nhịp sắc tự nhiên như showroom Mercedes. */
const DEFAULT_TRIM_COLOR_PREFS: Record<string, string> = {
  'vios-1-5e-mt': '1D6',
  'vios-1-5e-cvt': '4R0',
  'vios-1-5g-cvt': '3R3',
  'altis-1-8g': '1D4',
  'altis-1-8v': '218',
  'altis-1-8hev': '1K3',
  'camry-2-0q': '218',
  'camry-2-5hv': '1H5',
  'camry-hev-premium': '3U5',
  'camry-hev-luxury': '1L5',
  'cross-1-8g-2023': '1K0',
  'cross-1-8v-2023': '218',
  'cross-1-8v-2026': '3U5',
  'cross-1-8hev-2026': '1H5',
  'veloz-cvt': 'S28',
  'veloz-cvt-top': 'P20',
  'innova-2-0g': '1D6',
  'innova-2-0v': '4V8',
  'innova-2-0hev': '1H2',
  'fortuner-2-4-4x2': '1G3',
  'fortuner-legender-2-4': '2PS',
  'fortuner-2-7-4x4': '218',
  'fortuner-legender-2-8': '2VN',
  'hilux-standard-2026': '1L0',
  'hilux-pro-2026': '1M2',
  'hilux-trailhunter-2026': '5C7',
  'hilux-adventure-2024': '3U5',
};

export function buildCatalogListings(models: VehicleModelDetail[]): CatalogListingItem[] {
  const listings: CatalogListingItem[] = [];

  for (const model of models) {
    const heroPhoto = `/images/vehicles/${model.modelCode}/hero/hero-${model.modelCode}.webp`;
    const interiorShot = model.trims[0]?.gallery.find((g) => g.group === 'Nội thất');
    const rearShot = model.trims[0]?.gallery[3];

    for (const trim of model.trims) {
      const fuelType = deriveFuelType(model, trim);
      const { category: transmission, label: transmissionLabel } = deriveTransmission(model, trim);
      const preferredCode = DEFAULT_TRIM_COLOR_PREFS[trim.id];
      const matchedColor =
        trim.colors.find((c) => c.code === preferredCode) ??
        trim.colors.find((c) => !c.priceDelta) ??
        trim.colors[0];

      const families = Array.from(new Set(trim.colors.map(getColorFamily)));
      const seatsCategory: SeatsCategory = model.seats.startsWith('5') ? '5 chỗ' : '7–8 chỗ';

      const galleryPhotos: CardSlide[] = [
        {
          kind: 'photo',
          label: 'Thực tế',
          src: heroPhoto,
          alt: `${model.name} ${trim.name} ngoại cảnh thực tế`,
        },
      ];
      if (rearShot) {
        galleryPhotos.push({
          kind: 'photo',
          label: 'Ngoại thất',
          src: rearShot.src,
          alt: rearShot.alt,
        });
      }
      if (interiorShot) {
        galleryPhotos.push({
          kind: 'photo',
          label: 'Nội thất',
          src: interiorShot.src,
          alt: interiorShot.alt,
        });
      }

      const tag =
        fuelType === 'Hybrid'
          ? 'Hybrid'
          : trim.name.toLowerCase().includes('legender')
            ? 'Legender'
            : trim.name.toLowerCase().includes('trailhunter')
              ? 'Mới 2026'
              : undefined;

      listings.push({
        id: trim.id,
        model,
        trim,
        displayTitle: `${model.name} ${trim.name}`,
        segment: model.segment,
        fuelType,
        fuelLabel: fuelType === 'Hybrid' ? 'Hybrid (Xăng – Điện)' : fuelType,
        transmission,
        transmissionLabel,
        powerLabel: derivePowerLabel(model, fuelType, trim),
        consumptionLabel: deriveConsumptionLabel(model, fuelType),
        seatsCategory,
        seatsLabel: `${model.seats} chỗ`,
        defaultColorCode: matchedColor?.code ?? trim.colors[0]?.code ?? '',
        colorFamilies: families,
        tag,
        galleryPhotos,
      });
    }
  }

  return listings;
}
