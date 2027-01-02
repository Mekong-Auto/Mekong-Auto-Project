import { BadgeCheck, BarChart3, CalendarCheck, CarFront, FileCheck2, FileText, Handshake, LayoutDashboard, Truck, Users, UserRoundPlus } from 'lucide-react';

export const MANAGER_BASE_PATH = '/admin/sales-manager';

export const MANAGER_NAV = [
  { to: MANAGER_BASE_PATH, label: 'Tổng quan kinh doanh', icon: LayoutDashboard },
  { to: `${MANAGER_BASE_PATH}/leads`, label: 'Quản lý Lead', icon: UserRoundPlus },
  { to: `${MANAGER_BASE_PATH}/customers`, label: 'Hồ sơ khách hàng', icon: Users },
  { to: `${MANAGER_BASE_PATH}/test-drives`, label: 'Lịch lái thử', icon: CalendarCheck },
  { to: `${MANAGER_BASE_PATH}/quotes`, label: 'Báo giá', icon: FileText },
  { to: `${MANAGER_BASE_PATH}/vin-holds`, label: 'Giữ VIN', icon: CarFront },
  { to: `${MANAGER_BASE_PATH}/vehicles`, label: 'Kho xe & PDI', icon: Truck, permission: 'VIN_VIEW' as const },
  { to: `${MANAGER_BASE_PATH}/contracts`, label: 'Hợp đồng mua bán', icon: FileCheck2 },
  { to: `${MANAGER_BASE_PATH}/vehicle-handovers`, label: 'Bàn giao xe', icon: Handshake },
  { to: `${MANAGER_BASE_PATH}/approvals`, label: 'Hàng chờ duyệt', icon: BadgeCheck, showSalesApprovalCount: true },
  { to: `${MANAGER_BASE_PATH}/reports`, label: 'Báo cáo theo nhân viên', icon: BarChart3 },
];
