export type Role =
  | 'CUSTOMER'
  | 'CAR_SALES_STAFF'
  | 'SERVICE_ADVISOR'
  | 'WARRANTY_SPECIALIST'
  | 'FOREMAN_QC'
  | 'TECHNICIAN'
  | 'WAREHOUSE_STAFF'
  | 'VEHICLE_WAREHOUSE'
  | 'FINANCE_CASHIER'
  | 'SYSTEM_ADMIN'
  | 'GENERAL_MANAGER'
  | 'SALES_MANAGER';

export type PortalKind = 'customer' | 'staff' | 'admin';

export const ROLE_LABELS: Record<Role, string> = {
  CUSTOMER: 'Khách hàng',
  CAR_SALES_STAFF: 'Tư vấn bán xe',
  SERVICE_ADVISOR: 'Cố vấn dịch vụ',
  WARRANTY_SPECIALIST: 'Chuyên viên bảo hành',
  FOREMAN_QC: 'Quản đốc xưởng / QC',
  TECHNICIAN: 'Kỹ thuật viên',
  WAREHOUSE_STAFF: 'Thủ kho phụ tùng',
  VEHICLE_WAREHOUSE: 'Thủ kho xe (PDI)',
  FINANCE_CASHIER: 'Kế toán / Thủ quỹ',
  SYSTEM_ADMIN: 'Quản trị hệ thống',
  GENERAL_MANAGER: 'Giám đốc đại lý',
  SALES_MANAGER: 'Trưởng phòng kinh doanh',
};

export const ROLE_DEFAULT_ROUTE: Record<Role, string> = {
  CUSTOMER: '/customer/garage',
  CAR_SALES_STAFF: '/staff/sales/leads',
  SERVICE_ADVISOR: '/staff/service/reception',
  WARRANTY_SPECIALIST: '/staff/service/warranty',
  FOREMAN_QC: '/staff/service/kanban',
  TECHNICIAN: '/staff/service/tasks',
  WAREHOUSE_STAFF: '/staff/parts/inventory',
  VEHICLE_WAREHOUSE: '/staff/vehicle/vins',
  FINANCE_CASHIER: '/staff/finance/queue',
  SALES_MANAGER: '/admin/sales-manager',
  GENERAL_MANAGER: '/admin/executive',
  SYSTEM_ADMIN: '/admin/system',
};

export const ROLE_PORTAL: Record<Role, PortalKind> = {
  CUSTOMER: 'customer',
  CAR_SALES_STAFF: 'staff',
  SERVICE_ADVISOR: 'staff',
  WARRANTY_SPECIALIST: 'staff',
  FOREMAN_QC: 'staff',
  TECHNICIAN: 'staff',
  WAREHOUSE_STAFF: 'staff',
  VEHICLE_WAREHOUSE: 'staff',
  FINANCE_CASHIER: 'staff',
  SALES_MANAGER: 'admin',
  GENERAL_MANAGER: 'admin',
  SYSTEM_ADMIN: 'admin',
};

export function normalizeRole(role: string): Role | undefined {
  const clean = role.startsWith('ROLE_') ? role.slice(5) : role;
  return clean in ROLE_DEFAULT_ROUTE ? (clean as Role) : undefined;
}

export function getDefaultRouteForRoles(roles: string[]): string {
  for (const r of roles) {
    const role = normalizeRole(r);
    if (role) return ROLE_DEFAULT_ROUTE[role];
  }
  return '/login';
}

export function getPortalForRoles(roles: string[]): PortalKind {
  for (const r of roles) {
    const role = normalizeRole(r);
    if (role) return ROLE_PORTAL[role];
  }
  return 'customer';
}

export function hasAnyRole(userRoles: string[], allowedRoles: Role[]): boolean {
  const normalizedRoles = new Set(userRoles.map(normalizeRole).filter((role): role is Role => Boolean(role)));
  return allowedRoles.some((role) => normalizedRoles.has(role));
}

export function getRoleLabel(roles: string[]): string {
  for (const r of roles) {
    const role = normalizeRole(r);
    if (role) return ROLE_LABELS[role];
  }
  return 'Người dùng';
}
