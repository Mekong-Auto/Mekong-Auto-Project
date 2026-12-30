// src/utils/staffQuickActions.ts
import { Linking, Platform, Share } from 'react-native';

export type CopyOrShareResult =
  | { ok: true; mode: 'copied' | 'shared' }
  | { ok: false; error: string };

export async function copyOrShareStaffText(
  value: string,
  label = 'Thông tin',
): Promise<CopyOrShareResult> {
  const cleaned = value.trim();
  if (!cleaned) {
    return { ok: false, error: `Chưa có ${label.toLowerCase()} để sao chép.` };
  }

  try {
    const webClipboard =
      typeof navigator !== 'undefined' && typeof navigator?.clipboard?.writeText === 'function'
        ? navigator.clipboard
        : null;
    if (webClipboard) {
      await webClipboard.writeText(cleaned);
      return { ok: true, mode: 'copied' };
    }
  } catch {
    // Fall through to native Share sheet when clipboard permission is unavailable
  }

  if (Platform.OS !== 'web') {
    try {
      await Share.share({
        title: label,
        message: cleaned,
      });
      return { ok: true, mode: 'shared' };
    } catch {
      return { ok: false, error: `Không thể chia sẻ ${label.toLowerCase()} lúc này.` };
    }
  }

  return { ok: false, error: `Trình duyệt không hỗ trợ sao chép nhanh ${label.toLowerCase()}.` };
}

export async function dialCustomerPhone(
  phone?: string | null,
): Promise<{ ok: boolean; cleaned?: string; error?: string }> {
  const raw = (phone ?? '').trim();
  const cleaned = raw.replace(/[^\d+]/g, '');
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length < 8) {
    return { ok: false, error: 'Số điện thoại khách hàng chưa hợp lệ.' };
  }

  const url = `tel:${cleaned}`;
  try {
    const supported = Platform.OS === 'web' ? true : await Linking.canOpenURL(url);
    if (!supported) {
      return { ok: false, error: 'Thiết bị này không hỗ trợ gọi điện trực tiếp.' };
    }
    await Linking.openURL(url);
    return { ok: true, cleaned };
  } catch {
    return { ok: false, error: 'Không thể mở ứng dụng gọi điện lúc này.' };
  }
}

export interface InstallmentEstimate {
  downPayment: number;
  loanAmount: number;
  monthlyPayment: number;
  totalInterest: number;
  totalPayable: number;
}

/**
 * Pure reference installment estimator for Sales Customer Presentation Mode (#8).
 * Standard equal-monthly-payment (annuity) formula; clearly presented as reference only.
 */
export function calculateInstallmentEstimate(
  totalRollingVnd: number,
  downPaymentPercent: number,
  years: number,
  annualRate = 0.085,
): InstallmentEstimate {
  const safeTotal = Math.max(0, Number.isFinite(totalRollingVnd) ? totalRollingVnd : 0);
  const clampedPct = Math.min(80, Math.max(10, downPaymentPercent));
  const safeYears = Math.min(10, Math.max(1, Math.round(years)));
  const downPayment = Math.round((safeTotal * clampedPct) / 100);
  const loanAmount = Math.max(0, safeTotal - downPayment);
  const months = safeYears * 12;
  const monthlyRate = annualRate / 12;

  if (loanAmount === 0) {
    return {
      downPayment,
      loanAmount: 0,
      monthlyPayment: 0,
      totalInterest: 0,
      totalPayable: downPayment,
    };
  }

  const factor = Math.pow(1 + monthlyRate, months);
  const monthlyPayment =
    monthlyRate <= 0
      ? Math.round(loanAmount / months)
      : Math.round((loanAmount * monthlyRate * factor) / (factor - 1));
  const totalLoanRepayment = monthlyPayment * months;
  const totalInterest = Math.max(0, totalLoanRepayment - loanAmount);

  return {
    downPayment,
    loanAmount,
    monthlyPayment,
    totalInterest,
    totalPayable: downPayment + totalLoanRepayment,
  };
}

export type ScheduleBucket = 'TODAY' | 'UPCOMING' | 'PAST';

const vnDayKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const vnTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const vnDateShortFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
});

export function parseScheduleTimestamp(value?: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const isoLike = /^\d{4}-\d{2}-\d{2}/.test(trimmed)
    ? /(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed)
      ? trimmed
      : `${trimmed.replace(' ', 'T')}+07:00`
    : trimmed;
  const parsed = Date.parse(isoLike);
  return Number.isFinite(parsed) ? parsed : null;
}

export function classifyScheduleBucket(
  timestampMs: number,
  nowMs = Date.now(),
): { bucket: ScheduleBucket; timeLabel: string; dateLabel: string; isNextCandidate: boolean } {
  const dateObj = new Date(timestampMs);
  const nowObj = new Date(nowMs);
  const itemDayKey = vnDayKeyFormatter.format(dateObj);
  const todayKey = vnDayKeyFormatter.format(nowObj);

  let bucket: ScheduleBucket;
  if (itemDayKey === todayKey) {
    bucket = 'TODAY';
  } else if (itemDayKey > todayKey) {
    bucket = 'UPCOMING';
  } else {
    bucket = 'PAST';
  }

  return {
    bucket,
    timeLabel: vnTimeFormatter.format(dateObj),
    dateLabel: vnDateShortFormatter.format(dateObj),
    isNextCandidate: timestampMs >= nowMs - 15 * 60 * 1000,
  };
}

/** Extract clean 2-character Vietnamese monogram initials for Digital Staff Badge (#14). */
export function staffInitials(nameOrUsername: string, fallback = '3S'): string {
  const cleaned = nameOrUsername
    .replace(/[._-]+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase() || fallback;
}
