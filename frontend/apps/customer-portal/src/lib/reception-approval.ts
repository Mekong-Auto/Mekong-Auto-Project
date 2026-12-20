import type { CustomerReception, CustomerReceptionItem } from '../services/bookings';

// Chỉ việc phát sinh có phí mới cần khách duyệt lại. Hạng mục kiểm tra/chẩn đoán
// trong gói (kể cả CUSTOMER_INSPECTION do xưởng tự tạo) đã nằm trong lịch hẹn.
const CUSTOMER_APPROVAL_TYPES = new Set(['REPAIR', 'PARTS', 'OUT_OF_SCOPE', 'OPERATION']);

/** Phiếu có gói bảo dưỡng khách đặt trước — mọi việc ngoài gói đều là phát sinh. */
export function isMaintenancePackageReception(
  reception: Pick<CustomerReception, 'items'>,
): boolean {
  return reception.items.some((item) => item.itemType === 'MAINTENANCE_PACKAGE');
}

export function needsCustomerApproval(
  item: CustomerReceptionItem,
  reception?: Pick<CustomerReception, 'items'>,
): boolean {
  if (item.approvalStatus !== 'PENDING_APPROVAL') return false;
  if (item.itemCode === 'CUSTOMER_INSPECTION') return false;
  if (item.itemType === 'MAINTENANCE_PACKAGE') return false;
  // Gói bảo dưỡng: phần trong gói đã chốt khi đặt lịch, việc ngoài gói — kể cả
  // kiểm tra/chẩn đoán phát sinh — đều phải khách duyệt trước khi xưởng làm.
  if (reception && isMaintenancePackageReception(reception)) return true;
  return CUSTOMER_APPROVAL_TYPES.has(item.itemType);
}

/** Số hạng mục đang chờ khách duyệt trên tất cả phiếu tiếp nhận còn hiệu lực. */
export function pendingApprovalCount(receptions: CustomerReception[] | undefined): number {
  if (!receptions) return 0;
  return receptions
    .filter((reception) => reception.status !== 'CANCELLED')
    .reduce(
      (sum, reception) =>
        sum + reception.items.filter((item) => needsCustomerApproval(item, reception)).length,
      0,
    );
}
