import type { StaffJobTask, StaffRecallCampaign, StaffVehicleProfile, StaffWarrantyClaim } from '@mekong/api-client';

/**
 * Chính sách bảo hành / triệu hồi dùng chung cho Reception, Job Card và Handover.
 *
 * BE chưa có `billing_party` trên hạng mục nên FE đánh dấu dòng 0đ bằng tiền tố tên
 * hoặc `taskType = RECALL`; khi BE bổ sung cột thật, chỉ cần đổi các helper nhận diện.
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

export function isRecallTask(task: Pick<StaffJobTask, 'taskType'>): boolean {
  return (task.taskType ?? '').toUpperCase() === 'RECALL';
}

export function isWarrantyTask(task: Pick<StaffJobTask, 'taskName' | 'notes'>): boolean {
  return task.taskName.trim().toUpperCase().startsWith(WARRANTY_TASK_PREFIX)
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
    return (b.issuedAt ?? b.createdAt).localeCompare(a.issuedAt ?? a.createdAt);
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

/** Đọc chính sách bảo hành từ hồ sơ xe; chỉ kết luận khi có ngày hết hạn. */
export function evaluateWarrantyPolicy(
  vehicle?: Pick<StaffVehicleProfile, 'warrantyEndDate' | 'warrantyKmLimit' | 'currentMileage'> | null,
): WarrantyPolicy {
  const endDate = vehicle?.warrantyEndDate ?? null;
  const kmLimit =
    vehicle?.warrantyKmLimit != null && Number.isFinite(Number(vehicle.warrantyKmLimit))
      ? Number(vehicle.warrantyKmLimit)
      : null;
  const currentMileage =
    vehicle?.currentMileage != null && Number.isFinite(Number(vehicle.currentMileage))
      ? Number(vehicle.currentMileage)
      : null;
  const kmRemaining = kmLimit != null && currentMileage != null ? kmLimit - currentMileage : null;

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
