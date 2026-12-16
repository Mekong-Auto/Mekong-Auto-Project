/**
 * Danh mục gói kiểm tra hiển thị khi khách đặt lịch "Chỉ kiểm tra".
 * Giữ đồng bộ mã/giá với cổng nhân viên (staff-portal
 * features/service/workflow/inspection.ts) cho đến khi workshop-service
 * có API `inspection_packages`.
 */

export type InspectionPackageCode = 'GENERAL' | 'TOPIC' | 'ADVANCED';

export interface CustomerInspectionPackage {
  code: InspectionPackageCode;
  name: string;
  /** Giá gói đã gồm `includedSystems` hệ thống (gói Tổng quát: giá trọn gói). */
  price: number;
  durationMinutes: number;
  summary: string;
  systemSelection: 'ALL' | 'CHOOSE_MULTIPLE';
  /** Số hệ thống tối thiểu phải chọn; không giới hạn tối đa. */
  minSystems: number;
  /** Số hệ thống đã nằm trong giá gói; vượt số này mới cộng phụ phí. */
  includedSystems: number;
  /** Phụ phí mỗi hệ thống vượt `includedSystems`. */
  extraSystemPrice: number;
  repairBenefit: string;
}

export interface CustomerInspectionSystem {
  code: string;
  name: string;
  summary: string;
}

export const customerInspectionPackages: CustomerInspectionPackage[] = [
  {
    code: 'GENERAL',
    name: 'Tổng quát',
    price: 300_000,
    durationMinutes: 60,
    summary: 'Kiểm tra toàn xe bằng quan sát và đo cơ bản. Phù hợp khi chưa rõ khu vực lỗi.',
    systemSelection: 'ALL',
    minSystems: 9,
    includedSystems: 9,
    extraSystemPrice: 0,
    repairBenefit: 'Nếu đồng ý sửa tại xưởng: miễn 100% phí kiểm tra.',
  },
  {
    code: 'TOPIC',
    name: 'Chuyên đề',
    price: 600_000,
    durationMinutes: 90,
    summary:
      'Kiểm tra sâu các hệ thống bạn chọn (động cơ, phanh, gầm, điện, điều hoà…). 2 hệ thống đầu đã gồm trong giá, từ hệ thống thứ 3 phụ phí 50.000đ.',
    systemSelection: 'CHOOSE_MULTIPLE',
    minSystems: 1,
    includedSystems: 2,
    extraSystemPrice: 50_000,
    repairBenefit: 'Nếu đồng ý sửa tại xưởng: giảm 50% phí kiểm tra.',
  },
  {
    code: 'ADVANCED',
    name: 'Chuyên sâu',
    price: 1_000_000,
    durationMinutes: 120,
    summary:
      'Đọc lỗi OBD, đo dữ liệu cảm biến cho các hệ thống bạn chọn. 3 hệ thống đầu đã gồm trong giá, từ hệ thống thứ 4 phụ phí 100.000đ; không gồm tháo rã lớn.',
    systemSelection: 'CHOOSE_MULTIPLE',
    minSystems: 1,
    includedSystems: 3,
    extraSystemPrice: 100_000,
    repairBenefit: 'Nếu đồng ý sửa tại xưởng: giảm 30% phí kiểm tra.',
  },
];

export const customerInspectionSystems: CustomerInspectionSystem[] = [
  { code: 'ENGINE', name: 'Động cơ & truyền động', summary: 'Nổ máy, rò rỉ, tiếng kêu, hộp số.' },
  { code: 'BRAKE', name: 'Phanh', summary: 'Má phanh, dầu phanh, hiệu quả phanh.' },
  { code: 'STEERING', name: 'Lái & gầm', summary: 'Thước lái, giảm xóc, rotuyn, cao su gầm.' },
  { code: 'ELECTRICAL', name: 'Điện & điện tử', summary: 'Ắc quy, sạc, đèn, cảm biến, lỗi OBD.' },
  { code: 'AC', name: 'Điều hoà & làm mát', summary: 'Độ lạnh, áp suất ga, dàn nóng/lạnh.' },
  { code: 'TIRES', name: 'Lốp & bánh', summary: 'Độ mòn, áp suất, cân bằng, lốp dự phòng.' },
  { code: 'BODY', name: 'Thân vỏ & nội thất', summary: 'Trầy xước, kính, cửa, nội thất.' },
  { code: 'FLUIDS', name: 'Dầu & dung dịch', summary: 'Dầu máy, nước làm mát, dầu phanh.' },
  { code: 'OPERATION', name: 'Vận hành & chạy thử', summary: 'Tiếng động, rung lắc khi xe chạy.' },
];

export function customerInspectionPackageOf(code: string): CustomerInspectionPackage {
  return customerInspectionPackages.find((item) => item.code === code) ?? customerInspectionPackages[0];
}

/** Giá gói theo số hệ thống đã chọn: vượt số hệ thống trong giá mới cộng phụ phí, không giới hạn tối đa. */
export function customerInspectionPriceFor(pkg: CustomerInspectionPackage, systemCount: number): number {
  if (pkg.systemSelection === 'ALL') return pkg.price;
  const count = Math.max(1, Math.floor(systemCount));
  return pkg.price + Math.max(0, count - pkg.includedSystems) * pkg.extraSystemPrice;
}

export function customerInspectionSystemName(code: string): string {
  return customerInspectionSystems.find((item) => item.code === code)?.name ?? code;
}

/**
 * Token ghi chú khớp bộ đọc của cổng nhân viên và heuristic
 * `ReceptionService.isInspectionRequest` (so khớp sau khi viết hoa).
 */
export const INSPECTION_NOTE_PREFIX = '[CHỈ KIỂM TRA]';
export const REPAIR_REQUEST_NOTE_PREFIX = '[SỬA CHỮA THEO YÊU CẦU]';

export function buildInspectionBookingNote(input: {
  packageCode: string;
  systems?: string[];
  note?: string;
}): string {
  const parts = [INSPECTION_NOTE_PREFIX, `[KIỂM TRA:${input.packageCode.toUpperCase()}]`];
  const systems = (input.systems ?? []).map((code) => code.toUpperCase()).filter(Boolean);
  if (systems.length) parts.push(`[HỆ THỐNG:${systems.join(',')}]`);
  const note = input.note?.trim();
  return note ? `${parts.join(' ')} ${note}` : parts.join(' ');
}
