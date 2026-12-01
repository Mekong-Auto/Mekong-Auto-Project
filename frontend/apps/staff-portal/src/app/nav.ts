import type { LucideIcon } from 'lucide-react';
import {
  BadgeCheck,
  BarChart3,
  Boxes,
  CalendarCheck,
  CarFront,
  ClipboardList,
  FileText,
  Gauge,
  Handshake,
  LayoutDashboard,
  LayoutGrid,
  Megaphone,
  PackageCheck,
  ScanLine,
  ShieldAlert,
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
      { id: 'leads', label: 'Khách tiềm năng', path: '/staff/sales/leads', icon: Users, permission: 'LEAD_VIEW' },
      { id: 'test-drives', label: 'Lịch lái thử', path: '/staff/sales/test-drives', icon: CalendarCheck, permission: 'LEAD_VIEW' },
      { id: 'quotes', label: 'Báo giá', path: '/staff/sales/quotes', icon: FileText, permission: 'QUOTE_CREATE' },
      { id: 'vin-holds', label: 'Giữ VIN', path: '/staff/sales/vin-holds', icon: CarFront, permission: 'VIN_HOLD' },
    ],
  },
  {
    id: 'service',
    label: 'Xưởng dịch vụ',
    items: [
      { id: 'appointments', label: 'Lịch hẹn', path: '/staff/service/appointments', icon: CalendarCheck, permission: 'APPOINTMENT_VIEW' },
      { id: 'reception', label: 'Tiếp nhận xe', path: '/staff/service/reception', icon: ScanLine, permission: 'JOB_CARD_UPDATE' },
      { id: 'job-cards', label: 'Lệnh sửa chữa', path: '/staff/service/job-cards', icon: ClipboardList, permission: 'JOB_CARD_VIEW' },
      { id: 'quotations', label: 'Báo giá dịch vụ', path: '/staff/service/quotations', icon: FileText, permission: 'QUOTE_CREATE' },
      { id: 'maintenance', label: 'Bảo dưỡng mốc km', path: '/staff/service/maintenance', icon: Gauge, permission: 'MAINTENANCE_VIEW' },
      { id: 'kanban', label: 'Điều phối 25 khoang', path: '/staff/service/kanban', icon: LayoutGrid, permission: 'JOB_CARD_VIEW' },
      { id: 'tasks', label: 'Việc của tôi', path: '/staff/service/tasks', icon: Wrench, permission: 'JOB_CARD_UPDATE' },
      { id: 'qc', label: 'Kiểm định QC', path: '/staff/service/qc', icon: ShieldCheck, permission: 'QC_APPROVE' },
      { id: 'handover', label: 'Quyết toán & giao xe', path: '/staff/service/handover', icon: Handshake, permission: 'HANDOVER_MANAGE' },
    ],
  },
  {
    id: 'warranty',
    label: 'Bảo hành & triệu hồi',
    items: [
      { id: 'warranty-claims', label: 'Hồ sơ bảo hành', path: '/staff/service/warranty-claims', icon: ShieldAlert, permission: 'WARRANTY_VIEW' },
      { id: 'recalls', label: 'Chiến dịch triệu hồi', path: '/staff/service/recalls', icon: Megaphone, permission: 'RECALL_VIEW' },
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
      { id: 'approvals', label: 'Hàng chờ duyệt', path: '/staff/sales/approvals', icon: BadgeCheck, permission: 'QUOTE_APPROVE' },
      { id: 'reports', label: 'Báo cáo 3S', path: '/staff/reports', icon: BarChart3, permission: 'REPORT_VIEW' },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV.flatMap((group) => group.items);
