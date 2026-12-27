/**
 * Dòng xe workshop-service hỗ trợ tiếp nhận/đặt lịch.
 * Đồng bộ với `VehicleModelCodes.SUPPORTED` (backend workshop-service, BE-P3-26);
 * cập nhật cùng lúc khi danh mục dòng xe thay đổi.
 */
const SUPPORTED_MODEL_NAMES: Record<string, string> = {
  'corolla cross': 'COROLLA-CROSS',
  'corolla altis': 'COROLLA-ALTIS',
  hilux: 'HILUX',
  'hilux revo': 'HILUX',
  camry: 'CAMRY',
  vios: 'VIOS',
  fortuner: 'FORTUNER',
  'innova cross': 'INNOVA-CROSS',
  'veloz cross': 'VELOZ-CROSS',
};

const SUPPORTED_MODEL_CODES = new Set(Object.values(SUPPORTED_MODEL_NAMES));

function normalizeModelName(model: string): string {
  return model
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^toyota\s+/, '');
}

function normalizeModelCode(modelCode: string): string {
  return modelCode.trim().toUpperCase().replace(/[_\s]+/g, '-');
}

export function supportedModelCode(model?: string | null, modelCode?: string | null): string | null {
  if (modelCode?.trim()) {
    const normalizedCode = normalizeModelCode(modelCode);
    if (SUPPORTED_MODEL_CODES.has(normalizedCode)) return normalizedCode;
  }
  if (!model?.trim()) return null;
  return SUPPORTED_MODEL_NAMES[normalizeModelName(model)] ?? null;
}

export function isSupportedVehicleModel(model?: string | null, modelCode?: string | null): boolean {
  return supportedModelCode(model, modelCode) !== null;
}
