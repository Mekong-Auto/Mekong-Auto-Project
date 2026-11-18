const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function parseSalesAppointment(value: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})\s*[-•]?\s*(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) throw new Error('Nhập ngày giờ theo định dạng DD/MM/YYYY - HH:mm.');

  const [day, month, year, hour, minute] = match.slice(1).map(Number);
  const local = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (local.getUTCFullYear() !== year || local.getUTCMonth() !== month - 1 ||
    local.getUTCDate() !== day || local.getUTCHours() !== hour || minute > 59) {
    throw new Error('Ngày hoặc giờ lái thử không hợp lệ.');
  }
  if (hour < 8 || hour >= 18) {
    throw new Error('Chọn lịch trong giờ showroom từ 08:00 đến trước 18:00, giờ Việt Nam.');
  }
  const instant = local.getTime() - VIETNAM_OFFSET_MS;
  if (instant <= Date.now()) {
    throw new Error('Thời gian lái thử phải nằm trong tương lai.');
  }
  return new Date(instant).toISOString();
}

const twoDigits = (value: number) => String(value).padStart(2, '0');

export function formatSalesCalendarDay(day: Date): string {
  return `${twoDigits(day.getUTCDate())}/${twoDigits(day.getUTCMonth() + 1)}/${day.getUTCFullYear()}`;
}

export function formatSalesAppointment(isoDate: string): string {
  const local = new Date(Date.parse(isoDate) + VIETNAM_OFFSET_MS);
  return `${formatSalesCalendarDay(local)} - ${twoDigits(local.getUTCHours())}:${twoDigits(local.getUTCMinutes())}`;
}

export function defaultSalesAppointment(): string {
  const tomorrow = new Date(Date.now() + VIETNAM_OFFSET_MS + DAY_MS);
  return `${formatSalesCalendarDay(tomorrow)} - 09:30`;
}

export function salesCalendarToday(): Date {
  const today = new Date(Date.now() + VIETNAM_OFFSET_MS);
  today.setUTCHours(0, 0, 0, 0);
  return today;
}

export function salesCalendarSelection(value: string): { day: Date; time: string } {
  let iso: string;
  try {
    iso = parseSalesAppointment(value);
  } catch {
    iso = parseSalesAppointment(defaultSalesAppointment());
  }
  const day = new Date(Date.parse(iso) + VIETNAM_OFFSET_MS);
  const time = `${twoDigits(day.getUTCHours())}:${twoDigits(day.getUTCMinutes())}`;
  day.setUTCHours(0, 0, 0, 0);
  return { day, time };
}

export function salesCalendarDays(year: number, month: number): (number | null)[] {
  const start = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const end = start + new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Array.from({ length: Math.ceil(end / 7) * 7 }, (_, index) =>
    index >= start && index < end ? index - start + 1 : null
  );
}
