const CAMRY = require('../../assets/images/catalog/cutout-camry2026-089.webp');
const CROSS_WHITE = require('../../assets/images/catalog/cutout-cross2026-089.webp');
const CROSS_BLACK = require('../../assets/images/catalog/cutout-cross2026-218.webp');
const HILUX_WHITE = require('../../assets/images/catalog/cutout-hilux2026-089.webp');
const HILUX_RED = require('../../assets/images/catalog/cutout-hiluxadv-3u5.webp');

type VehicleBodyType = 'PICKUP' | 'SUV' | 'MPV' | 'SEDAN' | 'UNKNOWN';

function normalizeText(value?: string): string {
  return (value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

export function detectVehicleBodyType(modelName?: string): VehicleBodyType {
  const model = normalizeText(modelName);
  if (/pickup|hilux|raptor|ban tai/.test(model)) return 'PICKUP';
  if (/innova|veloz|mpv/.test(model)) return 'MPV';
  if (/cross|fortuner|suv/.test(model)) return 'SUV';
  if (/sedan|camry|vios|altis/.test(model)) return 'SEDAN';
  return 'UNKNOWN';
}

export function getBodyTypeLabelVi(bodyType: VehicleBodyType): string {
  const labels = {
    PICKUP: 'Bán tải',
    SUV: 'SUV / Crossover',
    MPV: 'MPV đa dụng',
    SEDAN: 'Sedan',
    UNKNOWN: 'Phương tiện',
  };
  return labels[bodyType];
}

export function getCatalogVehicleImage(modelName?: string, color?: string): number | undefined {
  const model = normalizeText(modelName);
  const paint = normalizeText(color);
  if (/hilux|pickup.*raptor|raptor.*pickup/.test(model)) {
    return /\bdo\b|\bred\b|3u5/.test(paint) ? HILUX_RED : HILUX_WHITE;
  }
  if (/cross/.test(model)) {
    return /\bden\b|\bblack\b|218/.test(paint) ? CROSS_BLACK : CROSS_WHITE;
  }
  if (/camry|sedan-lux/.test(model)) return CAMRY;
  return undefined;
}
