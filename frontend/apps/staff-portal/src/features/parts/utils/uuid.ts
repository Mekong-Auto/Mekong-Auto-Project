const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const DEFAULT_WAREHOUSE_STAFF_UUID = '00000000-0000-0000-0000-000000000001';
export const DEFAULT_QUOTATION_UUID = '00000000-0000-0000-0000-000000000010';

/** Checks whether a string matches standard 36-character UUID format. */
export function isValidUUID(value?: string | null): boolean {
  if (!value) return false;
  return UUID_REGEX.test(value.trim());
}

/** Returns a trimmed UUID if valid, otherwise undefined (for optional UUID DTO fields). */
export function sanitizeOptionalUUID(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return isValidUUID(trimmed) ? trimmed : undefined;
}

/** Returns trimmed value if it is a valid UUID, otherwise falls back to the provided UUID default. */
export function resolveUUIDOrDefault(value: string | null | undefined, fallback: string): string {
  return sanitizeOptionalUUID(value) ?? fallback;
}
