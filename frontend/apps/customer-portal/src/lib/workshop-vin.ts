export const DEFAULT_WORKSHOP_VIN = 'RL4BZ3CDX00000001';

const STORAGE_KEY = 'mekong.workshop.vin';
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

export function normalizeVin(value?: string | null): string {
  return (value ?? '').trim().toUpperCase().replace(/[\s.-]/g, '');
}

export function isValidVin(value: string): boolean {
  return VIN_PATTERN.test(normalizeVin(value));
}

export function preferredWorkshopVin(queryVin?: string | null): string | null {
  const fromQuery = normalizeVin(queryVin);
  if (isValidVin(fromQuery)) return fromQuery;

  try {
    const stored = normalizeVin(window.localStorage.getItem(STORAGE_KEY));
    if (isValidVin(stored)) return stored;
  } catch {
    // localStorage có thể bị chặn ở chế độ riêng tư.
  }

  return null;
}

export function resolveWorkshopVin(queryVin?: string | null): string {
  return preferredWorkshopVin(queryVin) ?? DEFAULT_WORKSHOP_VIN;
}

export function rememberWorkshopVin(vin: string): void {
  if (!isValidVin(vin)) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, normalizeVin(vin));
  } catch {
    // Không lưu được thì vẫn giữ VIN trong state của trang.
  }
}
