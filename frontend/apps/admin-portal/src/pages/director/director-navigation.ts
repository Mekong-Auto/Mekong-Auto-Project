import {
  BadgeCheck,
  BarChart3,
  CarFront,
  LayoutDashboard,
  Package,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export interface DirectorNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const DIRECTOR_NAV: DirectorNavItem[] = [
  { to: '/admin/executive', label: 'Tổng quan', icon: LayoutDashboard },
  { to: '/admin/business', label: 'Quản lý kinh doanh', icon: CarFront },
  { to: '/admin/service', label: 'Quản lý dịch vụ', icon: Wrench },
  { to: '/admin/parts', label: 'Quản lý phụ tùng', icon: Package },
  { to: '/admin/approvals', label: 'Phê duyệt', icon: BadgeCheck },
  { to: '/admin/reports', label: 'Báo cáo', icon: BarChart3 },
];
