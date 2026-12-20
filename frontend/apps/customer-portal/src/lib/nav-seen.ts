/**
 * Mốc "đã xem" theo từng mục menu để hiện chấm đỏ khi dữ liệu thay đổi.
 * Lưu fingerprint dữ liệu lần cuối khách mở trang, không lưu nội dung.
 */
const STORAGE_KEY = 'mekong.customer.nav-seen.v1';

export function readNavSeen(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
  } catch {
    return {};
  }
}

export function writeNavSeen(map: Record<string, string>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Trình duyệt chặn localStorage: bỏ qua, chấm đỏ chỉ là tiện ích.
  }
}
