import type { StaffJobTask, StaffRecallCampaign, StaffVehicleProfile, StaffWarrantyClaim } from '@mekong/api-client';

/**
 * Chính sách bảo hành / triệu hồi dùng chung cho Reception, Job Card và Handover.
 *
 * BE đã trả `billingParty` (WARRANTY/RECALL) trên hạng mục; giữ fallback tiền tố tên /
 * `taskType = RECALL` cho dữ liệu cũ trước khi cột billing_party được điền.
 */

export type VerifyBranch = 'WARRANTY' | 'RECALL';

export const VERIFY_BRANCH_LABEL: Record<VerifyBranch, string> = {
  WARRANTY: 'Bảo hành',
  RECALL: 'Triệu hồi',
};

export const WARRANTY_TASK_PREFIX = '[BẢO HÀNH]';
export const RECALL_TASK_PREFIX = '[TRIỆU HỒI]';

export const RECALL_REMEDY_LABEL: Record<string, string> = {
  REPLACE_ALL: 'Thay toàn bộ',
  INSPECT_AND_REPLACE: 'Kiểm tra & thay thế',
  SOFTWARE_UPDATE: 'Cập nhật phần mềm',
  INSPECT_ONLY: 'Chỉ kiểm tra',
};

const CLOSED_CLAIM_STATUSES = new Set(['CLOSED', 'COMPLETED', 'REJECTED', 'DENIED', 'CANCELLED', 'PAID']);

export function isRecallTask(task: Pick<StaffJobTask, 'taskType' | 'billingParty'>): boolean {
  return (task.billingParty ?? '').toUpperCase() === 'RECALL'
    || (task.taskType ?? '').toUpperCase() === 'RECALL';
}

export function isWarrantyTask(task: Pick<StaffJobTask, 'taskName' | 'notes' | 'billingParty'>): boolean {
  return (task.billingParty ?? '').toUpperCase() === 'WARRANTY'
    || task.taskName.trim().toUpperCase().startsWith(WARRANTY_TASK_PREFIX)
    || (task.notes ?? '').toUpperCase().includes('[WARRANTY]');
}

/** Hạng mục do bảo hành hoặc triệu hồi chi trả — khách không phải duyệt giá. */
export function isZeroCostTask(task: StaffJobTask): boolean {
  return isRecallTask(task) || isWarrantyTask(task);
}

export function zeroCostTasksOf(tasks: StaffJobTask[]): StaffJobTask[] {
  return tasks.filter((task) => task.status !== 'CANCELLED' && isZeroCostTask(task));
}

export function branchTasksOf(tasks: StaffJobTask[], branch: VerifyBranch): StaffJobTask[] {
  return zeroCostTasksOf(tasks).filter((task) =>
    branch === 'RECALL' ? isRecallTask(task) : isWarrantyTask(task),
  );
}

export function recallRemedyLabel(remedyType?: string | null): string {
  if (!remedyType) return 'Chưa rõ biện pháp';
  return RECALL_REMEDY_LABEL[remedyType] ?? remedyType;
}

export function recallCampaignName(campaign: StaffRecallCampaign): string {
  return `${campaign.campaignCode} · ${campaign.title}`;
}

/** Chiến dịch ACTIVE được ưu tiên; vẫn trả chiến dịch khác để cố vấn đối chiếu. */
export function orderedRecallCampaigns(campaigns: StaffRecallCampaign[]): StaffRecallCampaign[] {
  return [...campaigns].sort((a, b) => {
    const activeA = a.status === 'ACTIVE' ? 0 : 1;
    const activeB = b.status === 'ACTIVE' ? 0 : 1;
    if (activeA !== activeB) return activeA - activeB;
    return (b.issuedAt ?? b.createdAt ?? '').localeCompare(a.issuedAt ?? a.createdAt ?? '');
  });
}

export function recallLaborHours(campaign: StaffRecallCampaign): number {
  const hours = Number(campaign.laborHours);
  return Number.isFinite(hours) && hours > 0 ? hours : 1;
}

function truncateName(value: string, max = 128): string {
  return value.trim().slice(0, max);
}

export function recallTaskName(campaign: StaffRecallCampaign): string {
  const base = campaign.defaultTaskName?.trim() || `Xử lý triệu hồi ${campaign.campaignCode}`;
  return truncateName(`${RECALL_TASK_PREFIX} ${base}`);
}

export function warrantyTaskName(issue?: string | null): string {
  const base = issue?.trim() || 'Kiểm tra, xử lý theo chính sách bảo hành';
  return truncateName(`${WARRANTY_TASK_PREFIX} ${base}`);
}

export type WarrantyPolicyState = 'ACTIVE' | 'EXPIRED' | 'UNKNOWN';

export interface WarrantyPolicy {
  state: WarrantyPolicyState;
  endDate: string | null;
  kmLimit: number | null;
  currentMileage: number | null;
  /** Số km còn lại theo hạn mức; âm nghĩa là đã vượt. */
  kmRemaining: number | null;
  reasons: string[];
}

function endOfDayTime(value: string): number {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return Number.NaN;
  date.setHours(23, 59, 59, 999);
  return date.getTime();
}

const WARRANTY_REASON_MESSAGE: Record<string, string> = {
  WARRANTY_NOT_CONFIGURED: 'Dòng xe chưa cấu hình chính sách bảo hành — cần quản lý duyệt ghi đè nếu tiếp nhận.',
  WARRANTY_EXPIRED: 'Đã quá hạn bảo hành theo chính sách hãng.',
  CURRENT_MILEAGE_UNAVAILABLE: 'Hồ sơ xe chưa có số km hiện tại để đối chiếu hạn bảo hành.',
  WARRANTY_KM_EXCEEDED: 'Số km hiện tại đã vượt hạn mức bảo hành.',
};

/** Đọc chính sách bảo hành từ hồ sơ xe; ưu tiên summary `warrantyPolicy` BE trả kèm. */
export type ReceptionBillingMode = 'CUSTOMER_PAY' | 'WARRANTY_ONLY' | 'RECALL_ONLY' | 'MIXED';

/** Khách làm thêm việc ngoài chính sách → MIXED; chỉ phần ngoài được báo giá/thu tiền. */
export function resolveReceptionBillingMode(
  branch: VerifyBranch | '' | null | undefined,
  hasCustomerExtras: boolean,
): ReceptionBillingMode {
  if (!branch) return 'CUSTOMER_PAY';
  if (hasCustomerExtras) return 'MIXED';
  return branch === 'WARRANTY' ? 'WARRANTY_ONLY' : 'RECALL_ONLY';
}

export function resolveWarrantyOverride(
  canOverride: boolean,
  overrideChecked: boolean,
  reason: string,
): { valid: boolean; reason: string } {
  const trimmed = reason.trim();
  return { valid: canOverride && overrideChecked && trimmed.length > 0, reason: trimmed };
}

export function isRecallVinReadyForHandoff(input: {
  campaignSelected: boolean;
  matchedVin: { resolved: boolean } | null;
  loading: boolean;
  failed: boolean;
}): boolean {
  if (input.loading || input.failed || !input.campaignSelected || !input.matchedVin) return false;
  return !input.matchedVin.resolved;
}

/** Chặn tạo phiếu 0đ khi chưa đủ căn cứ chính sách; quản lý có thể ghi đè bảo hành kèm lý do. */
export function verifyHandoffValidationError(input: {
  isVerifyReception: boolean;
  branch: VerifyBranch | '' | null;
  campaignSelected: boolean;
  matchedVin: { resolved: boolean } | null;
  warrantyState: WarrantyPolicyState;
  canOverride: boolean;
  overrideChecked: boolean;
  overrideReason: string;
}): string | null {
  if (!input.isVerifyReception) return null;
  if (!input.branch) return 'Chọn nhánh xác minh bảo hành hoặc triệu hồi trước khi bàn giao.';
  if (input.branch === 'RECALL') {
    if (!input.campaignSelected) return 'Chưa chọn chiến dịch triệu hồi cho VIN này.';
    if (!input.matchedVin) return 'VIN không thuộc danh sách xe của chiến dịch triệu hồi đã chọn.';
    if (input.matchedVin.resolved) return 'VIN đã hoàn tất chiến dịch triệu hồi này — không tạo phiếu 0đ trùng.';
    return null;
  }
  if (input.warrantyState !== 'ACTIVE') {
    if (!input.canOverride) {
      return 'Xe quá hạn bảo hành hoặc vượt số km — chặn tạo phiếu 0đ. Chỉ quản lý được duyệt ghi đè điều kiện bảo hành.';
    }
    if (!input.overrideChecked) return 'Cần quản lý đánh dấu duyệt ghi đè điều kiện bảo hành trước khi tạo phiếu 0đ.';
    if (!input.overrideReason.trim()) return 'Cần ghi lý do quản lý duyệt ghi đè điều kiện bảo hành.';
  }
  if (input.overrideChecked && !input.canOverride) return 'Chỉ quản lý mới được ghi đè điều kiện bảo hành.';
  return null;
}

export function evaluateWarrantyPolicy(
  vehicle?: (Pick<StaffVehicleProfile, 'warrantyEndDate' | 'warrantyKmLimit' | 'currentMileage'> & {
    warrantyPolicy?: StaffVehicleProfile['warrantyPolicy'];
  }) | null,
): WarrantyPolicy {
  const summary = vehicle?.warrantyPolicy ?? null;
  const endDate = summary?.endDate ?? vehicle?.warrantyEndDate ?? null;
  const rawKmLimit = summary?.kmLimit ?? vehicle?.warrantyKmLimit;
  const kmLimit =
    rawKmLimit != null && Number.isFinite(Number(rawKmLimit)) ? Number(rawKmLimit) : null;
  const rawMileage = summary?.currentMileage ?? vehicle?.currentMileage;
  const currentMileage =
    rawMileage != null && Number.isFinite(Number(rawMileage)) ? Number(rawMileage) : null;
  const kmRemaining =
    summary?.kmRemaining != null && Number.isFinite(Number(summary.kmRemaining))
      ? Number(summary.kmRemaining)
      : kmLimit != null && currentMileage != null
        ? kmLimit - currentMileage
        : null;

  if (summary) {
    if (summary.eligible) {
      return { state: 'ACTIVE', endDate, kmLimit, currentMileage, kmRemaining, reasons: [] };
    }
    const reasonCode = (summary.reason ?? '').toUpperCase();
    const state: WarrantyPolicyState =
      reasonCode === 'WARRANTY_NOT_CONFIGURED' || reasonCode === 'CURRENT_MILEAGE_UNAVAILABLE'
        ? 'UNKNOWN'
        : 'EXPIRED';
    const reasons: string[] = [];
    const mapped = WARRANTY_REASON_MESSAGE[reasonCode];
    if (mapped) reasons.push(mapped);
    if (kmRemaining != null && kmRemaining < 0) {
      reasons.push(`Số km hiện tại vượt hạn mức ${Math.abs(kmRemaining).toLocaleString('vi-VN')} km.`);
    }
    if (reasons.length === 0) reasons.push('Xe không đủ điều kiện bảo hành theo chính sách hãng.');
    return { state, endDate, kmLimit, currentMileage, kmRemaining, reasons };
  }

  if (!endDate) {
    return {
      state: 'UNKNOWN',
      endDate: null,
      kmLimit,
      currentMileage,
      kmRemaining,
      reasons: ['Hồ sơ xe chưa có ngày hết hạn bảo hành — cần đối chiếu giấy tờ/hãng trước khi kết luận.'],
    };
  }

  const end = endOfDayTime(endDate);
  if (Number.isNaN(end)) {
    return {
      state: 'UNKNOWN',
      endDate,
      kmLimit,
      currentMileage,
      kmRemaining,
      reasons: ['Ngày hết hạn bảo hành không hợp lệ.'],
    };
  }

  const reasons: string[] = [];
  if (Date.now() > end) reasons.push(`Đã quá hạn bảo hành (${endDate}).`);
  if (kmRemaining != null && kmRemaining < 0) {
    reasons.push(`Số km hiện tại vượt hạn mức ${Math.abs(kmRemaining).toLocaleString('vi-VN')} km.`);
  }

  return {
    state: reasons.length > 0 ? 'EXPIRED' : 'ACTIVE',
    endDate,
    kmLimit,
    currentMileage,
    kmRemaining,
    reasons,
  };
}

/** Claim còn mở để tái sử dụng thay vì tạo trùng cho cùng VIN. */
export function findOpenWarrantyClaim(claims: StaffWarrantyClaim[]): StaffWarrantyClaim | null {
  return (
    claims.find((claim) => !CLOSED_CLAIM_STATUSES.has((claim.status ?? '').toUpperCase())) ?? null
  );
}

/**
 * Gợi ý nhánh xác minh theo loại dịch vụ và chính sách tìm được.
 * Trả rỗng khi không có chiến dịch lẫn ngày bảo hành để cố vấn bổ sung hồ sơ.
 */
export function suggestVerifyBranch(
  serviceType: string,
  campaigns: StaffRecallCampaign[],
  warranty: WarrantyPolicy,
): VerifyBranch | '' {
  if (serviceType === 'RECALL' || serviceType === 'RECALL_SERVICE') {
    return campaigns.length > 0 ? 'RECALL' : '';
  }
  if (serviceType === 'WARRANTY_CLAIM') {
    if (warranty.state !== 'UNKNOWN') return 'WARRANTY';
    return campaigns.length > 0 ? 'RECALL' : '';
  }
  if (campaigns.length > 0) return 'RECALL';
  if (warranty.state !== 'UNKNOWN') return 'WARRANTY';
  return '';
}
