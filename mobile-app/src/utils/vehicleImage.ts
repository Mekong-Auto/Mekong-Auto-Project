// src/utils/vehicleImage.ts
import { ImageSourcePropType } from 'react-native';

const FALLBACK_SEDAN_IMG = require('../../assets/images/car.png');

export type VehicleBodyType = 'PICKUP' | 'SUV' | 'SEDAN';

/**
 * Bộ ảnh thực tế chất lượng cao tương ứng đúng 3 dòng xe chuẩn của dự án Mekong Auto 3S:
 * 1. Bán tải (Toyota Hilux / Pickup Raptor)
 * 2. SUV / Crossover (Toyota Corolla Cross HEV)
 * 3. Sedan (Toyota Camry / Sedan-Lux)
 */
const MODEL_CATALOG_URLS: Record<string, string> = {
  PICKUP_RED:
    'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=800&q=80',
  PICKUP_DEFAULT:
    'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=800&q=80',
  SUV_WHITE:
    'https://images.unsplash.com/photo-1568844293986-8d0400bd4745?auto=format&fit=crop&w=800&q=80',
  SUV_BLACK:
    'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80',
  SEDAN_DEFAULT:
    'https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=800&q=80',
};

const normalizeText = (val?: string): string => {
  if (!val) return '';
  return val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
};

/**
 * Tự động nhận diện kiểu thân xe (Bán tải / SUV / Sedan) từ tên Model/Variant
 */
export const detectVehicleBodyType = (modelText?: string): VehicleBodyType => {
  const norm = normalizeText(modelText);
  if (
    norm.includes('pickup') ||
    norm.includes('hilux') ||
    norm.includes('raptor') ||
    norm.includes('ban tai') ||
    norm.includes('4x4')
  ) {
    return 'PICKUP';
  }
  if (
    norm.includes('cross') ||
    norm.includes('suv') ||
    norm.includes('hev') ||
    norm.includes('hybrid')
  ) {
    return 'SUV';
  }
  return 'SEDAN';
};

/**
 * Nhãn tiếng Việt hiển thị loại thân xe
 */
export const getBodyTypeLabelVi = (bodyType: VehicleBodyType): string => {
  switch (bodyType) {
    case 'PICKUP':
      return 'Bán tải 4x4';
    case 'SUV':
      return 'SUV / Crossover';
    default:
      return 'Sedan Hạng D';
  }
};

/**
 * Phân giải nguồn ảnh xe thông minh:
 * 1. Nếu Backend trả về image_url / imageUrl -> dùng trực tiếp URL của Backend
 * 2. Nếu chưa có -> tự động khớp theo dòng xe (Pickup / Cross SUV / Camry Sedan) và màu sơn
 * 3. Nếu thiết bị mất mạng -> fallback về ảnh local car.png
 */
export const resolveVehicleImageSource = (params: {
  imageUrl?: string | null;
  modelName?: string;
  color?: string;
  forceLocalFallback?: boolean;
}): ImageSourcePropType => {
  if (params.forceLocalFallback) {
    return FALLBACK_SEDAN_IMG;
  }

  // 1. Ưu tiên ảnh từ API Backend trả về
  if (params.imageUrl && params.imageUrl.trim().length > 0) {
    return { uri: params.imageUrl.trim() };
  }

  // 2. Tự động chọn đúng ảnh theo thông số Model + Màu sắc
  const bodyType = detectVehicleBodyType(params.modelName);
  const normColor = normalizeText(params.color);

  if (bodyType === 'PICKUP') {
    return {
      uri: normColor.includes('do')
        ? MODEL_CATALOG_URLS.PICKUP_RED
        : MODEL_CATALOG_URLS.PICKUP_DEFAULT,
    };
  }

  if (bodyType === 'SUV') {
    return {
      uri: normColor.includes('den')
        ? MODEL_CATALOG_URLS.SUV_BLACK
        : MODEL_CATALOG_URLS.SUV_WHITE,
    };
  }

  // Với dòng Sedan mặc định dùng ảnh tách nền local cực nét hoặc URL
  return FALLBACK_SEDAN_IMG;
};