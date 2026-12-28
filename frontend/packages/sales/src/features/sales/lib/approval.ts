/**
 * Quy tắc duyệt chiết khấu của đại lý (mô phỏng tham số hệ thống).
 * - ≤ 2%: tư vấn tự quyết
 * - ≤ 5%: trưởng phòng duyệt
 * - > 5%: giám đốc duyệt
 */
export const MANAGER_LIMIT = 0.02;
export const GM_LIMIT = 0.05;

export function discountRate(price: number, discount: number): number {
  if (price <= 0) return 0;
  return discount / price;
}

export function requiresApproval(price: number, discount: number): boolean {
  return discountRate(price, discount) > MANAGER_LIMIT;
}

export function requiresGmApproval(price: number, discount: number): boolean {
  return discountRate(price, discount) > GM_LIMIT;
}

export function approvalTier(price: number, discount: number): 'SALE' | 'MANAGER' | 'GM' {
  const rate = discountRate(price, discount);
  if (rate > GM_LIMIT) return 'GM';
  if (rate > MANAGER_LIMIT) return 'MANAGER';
  return 'SALE';
}
