import type { StaffJobTask, StaffQuotation, StaffQuotationPart } from '@mekong/api-client';

export const DEFAULT_TAX_RATE_PERCENT = '10';

/** Cột DB `parts_items` là text JSON; BE trả nguyên string nên FE tự parse + bỏ qua dữ liệu hỏng. */
export function parseQuotationParts(partsItems: string | null | undefined): StaffQuotationPart[] {
  if (!partsItems) return [];
  try {
    const parsed: unknown = JSON.parse(partsItems);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is StaffQuotationPart => Boolean(item) && typeof item === 'object')
      .map((item) => ({
        partNumber: String(item.partNumber ?? ''),
        partName: String(item.partName ?? ''),
        quantity: Number(item.quantity ?? 0),
        unitPrice: Number(item.unitPrice ?? 0),
        taskId:
          typeof item.taskId === 'string' && item.taskId.trim()
            ? item.taskId
            : null,
      }));
  } catch {
    return [];
  }
}

export function partsTotal(parts: StaffQuotationPart[]): number {
  return parts.reduce((sum, part) => sum + part.quantity * part.unitPrice, 0);
}

type QuotationTaskLike = Pick<StaffJobTask, 'standardLaborHours' | 'hourlyRate'> &
  Partial<Pick<StaffJobTask, 'billingParty' | 'status' | 'taskType' | 'approvalStatus'>>;

/** Khớp QuotationLineEligibility.isEligibleTask của BE: task CUSTOMER, chưa hủy, không DIAGNOSIS, đã duyệt/không cần duyệt. */
export function isEligibleQuotationTask(task: QuotationTaskLike): boolean {
  return (
    task.billingParty === 'CUSTOMER' &&
    task.status !== 'CANCELLED' &&
    task.taskType !== 'DIAGNOSIS' &&
    (task.approvalStatus === 'APPROVED' || task.approvalStatus === 'NOT_REQUIRED')
  );
}

/** Tiền công BE tính vào báo giá: chỉ các hạng mục đủ điều kiện theo QuotationLineEligibility. */
export function laborOfTasks(tasks: QuotationTaskLike[]): number {
  return tasks
    .filter(isEligibleQuotationTask)
    .reduce((sum, task) => sum + task.standardLaborHours * task.hourlyRate, 0);
}

/**
 * Thuế suất (%) cho ô nhập của FE (BE lưu tỷ lệ thập phân 0..1).
 * Ưu tiên `quotation.taxRate`; bản cũ chưa lưu thì suy ngược trên đủ công + phụ tùng + phí kiểm tra.
 */
export function quotationTaxRatePercent(
  quotation?: Pick<
    StaffQuotation,
    'taxRate' | 'taxAmount' | 'totalLaborCost' | 'totalPartsCost' | 'totalInspectionFee'
  > | null,
): string {
  if (!quotation) return DEFAULT_TAX_RATE_PERCENT;
  if (quotation.taxRate != null && Number.isFinite(quotation.taxRate)) {
    return String(Number((quotation.taxRate * 100).toFixed(2)));
  }
  const base =
    (quotation.totalLaborCost ?? 0) +
    (quotation.totalPartsCost ?? 0) +
    (quotation.totalInspectionFee ?? 0);
  if (base <= 0) return DEFAULT_TAX_RATE_PERCENT;
  return String(Number((((quotation.taxAmount ?? 0) / base) * 100).toFixed(2)));
}

export const FUEL_LABELS: Record<string, string> = {
  FULL: 'Đầy bình',
  THREE_QUARTER: '3/4 bình',
  HALF: '1/2 bình',
  QUARTER: '1/4 bình',
  EMPTY: 'Cạn bình',
};

export const SERVICE_TYPE_LABELS: Record<string, string> = {
  PERIODIC_MAINTENANCE: 'Bảo dưỡng định kỳ',
  GENERAL_REPAIR: 'Sửa chữa chung',
  RECALL: 'Triệu hồi',
  RECALL_SERVICE: 'Triệu hồi',
  BODY_PAINT: 'Đồng sơn',
  INSPECTION_PACKAGE: 'Gói kiểm tra',
  WARRANTY_CLAIM: 'Bảo hành',
};

export function quotationPartsOf(quotation: StaffQuotation): StaffQuotationPart[] {
  return parseQuotationParts(quotation.partsItems);
}
