export type PartOrderType = 'service' | 'pickup';

export interface PartOrderFormErrors {
  customerName?: string;
  customerPhone?: string;
  carPlate?: string;
  bookingDate?: string;
}

export interface PartOrderFormInput {
  customerName: string;
  customerPhone: string;
  carPlate: string;
  bookingDate: string;
  orderType: PartOrderType;
}

/**
 * Đầu số di động 10 số hợp lệ tại Việt Nam hiện nay:
 * - Viettel: 032–039, 086, 096–098
 * - MobiFone: 070, 076–079, 089, 090, 093
 * - VinaPhone: 081–085, 088, 091, 094
 * - Vietnamobile: 052, 056, 058, 092
 * - Gmobile / ITelecom / Wintel / mạng ảo hợp pháp: 055, 059, 087, 099
 */
export const VN_MOBILE_PHONE_10_REGEX = /^(03[2-9]|05[25689]|07[06-9]|08[1-9]|09[0-46-9])\d{7}$/;

export function normalizeVietnamesePhone(raw: string): string {
  return raw.replace(/[\s.-]/g, '');
}

export function isValidVietnameseMobilePhone(raw: string): boolean {
  return VN_MOBILE_PHONE_10_REGEX.test(normalizeVietnamesePhone(raw));
}

export function getTodayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function validatePartOrderForm(
  input: PartOrderFormInput,
  todayDate: string = getTodayLocalDate(),
): PartOrderFormErrors {
  const errors: PartOrderFormErrors = {};

  const trimmedName = input.customerName.trim();
  if (!trimmedName) {
    errors.customerName = 'Vui lòng nhập họ và tên đầy đủ.';
  } else if (trimmedName.length < 2) {
    errors.customerName = 'Họ và tên phải có ít nhất 2 ký tự.';
  }

  const normalizedPhone = normalizeVietnamesePhone(input.customerPhone);
  if (!normalizedPhone) {
    errors.customerPhone = 'Vui lòng nhập số điện thoại.';
  } else if (!/^\d+$/.test(normalizedPhone)) {
    errors.customerPhone = 'Số điện thoại chỉ được chứa chữ số.';
  } else if (normalizedPhone.length !== 10) {
    errors.customerPhone = 'Số điện thoại bắt buộc phải có đúng 10 chữ số.';
  } else if (!VN_MOBILE_PHONE_10_REGEX.test(normalizedPhone)) {
    errors.customerPhone =
      'Đầu số không đúng quy chuẩn di động Việt Nam hiện nay (VD: 03x, 05x, 07x, 08x, 09x).';
  }

  const trimmedPlate = input.carPlate.trim();
  if (!trimmedPlate) {
    errors.carPlate = 'Vui lòng nhập biển số và dòng xe.';
  } else if (trimmedPlate.length < 3) {
    errors.carPlate = 'Vui lòng nhập đầy đủ biển số / dòng xe (tối thiểu 3 ký tự).';
  }

  if (input.orderType === 'service') {
    if (!input.bookingDate.trim()) {
      errors.bookingDate = 'Vui lòng chọn ngày hẹn mong muốn.';
    } else if (input.bookingDate < todayDate) {
      errors.bookingDate = 'Ngày hẹn không được nhỏ hơn ngày hôm nay.';
    }
  }

  return errors;
}
