/** Chuẩn hoá mã vai trò: bỏ tiền tố `ROLE_` và viết hoa. */
export function normalizeStaffRole(role: string): string {
  return role.replace(/^ROLE_/i, '').toUpperCase();
}

export function hasStaffRole(roles: string[] | null | undefined, role: string): boolean {
  const target = normalizeStaffRole(role);
  return (roles ?? []).some((item) => normalizeStaffRole(item) === target);
}

export function isTechnicianRole(roles: string[] | null | undefined): boolean {
  return hasStaffRole(roles, 'TECHNICIAN');
}
