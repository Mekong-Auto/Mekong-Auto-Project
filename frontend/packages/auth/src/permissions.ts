export type Permission =
  | 'LEAD_VIEW'
  | 'LEAD_CREATE'
  | 'LEAD_UPDATE'
  | 'QUOTE_CREATE'
  | 'QUOTE_APPROVE'
  | 'VIN_VIEW'
  | 'VIN_HOLD'
  | 'JOB_CARD_VIEW'
  | 'JOB_CARD_UPDATE'
  | 'JOB_CARD_ASSIGN'
  | 'QC_APPROVE'
  | 'APPOINTMENT_VIEW'
  | 'APPOINTMENT_MANAGE'
  | 'MAINTENANCE_VIEW'
  | 'HANDOVER_MANAGE'
  | 'WARRANTY_VIEW'
  | 'WARRANTY_MANAGE'
  | 'RECALL_VIEW'
  | 'PARTS_VIEW'
  | 'PARTS_ISSUE'
  | 'BACKORDER_CREATE'
  | 'PDI_UPDATE'
  | 'PAYMENT_CONFIRM'
  | 'PAYMENT_SETTLE'
  | 'REPORT_VIEW'
  | 'USER_MANAGE'
  | 'WARRANTY_CLAIM_MANAGE'
  | 'RECALL_MANAGE';

/** Quyền chỉ đọc — dùng cho quản lý khi cần xem mọi phân hệ vận hành. */
const VIEW_ALL: Permission[] = ['LEAD_VIEW', 'VIN_VIEW', 'JOB_CARD_VIEW', 'PARTS_VIEW', 'REPORT_VIEW'];

export const permissionsByRole: Record<string, Permission[]> = {
  CUSTOMER: [],
  CAR_SALES_STAFF: ['LEAD_VIEW', 'LEAD_CREATE', 'LEAD_UPDATE', 'QUOTE_CREATE', 'VIN_VIEW', 'VIN_HOLD'],
  SALES_MANAGER: [
    'LEAD_VIEW',
    'LEAD_CREATE',
    'LEAD_UPDATE',
    'QUOTE_CREATE',
    'QUOTE_APPROVE',
    'VIN_VIEW',
    'VIN_HOLD',
    'REPORT_VIEW',
  ],
  SERVICE_ADVISOR: [
    'JOB_CARD_VIEW',
    'JOB_CARD_UPDATE',
    'QUOTE_CREATE',
    'VIN_VIEW',
    'APPOINTMENT_VIEW',
    'APPOINTMENT_MANAGE',
    'MAINTENANCE_VIEW',
    'HANDOVER_MANAGE',
    'WARRANTY_VIEW',
    'WARRANTY_CLAIM_MANAGE',
  ],
  FOREMAN_QC: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE', 'JOB_CARD_ASSIGN', 'QC_APPROVE', 'REPORT_VIEW', 'APPOINTMENT_VIEW'],
  TECHNICIAN: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE'],
  WARRANTY_SPECIALIST: [
    'JOB_CARD_VIEW',
    'VIN_VIEW',
    'WARRANTY_VIEW',
    'WARRANTY_MANAGE',
    'WARRANTY_CLAIM_MANAGE',
    'RECALL_VIEW',
    'RECALL_MANAGE',
  ],
  WAREHOUSE_STAFF: ['PARTS_VIEW', 'PARTS_ISSUE', 'BACKORDER_CREATE', 'VIN_VIEW'],
  VEHICLE_WAREHOUSE: ['VIN_VIEW', 'PDI_UPDATE'],
  FINANCE_CASHIER: ['PAYMENT_CONFIRM', 'PAYMENT_SETTLE', 'JOB_CARD_VIEW', 'VIN_HOLD'],
  SYSTEM_ADMIN: ['USER_MANAGE', 'REPORT_VIEW', 'WARRANTY_VIEW'],
  GENERAL_MANAGER: [...VIEW_ALL, 'QUOTE_APPROVE', 'VIN_HOLD', 'WARRANTY_VIEW'],
};

export function permissionsForRoles(roles: string[]): Permission[] {
  const granted = new Set<Permission>();
  for (const role of roles) {
    for (const permission of permissionsByRole[role] ?? []) granted.add(permission);
  }
  return [...granted];
}

export function hasPermission(roles: string[], permission: Permission): boolean {
  return permissionsForRoles(roles).includes(permission);
}
