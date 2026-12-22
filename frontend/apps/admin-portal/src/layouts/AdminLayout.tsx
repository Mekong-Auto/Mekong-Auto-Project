import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  BarChart3,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Package,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { getRoleLabel, useAuth } from '@mekong/auth';

const SYSTEM_ADMIN_NAV = [
  {
    to: '/admin/system',
    label: 'Quản trị hệ thống',
    icon: ShieldCheck,
    roles: ['SYSTEM_ADMIN'],
  },
  {
    to: '/admin/executive',
    label: 'Điều hành đại lý',
    icon: BarChart3,
    roles: ['GENERAL_MANAGER', 'SYSTEM_ADMIN'],
  },
  {
    to: '/admin/sales-manager',
    label: 'Quản lý kinh doanh',
    icon: Users,
    roles: ['SALES_MANAGER', 'GENERAL_MANAGER', 'SYSTEM_ADMIN'],
  },
  {
    to: '/admin/warranty',
    label: 'Bảo hành & Triệu hồi',
    icon: BadgeCheck,
    roles: ['SYSTEM_ADMIN'],
  },
  {
    to: '/admin/workshop-catalog',
    label: 'Danh mục xưởng (Admin)',
    icon: Wrench,
    roles: ['SYSTEM_ADMIN'],
  },
];

const DIRECTOR_NAV = [
  {
    to: '/admin/executive',
    label: 'Tổng quan',
    icon: LayoutDashboard,
  },
  {
    to: '/admin/business',
    label: 'Quản lý kinh doanh',
    icon: Users,
  },
  {
    to: '/admin/service',
    label: 'Quản lý dịch vụ',
    icon: Wrench,
  },
  {
    to: '/admin/parts',
    label: 'Quản lý phụ tùng',
    icon: Package,
  },
  {
    to: '/admin/approvals',
    label: 'Phê duyệt',
    icon: BadgeCheck,
  },
  {
    to: '/admin/reports',
    label: 'Báo cáo',
    icon: BarChart3,
  },
];

export function AdminLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const userRoles = user?.roles ?? [];
  const isDirector = userRoles.some((role) => role === 'GENERAL_MANAGER' || role === 'ROLE_GENERAL_MANAGER');
  const isSystemAdmin = userRoles.some((role) => role === 'SYSTEM_ADMIN' || role === 'ROLE_SYSTEM_ADMIN');

  const visibleNav = isDirector
    ? DIRECTOR_NAV
    : isSystemAdmin
      ? SYSTEM_ADMIN_NAV
      : SYSTEM_ADMIN_NAV.filter((item) =>
          item.roles?.some((role) => userRoles.includes(role) || userRoles.includes(`ROLE_${role}`)),
        );

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-mist">
      <aside className="flex w-64 shrink-0 flex-col justify-between bg-ink p-5 text-white">
        <div>
          <div className="border-b border-white/10 pb-4">
            <p className="text-[11px] font-bold tracking-[0.18em] text-white/50 uppercase">Mekong Auto 3S</p>
            <p className="mt-1 text-base font-extrabold">Admin Portal</p>
          </div>

          <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="truncate text-sm font-bold">{user?.displayName ?? 'Quản trị viên'}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-white/60 uppercase">{getRoleLabel(userRoles)}</p>
          </div>

          <nav className="mt-5 space-y-1">
            {visibleNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition ${
                    isActive ? 'bg-white text-ink' : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <item.icon size={16} />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="space-y-2 border-t border-white/10 pt-4">
          <NavLink
            to="/change-password"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-white/75 hover:bg-white/10 hover:text-white"
          >
            <KeyRound size={14} /> Đổi mật khẩu
          </NavLink>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-red-300 hover:bg-white/10"
          >
            <LogOut size={14} /> Đăng xuất
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
