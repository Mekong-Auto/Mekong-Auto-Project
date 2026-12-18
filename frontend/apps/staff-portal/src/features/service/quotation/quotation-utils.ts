import type { StaffQuotation, StaffQuotationPart } from '@mekong/api-client';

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
      }));
  } catch {
    return [];
  }
}

export function partsTotal(parts: StaffQuotationPart[]): number {
  return parts.reduce((sum, part) => sum + part.quantity * part.unitPrice, 0);
}

export function laborOfTasks(tasks: { standardLaborHours: number; hourlyRate: number }[]): number {
  return tasks.reduce((sum, task) => sum + task.standardLaborHours * task.hourlyRate, 0);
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
  WARRANTY_CLAIM: 'Bảo hành',
};

export function quotationPartsOf(quotation: StaffQuotation): StaffQuotationPart[] {
  return parseQuotationParts(quotation.partsItems);
}
