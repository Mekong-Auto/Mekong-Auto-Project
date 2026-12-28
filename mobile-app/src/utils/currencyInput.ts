// src/utils/currencyInput.ts

/**
 * Strips all non-digit characters from a VNĐ numeric input string.
 */
export function sanitizeVndDigits(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

/**
 * Formats a VNĐ numeric string with Vietnamese dot thousand separators
 * (e.g. "700000000" -> "700.000.000") for clear phone input legibility.
 */
export function formatVndInput(raw: string): string {
  const digits = sanitizeVndDigits(raw);
  if (!digits) return '';
  const trimmed = digits.replace(/^0+(?=\d)/, '');
  return trimmed.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Parses a formatted or raw VNĐ numeric string into a finite non-negative integer,
 * or NaN when the input is non-empty and invalid. Empty strings return `emptyValue`.
 */
export function parseVndInput(raw: string, emptyValue = 0): number {
  const trimmed = raw.trim();
  if (!trimmed) return emptyValue;
  const normalized = trimmed.replace(/[.\s,]/g, '');
  if (!/^\d+$/.test(normalized)) return NaN;
  const amount = Number(normalized);
  return Number.isSafeInteger(amount) ? amount : NaN;
}
