import { useState } from 'react';
import { useAuth } from '@mekong/auth';
import type { Permission } from '@mekong/auth';
import {
  CUSTOMERS_READ_ROLES,
  normalizeRoles,
} from '../auth/sales-auth-contract';
import {
  BadgeCheck,
  CarFront,
  CircleDollarSign,
  FileCheck2,
  FileText,
  LayoutDashboard,
  Menu,
  ScanSearch,
  Receipt,
  Truck,
  WalletCards,
  Users,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';

interface SalesNavigationItem {
  label: string;
  path: string;
  icon: typeof LayoutDashboard;
  permission?: Permission;
  allowedRoles?: readonly string[];
}

const salesRoles: readonly string[] = ['CAR_SALES_STAFF', 'SALES_MANAGER'];

const primaryNavigation: SalesNavigationItem[] = [
  { label: 'Dashboard', path: '/staff/sales/dashboard', icon: LayoutDashboard },
  { label: 'Leads', path: '/staff/sales/leads', icon: Users, permission: 'LEAD_VIEW' },
  {
    label: 'Khách hàng',
    path: '/staff/sales/customers',
    icon: Users,
    allowedRoles: CUSTOMERS_READ_ROLES,
  },
  { label: 'Lái thử', path: '/staff/sales/test-drives', icon: CarFront },
  { label: 'Báo giá', path: '/staff/sales/quotations', icon: FileText, permission: 'QUOTE_CREATE' },
  { label: 'Hợp đồng', path: '/staff/sales/contracts', icon: FileCheck2 },
  { label: 'Đặt cọc & TT', path: '/staff/sales/deposits', icon: WalletCards },
  { label: 'Bàn giao xe', path: '/staff/sales/delivery', icon: Truck },
  { label: 'VIN Hold', path: '/staff/sales/vin-hold', icon: BadgeCheck },
  { label: 'VIN 360', path: '/staff/sales/vin-360', icon: ScanSearch },
  { label: 'Hồ sơ trả góp', path: '/staff/sales/financing', icon: CircleDollarSign },
  { label: 'Thu hộ – chi hộ đăng ký', path: '/staff/sales/registration-fees', icon: Receipt },
];

function ShowroomIllustration() {
  return (
    <svg aria-hidden="true" className="sales-sidebar__showroom-art" viewBox="0 0 240 145">
      <defs>
        <linearGradient id="sales-showroom-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#9cc5e9" />
          <stop offset="1" stopColor="#e9e4d7" />
        </linearGradient>
        <linearGradient id="sales-showroom-glass" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#b6d5e0" />
          <stop offset="1" stopColor="#527993" />
        </linearGradient>
      </defs>
      <rect width="240" height="145" fill="url(#sales-showroom-sky)" />
      <circle cx="203" cy="27" r="13" fill="#ffe5aa" opacity=".8" />
      <path d="M0 64 34 48l19 11 31-23 23 14 29-20 27 17 33-16 44 24v45H0Z" fill="#70889a" opacity=".5" />
      <path d="M0 75 37 58l27 10 29-18 25 10 37-16 27 13 32-14 26 12v45H0Z" fill="#466982" opacity=".44" />
      <path d="M22 71 109 40l103 15v55H22Z" fill="#e7e8e4" />
      <path d="m22 71 87-31 103 15-88 30Z" fill="#f7f6f1" />
      <path d="m20 75 88-32v12L20 89Z" fill="#c6d0d5" />
      <path d="m108 55 91 5v48l-91 4Z" fill="url(#sales-showroom-glass)" />
      <path d="m119 58 1 51m20-50v50m21-49v48m20-47v46" stroke="#d7e5e9" strokeWidth="2" opacity=".75" />
      <path d="M22 91 108 60v49l-86 5Z" fill="#7793a3" />
      <path d="m32 91 1 22m19-29v28m21-36v35m20-42v41" stroke="#dce8e9" strokeWidth="2" opacity=".72" />
      <path d="m22 113 178-5v12L22 126Z" fill="#d2d4d0" />
      <path d="M0 126h240v19H0Z" fill="#657f72" />
      <path d="M0 132h240v13H0Z" fill="#63716f" />
      <path d="M16 124h209" stroke="#f6e5bb" strokeWidth="2" strokeDasharray="13 8" />
      <path d="M154 121c4-8 12-10 22-10 9 0 16 3 19 10l5 2v7h-49v-6Z" fill="#e9edf0" />
      <path d="M165 113h18l7 8h-32Z" fill="#7fa2b8" />
      <circle cx="162" cy="130" r="4" fill="#1e2b37" />
      <circle cx="191" cy="130" r="4" fill="#1e2b37" />
      <path d="M35 124c3-7 10-9 19-9 8 0 14 3 17 9l4 2v6H30v-6Z" fill="#c84b4c" />
      <path d="M44 116h16l6 8H39Z" fill="#9ab6c5" />
      <circle cx="42" cy="132" r="4" fill="#1e2b37" />
      <circle cx="66" cy="132" r="4" fill="#1e2b37" />
      <path d="M8 106v18m6-18v18m-8-12h11" stroke="#395b45" strokeWidth="3" />
      <circle cx="12" cy="102" r="11" fill="#557d58" />
      <path d="m218 106 2 17m6-17-1 17m-11-9h18" stroke="#395b45" strokeWidth="3" />
      <circle cx="222" cy="101" r="12" fill="#5a815c" />
      <rect x="29" y="77" width="31" height="10" rx="2" fill="#ce3036" />
      <text fill="#fff" fontFamily="Arial, sans-serif" fontSize="6" fontWeight="700" x="33" y="84">MEKONG AUTO</text>
    </svg>
  );
}

export function SalesSidebar() {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const { user } = useAuth();
  const normalizedUserRoles = normalizeRoles(user?.roles);
  const visibleNavigation = user
    ? primaryNavigation.filter((item) => {
      if (item.allowedRoles) {
        return normalizedUserRoles.some((role) => item.allowedRoles!.includes(role));
      }
      return (
        normalizedUserRoles.some((role) => salesRoles.includes(role))
        && (!item.permission || user.permissions.includes(item.permission))
      );
    })
    : primaryNavigation;

  const closeMenu = () => setIsMobileOpen(false);

  return (
    <>
      <div className="sales-sidebar-mobile-bar">
        <span aria-hidden="true" className="sales-sidebar__brand-mark"><CarFront /></span>
        <span className="sales-sidebar-mobile-bar__name">Mekong Auto 3S</span>
        <button
          aria-expanded={isMobileOpen}
          aria-label={isMobileOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
          className="sales-sidebar-mobile-bar__toggle"
          onClick={() => setIsMobileOpen((open) => !open)}
          type="button"
        >
          {isMobileOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>
      {isMobileOpen && (
        <button
          aria-label="Đóng menu điều hướng"
          className="sales-sidebar-backdrop"
          onClick={closeMenu}
          type="button"
        />
      )}
      <aside
        aria-label="Điều hướng Sales"
        className={`sales-sidebar${isMobileOpen ? ' sales-sidebar--mobile-open' : ''}`}
      >
        <div className="sales-sidebar__brand">
          <span aria-hidden="true" className="sales-sidebar__brand-mark"><CarFront /></span>
          <div>
            <strong>MEKONG AUTO</strong>
            <small>Drive Your Better Life</small>
          </div>
        </div>
        <p className="sales-sidebar__section-label">SALES STAFF</p>
        <nav aria-label="Nghiệp vụ kinh doanh" className="sales-sidebar__nav">
          {visibleNavigation.map(({ label, path, icon: Icon }) => (
            <NavLink
              className={({ isActive }) => `sales-sidebar__link${isActive ? ' sales-sidebar__link--active' : ''}`}
              key={path}
              onClick={closeMenu}
              to={path}
            >
              <Icon aria-hidden="true" size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sales-sidebar__utility">
          <NavLink onClick={closeMenu} to="/staff/sales/profile">Thông tin cá nhân</NavLink>
          <a href="/login">Đăng xuất</a>
        </div>
        <div className="sales-sidebar__showroom">
          <ShowroomIllustration />
          <div className="sales-sidebar__showroom-caption">
            <strong>Mekong Auto 3S</strong>
            <span>Đại lý Mekong Auto 3S</span>
          </div>
        </div>
      </aside>
    </>
  );
}
