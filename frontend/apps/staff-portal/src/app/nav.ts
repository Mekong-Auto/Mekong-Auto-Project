import type { LucideIcon } from 'lucide-react';
import {
  BadgeCheck,
  BarChart3,
  Boxes,
  CalendarCheck,
  CarFront,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LayoutGrid,
  PackageCheck,
  ScanLine,
  ShieldCheck,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { Permission } from '@mekong/auth';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  permission?: Permission;
  roles?: string[];
  hint?: string;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    id: 'overview',
    label: 'Tổng quan',
    items: [{ id: 'dashboard', label: 'Bảng điều khiển', path: '/staff', icon: LayoutDashboard }],
  },
  {
    id: 'sales',
    label: 'Kinh doanh',
    items: [
      {
        id: 'leads',
        label: 'Khách tiềm năng',
        path: '/staff/sales/leads',
        icon: Users,
        permission: 'LEAD_VIEW',
        roles: ['CAR_SALES_STAFF'],
      },
      {
        id: 'customers',
        label: 'Hồ sơ khách hàng',
        path: '/staff/sales/customers',
        icon: Users,
        permission: 'LEAD_VIEW',
        roles: ['CAR_SALES_STAFF', 'SALES_MANAGER'],
      },
      { id: 'test-drives', label: 'Lịch lái thử', path: '/staff/sales/test-drives', icon: CalendarCheck, permission: 'LEAD_VIEW' },
      { id: 'quotes', label: 'Báo giá', path: '/staff/sales/quotes', icon: FileText, permission: 'QUOTE_CREATE' },
      { id: 'vin-holds', label: 'Giữ VIN', path: '/staff/sales/vin-holds', icon: CarFront, permission: 'VIN_HOLD' },
    ],
  },
  {
    id: 'service',
    label: 'Xưởng dịch vụ',
    items: [
      { id: 'kanban', label: 'Điều phối 25 khoang', path: '/staff/service/kanban', icon: LayoutGrid, permission: 'JOB_CARD_VIEW' },
      { id: 'job-cards', label: 'Lệnh sửa chữa', path: '/staff/service/job-cards', icon: ClipboardList, permission: 'JOB_CARD_VIEW' },
      { id: 'tasks', label: 'Việc của tôi', path: '/staff/service/tasks', icon: Wrench, permission: 'JOB_CARD_UPDATE' },
      { id: 'reception', label: 'Tiếp nhận xe', path: '/staff/service/reception', icon: ScanLine, permission: 'JOB_CARD_UPDATE' },
      { id: 'qc', label: 'Kiểm định QC', path: '/staff/service/qc', icon: ShieldCheck, permission: 'QC_APPROVE' },
    ],
  },
  {
    id: 'warehouse',
    label: 'Kho & phụ tùng',
    items: [
      { id: 'inventory', label: 'Tồn kho phụ tùng', path: '/staff/parts/inventory', icon: Boxes, permission: 'PARTS_VIEW' },
      { id: 'requisitions', label: 'Cấp phát vật tư', path: '/staff/parts/requisitions', icon: PackageCheck, permission: 'PARTS_ISSUE' },
      { id: 'backorders', label: 'Đặt hàng bù', path: '/staff/parts/backorders', icon: Truck, permission: 'BACKORDER_CREATE' },
      { id: 'vehicles', label: 'Kho xe & PDI', path: '/staff/vehicle/vins', icon: CarFront, permission: 'VIN_VIEW' },
    ],
  },
  {
    id: 'finance',
    label: 'Tài chính',
    items: [{ id: 'cashier', label: 'Thu quỹ & quyết toán', path: '/staff/finance/queue', icon: Wallet, permission: 'PAYMENT_CONFIRM' }],
  },
  {
    id: 'management',
    label: 'Quản lý',
    items: [
      {
        id: 'lead-management',
        label: 'Quản lý khách tiềm năng',
        path: '/staff/sales/lead-management',
        icon: Users,
        permission: 'LEAD_VIEW',
        roles: ['SALES_MANAGER'],
      },
      { id: 'approvals', label: 'Hàng chờ duyệt', path: '/staff/sales/approvals', icon: BadgeCheck, permission: 'QUOTE_APPROVE' },
      {
        id: 'sales-reports',
        label: 'Báo cáo của tôi',
        path: '/staff/sales/reports',
        icon: BarChart3,
        permission: 'LEAD_VIEW',
        roles: ['CAR_SALES_STAFF'],
      },
      { id: 'reports', label: 'Báo cáo 3S', path: '/staff/reports', icon: BarChart3, permission: 'REPORT_VIEW' },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV.flatMap((group) => group.items);
