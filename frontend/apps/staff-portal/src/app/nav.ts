import type { LucideIcon } from 'lucide-react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  BadgeCheck,
  BarChart3,
  Boxes,
  CalendarCheck,
  CarFront,
  ClipboardCheck,
  ClipboardList,
  Factory,
  FileCheck2,
  FileText,
  Gauge,
  Handshake,
  Landmark,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Package,
  PackageCheck,
  PackageSearch,
  ScanLine,
  ShieldCheck,
  ShoppingCart,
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
  icon?: LucideIcon;
  collapsible?: boolean;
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
        roles: ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'],
      },
      {
        id: 'customers',
        label: 'Hồ sơ khách hàng',
        path: '/staff/sales/customers',
        icon: Users,
        permission: 'LEAD_VIEW',
        roles: ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'],
      },
      { id: 'test-drives', label: 'Lịch lái thử', path: '/staff/sales/test-drives', icon: CalendarCheck, permission: 'LEAD_VIEW' },
      {
        id: 'quotes',
        label: 'Báo giá',
        path: '/staff/sales/quotes',
        icon: FileText,
        permission: 'LEAD_VIEW',
        roles: ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'],
      },
      { id: 'vin-holds', label: 'Giữ VIN', path: '/staff/sales/vin-holds', icon: CarFront, permission: 'VIN_HOLD' },
      {
        id: 'contracts',
        label: 'Hợp đồng mua bán',
        path: '/staff/sales/contracts',
        icon: FileCheck2,
        roles: ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'],
      },
      {
        id: 'sales-payments',
        label: 'Đặt cọc & thanh toán',
        path: '/staff/sales/payments',
        icon: Wallet,
        roles: ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER', 'FINANCE_CASHIER'],
      },
      {
        id: 'financing',
        label: 'Hồ sơ trả góp',
        path: '/staff/sales/financing',
        icon: Landmark,
        roles: ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER', 'FINANCE_CASHIER'],
      },
      {
        id: 'vehicle-registration',
        label: 'Đăng ký xe hộ',
        path: '/staff/sales/vehicle-registration',
        icon: CarFront,
        roles: ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'],
      },
    ],
  },
  {
    id: 'delivery',
    label: 'Giao xe',
    items: [
      {
        id: 'pdi-tracking',
        label: 'Theo dõi PDI',
        path: '/staff/vehicle/pdi',
        icon: ClipboardCheck,
        roles: ['VEHICLE_WAREHOUSE', 'CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'],
      },
      {
        id: 'handover',
        label: 'Bàn giao xe',
        path: '/staff/service/handover',
        icon: Handshake,
        roles: [
          'VEHICLE_WAREHOUSE',
          'CAR_SALES_STAFF',
          'SALES_MANAGER',
          'SERVICE_ADVISOR',
          'GENERAL_MANAGER',
          'FINANCE_CASHIER',
        ],
      },
    ],
  },
  {
    id: 'personal',
    label: 'Cá nhân',
    items: [
      {
        id: 'sales-reports',
        label: 'Báo cáo của tôi',
        path: '/staff/sales/reports',
        icon: BarChart3,
        permission: 'LEAD_VIEW',
        roles: ['CAR_SALES_STAFF'],
      },
    ],
  },
  {
    id: 'service',
    label: 'Xưởng dịch vụ',
    items: [
      { id: 'appointments', label: 'Lịch hẹn', path: '/staff/service/appointments', icon: CalendarCheck, permission: 'APPOINTMENT_VIEW' },
      { id: 'reception', label: 'Tiếp nhận xe', path: '/staff/service/reception', icon: ScanLine, permission: 'APPOINTMENT_MANAGE' },
      { id: 'job-cards', label: 'Lệnh sửa chữa', path: '/staff/service/job-cards', icon: ClipboardList, permission: 'JOB_CARD_VIEW' },
      { id: 'quotations', label: 'Báo giá dịch vụ', path: '/staff/service/quotations', icon: FileText, permission: 'QUOTE_CREATE' },
      { id: 'maintenance', label: 'Bảo dưỡng mốc km', path: '/staff/service/maintenance', icon: Gauge, permission: 'MAINTENANCE_VIEW' },
      { id: 'kanban', label: 'Điều phối 25 khoang', path: '/staff/service/kanban', icon: LayoutGrid, permission: 'JOB_CARD_VIEW' },
      { id: 'tasks', label: 'Việc của tôi', path: '/staff/service/tasks', icon: Wrench, permission: 'JOB_CARD_UPDATE' },
      { id: 'qc', label: 'Kiểm định QC', path: '/staff/service/qc', icon: ShieldCheck, permission: 'QC_APPROVE' },
      { id: 'handover', label: 'Quyết toán & giao xe', path: '/staff/service/handover', icon: Handshake, permission: 'HANDOVER_MANAGE' },
      {
        id: 'warranty',
        label: 'Bảo hành & Triệu hồi',
        path: '/staff/service/warranty',
        icon: BadgeCheck,
        roles: ['WARRANTY_SPECIALIST', 'SERVICE_ADVISOR', 'SYSTEM_ADMIN', 'GENERAL_MANAGER'],
      },
    ],
  },
  {
    id: 'parts',
    label: 'Kho phụ tùng',
    icon: Package,
    collapsible: true,
    items: [
      { id: 'parts-catalog', label: 'Danh mục phụ tùng', path: '/staff/parts/catalog', icon: Package, permission: 'PARTS_VIEW' },
      { id: 'inventory', label: 'Quản lý tồn kho', path: '/staff/parts/inventory', icon: Boxes, permission: 'PARTS_VIEW' },
      { id: 'parts-inbound', label: 'Nhập kho', path: '/staff/parts/inbound', icon: ArrowDownToLine, permission: 'PARTS_ISSUE' },
      { id: 'requisitions', label: 'Giữ hàng & xuất kho', path: '/staff/parts/outbound', icon: PackageCheck, permission: 'PARTS_ISSUE' },
      { id: 'purchase-orders', label: 'Đặt hàng hãng OEM', path: '/staff/parts/purchase-orders', icon: Factory, permission: 'BACKORDER_CREATE' },
      { id: 'backorders', label: 'Backorder & Auto-Hold', path: '/staff/parts/backorders', icon: Layers, permission: 'BACKORDER_CREATE' },
      { id: 'substitutes', label: 'Mã phụ tùng thay thế', path: '/staff/parts/substitutes', icon: ArrowLeftRight, permission: 'PARTS_VIEW' },
      { id: 'counter-sales', label: 'Bán phụ tùng tại quầy', path: '/staff/parts/counter-sales', icon: ShoppingCart, permission: 'PARTS_ISSUE' },
      { id: 'parts-appointments', label: 'Lịch hẹn lắp đặt', path: '/staff/parts/appointments', icon: CalendarCheck, permission: 'PARTS_VIEW' },
      { id: 'reorder-suggestions', label: 'Đề xuất đặt hàng', path: '/staff/parts/reorder-suggestions', icon: PackageSearch, permission: 'PARTS_VIEW' },
    ],
  },
  {
    id: 'warehouse',
    label: 'Kho xe & PDI',
    items: [
      {
        id: 'vehicles',
        label: 'Kho xe & PDI',
        path: '/staff/vehicle/vins',
        icon: Truck,
        permission: 'VIN_VIEW',
        roles: ['VEHICLE_WAREHOUSE', 'CAR_SALES_STAFF', 'SALES_MANAGER', 'SERVICE_ADVISOR', 'GENERAL_MANAGER'],
      },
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
