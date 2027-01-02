import type { LucideIcon } from 'lucide-react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  BadgeCheck,
  BarChart3,
  Boxes,
  CalendarCheck,
  CarFront,
  ClipboardList,
  Factory,
  FileCheck2,
  FileText,
  Gauge,
  Handshake,
  History,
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
  /** Ẩn mục này khỏi các vai trò được liệt kê (dùng khi có nhóm menu riêng cho vai trò đó). */
  excludeRoles?: string[];
  hint?: string;
  showSalesApprovalCount?: boolean;
  /** Các route con vẫn thuộc mục menu này (ví dụ trang hồ sơ mở từ trong trang chính). */
  activePaths?: string[];
}

export interface NavGroup {
  id: string;
  label: string;
  icon?: LucideIcon;
  collapsible?: boolean;
  /** Chỉ hiển thị cả nhóm cho các vai trò này; bỏ trống = mọi vai trò. */
  roles?: string[];
  items: NavItem[];
}

export const SERVICE_QUOTATION_ROLES = ['SERVICE_ADVISOR', 'FOREMAN_QC'];
const CASHIER_ROLE = 'FINANCE_CASHIER';
export const SALES_CASHIER_PATH = '/staff/finance/sales';

export function salesCashierKind(search: string) {
  const kind = new URLSearchParams(search).get('kind');
  return kind === 'payment' || kind === 'registration-collect' || kind === 'registration-spent' ? kind : 'deposit';
}

export function isNavItemActive(item: NavItem, pathname: string, search: string) {
  const [path, query] = item.path.split('?');
  if (path === SALES_CASHIER_PATH && query) {
    return pathname === path && salesCashierKind(search) === salesCashierKind(query);
  }
  return pathname === path || (path !== '/staff' && pathname.startsWith(`${path}/`))
    || Boolean(item.activePaths?.includes(pathname));
}

export const NAV: NavGroup[] = [
  {
    id: 'overview',
    label: 'Tổng quan',
    items: [{ id: 'dashboard', label: 'Bảng điều khiển', path: '/staff', icon: LayoutDashboard }],
  },
  {
    id: 'technician',
    label: 'Kỹ thuật viên',
    icon: Wrench,
    roles: ['TECHNICIAN'],
    items: [
      {
        id: 'tasks',
        label: 'Việc của tôi',
        path: '/staff/service/tasks',
        icon: Wrench,
        permission: 'JOB_CARD_UPDATE',
      },
      {
        id: 'job-cards',
        label: 'Lệnh sửa chữa',
        path: '/staff/service/job-cards',
        icon: ClipboardList,
        permission: 'JOB_CARD_VIEW',
      },
    ],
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
      { id: 'vin-holds', label: 'Giữ VIN', path: '/staff/sales/vin-holds', icon: CarFront, permission: 'VIN_HOLD', excludeRoles: [CASHIER_ROLE] },
      {
        id: 'contracts',
        label: 'Hợp đồng mua bán',
        path: '/staff/sales/contracts',
        icon: FileCheck2,
        roles: ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER', 'FINANCE_CASHIER'],
        excludeRoles: [CASHIER_ROLE],
      },
      {
        id: 'sales-vehicle-handovers',
        label: 'Bàn giao xe',
        path: '/staff/sales/vehicle-handovers',
        icon: Handshake,
        roles: ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'],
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
      {
        id: 'job-cards',
        label: 'Lệnh sửa chữa',
        path: '/staff/service/job-cards',
        icon: ClipboardList,
        permission: 'JOB_CARD_VIEW',
        excludeRoles: ['TECHNICIAN', CASHIER_ROLE],
      },
      { id: 'quotations', label: 'Báo giá dịch vụ', path: '/staff/service/quotations', icon: FileText, roles: SERVICE_QUOTATION_ROLES },
      { id: 'maintenance', label: 'Bảo dưỡng mốc km', path: '/staff/service/maintenance', icon: Gauge, permission: 'MAINTENANCE_VIEW' },
      {
        id: 'kanban',
        label: 'Điều phối 25 khoang',
        path: '/staff/service/kanban',
        icon: LayoutGrid,
        permission: 'JOB_CARD_VIEW',
        excludeRoles: ['TECHNICIAN', CASHIER_ROLE],
      },
      {
        id: 'tasks',
        label: 'Việc của tôi',
        path: '/staff/service/tasks',
        icon: Wrench,
        permission: 'JOB_CARD_UPDATE',
        excludeRoles: ['TECHNICIAN'],
      },
      { id: 'qc', label: 'Kiểm định QC', path: '/staff/service/qc', icon: ShieldCheck, permission: 'QC_APPROVE' },
      { id: 'handover', label: 'Quyết toán & giao xe', path: '/staff/service/handover', icon: Handshake, permission: 'HANDOVER_MANAGE' },
      {
        id: 'warranty',
        label: 'Bảo hành & Triệu hồi',
        path: '/staff/service/warranty',
        icon: BadgeCheck,
        roles: ['WARRANTY_SPECIALIST', 'SERVICE_ADVISOR', 'SYSTEM_ADMIN', 'GENERAL_MANAGER'],
        activePaths: ['/staff/service/warranty-claims'],
      },
      {
        id: 'sales-delivery-sync',
        label: 'Đồng bộ giao xe',
        path: '/staff/service/sales-delivery-sync',
        icon: ArrowLeftRight,
        roles: ['SERVICE_ADVISOR', 'FOREMAN_QC', 'SERVICE_MANAGER', 'ADMIN', 'SYSTEM_ADMIN', 'GENERAL_MANAGER', 'MANAGER', 'GM'],
      },
      {
        id: 'pre-delivery-accessories',
        label: 'Phụ kiện trước giao xe',
        path: '/staff/service/pre-delivery-accessories',
        icon: PackageCheck,
        roles: [
          'CAR_SALES_STAFF',
          'SALES_MANAGER',
          'SERVICE_ADVISOR',
          'FOREMAN_QC',
          'ADMIN',
          'SYSTEM_ADMIN',
          'GENERAL_MANAGER',
          'MANAGER',
          'GM',
          'SERVICE_MANAGER',
        ],
      },
      {
        id: 'workshop-analytics',
        label: 'Báo cáo & SLA xưởng',
        path: '/staff/service/analytics',
        icon: BarChart3,
        roles: [
          'SERVICE_ADVISOR',
          'FOREMAN_QC',
          'WARRANTY_SPECIALIST',
          'SERVICE_MANAGER',
          'GENERAL_MANAGER',
          'ADMIN',
          'SYSTEM_ADMIN',
          'MANAGER',
          'GM',
        ],
      },
      {
        id: 'vehicle-lifecycle',
        label: 'Hồ sơ VIN 360°',
        path: '/staff/service/vehicle-lifecycle',
        icon: History,
        roles: [
          'SERVICE_ADVISOR',
          'FOREMAN_QC',
          'WARRANTY_SPECIALIST',
          'SERVICE_MANAGER',
          'GENERAL_MANAGER',
          'ADMIN',
          'SYSTEM_ADMIN',
          'MANAGER',
          'GM',
        ],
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
      { id: 'parts-revenue', label: 'Tổng doanh thu phụ tùng', path: '/staff/parts/revenue', icon: BarChart3, permission: 'PARTS_VIEW', roles: ['WAREHOUSE_STAFF'] },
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
    items: [
      { id: 'cashier-deposit', label: 'Thu cọc giữ VIN', path: `${SALES_CASHIER_PATH}?kind=deposit`, icon: Wallet },
      { id: 'cashier-payment', label: 'Thu tiền hợp đồng', path: `${SALES_CASHIER_PATH}?kind=payment`, icon: FileCheck2 },
      { id: 'cashier-registration-collect', label: 'Thu hộ đăng ký', path: `${SALES_CASHIER_PATH}?kind=registration-collect`, icon: ArrowDownToLine },
      { id: 'cashier-registration-spent', label: 'Chi thực tế đăng ký', path: `${SALES_CASHIER_PATH}?kind=registration-spent`, icon: ClipboardList },
      { id: 'cashier', label: 'Quyết toán dịch vụ', path: '/staff/finance/service-queue', icon: Handshake },
    ].map((item): NavItem => ({ ...item, permission: 'PAYMENT_CONFIRM', roles: [CASHIER_ROLE] })),
  },
  {
    id: 'management',
    label: 'Quản lý',
    items: [
      {
        id: 'approvals',
        showSalesApprovalCount: true,
        label: 'Hàng chờ duyệt',
        path: '/staff/sales/approvals',
        icon: BadgeCheck,
        permission: 'QUOTE_APPROVE',
        roles: ['SALES_MANAGER'],
      },
      { id: 'reports', label: 'Báo cáo 3S', path: '/staff/reports', icon: BarChart3, permission: 'REPORT_VIEW' },
      { id: 'staff-sales-reports', label: 'Báo cáo theo nhân viên', path: '/staff/sales/reports', icon: BarChart3,
        permission: 'REPORT_VIEW', roles: ['SALES_MANAGER', 'GENERAL_MANAGER'] },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV.flatMap((group) => group.items);
