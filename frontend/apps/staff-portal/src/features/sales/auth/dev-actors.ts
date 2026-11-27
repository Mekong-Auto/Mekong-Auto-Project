import type { SalesDevRole } from './sales-auth-contract';

export interface SalesDevActorPreset {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly role: SalesDevRole;
  readonly label: string;
}

export const SALES_DEV_ACTORS: readonly SalesDevActorPreset[] = [
  {
    id: '11111111-1111-4111-8111-111111111104',
    username: 'sales.staff01',
    displayName: 'Nguyễn Minh Tư Vấn 1',
    role: 'CAR_SALES_STAFF',
    label: 'Staff 01 (CAR_SALES_STAFF)',
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    username: 'sales.staff02',
    displayName: 'Lê Hoàng Tư Vấn 2',
    role: 'CAR_SALES_STAFF',
    label: 'Staff 02 (CAR_SALES_STAFF)',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    username: 'sales.manager',
    displayName: 'Trần Quốc Quản Lý',
    role: 'SALES_MANAGER',
    label: 'Sales Manager (SALES_MANAGER)',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    username: 'gm.director',
    displayName: 'Võ Đại Lý',
    role: 'GENERAL_MANAGER',
    label: 'General Manager (GENERAL_MANAGER)',
  },
  {
    id: '11111111-1111-4111-8111-111111111110',
    username: 'finance.cashier',
    displayName: 'Phạm Thị Thu Quỹ',
    role: 'FINANCE_CASHIER',
    label: 'Finance Cashier (FINANCE_CASHIER)',
  },
  {
    id: '11111111-1111-4111-8111-111111111101',
    username: 'admin.system',
    displayName: 'Đặng Hệ Thống',
    role: 'SYSTEM_ADMIN',
    label: 'System Admin (SYSTEM_ADMIN · Không có quyền Customers)',
  },
];
