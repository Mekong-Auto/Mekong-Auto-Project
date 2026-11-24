import { format, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';

const vnd = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

/** 1105000000 -> "1.105.000.000 ₫" */
export function formatVND(value: number): string {
  return vnd.format(value);
}

/** 1105000000 -> "1,105 tỷ" · 755000000 -> "755 triệu" */
export function formatPriceShort(value: number): string {
  if (value >= 1_000_000_000) {
    const ty = value / 1_000_000_000;
    return `${ty.toLocaleString('vi-VN', { maximumFractionDigits: 3 })} tỷ`;
  }
  return `${Math.round(value / 1_000_000).toLocaleString('vi-VN')} triệu`;
}

/** Trả về chuỗi ngày theo định dạng Việt Nam. */
export function formatDate(iso: string, pattern = 'dd/MM/yyyy'): string {
  try {
    return format(parseISO(iso), pattern, { locale: vi });
  } catch {
    return iso;
  }
}

export function formatDateTime(iso: string): string {
  return formatDate(iso, 'HH:mm · dd/MM/yyyy');
}

/** Ước tính trả góp hàng tháng (annuity), làm tròn tới 1.000 ₫. */
export function monthlyEstimate(
  price: number,
  downPaymentRatio = 0.2,
  months = 84,
  annualRate = 0.085,
): number {
  const loan = price * (1 - downPaymentRatio);
  const r = annualRate / 12;
  const payment = r === 0 ? loan / months : (loan * r) / (1 - Math.pow(1 + r, -months));
  return Math.round(payment / 1000) * 1000;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('vi-VN').format(value);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
