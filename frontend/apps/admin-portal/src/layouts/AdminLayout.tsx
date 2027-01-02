import type { ReactNode } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Users } from 'lucide-react';
import { getRoleLabel, normalizeRole, useAuth } from '@mekong/auth';
import { useSalesApprovalCount } from '@mekong/sales/features/hooks/use-sales-approval-count';
import { DIRECTOR_NAV } from '../pages/director/director-navigation';
import { MANAGER_BASE_PATH, MANAGER_NAV } from '../pages/manager/manager-navigation';

const ADMIN_NAV = [
  {
    to: '/admin/users',
    label: 'Quản lý tài khoản',
    icon: Users,
    roles: ['SYSTEM_ADMIN'],
  },
  {
    to: MANAGER_BASE_PATH,
    label: 'Quản lý kinh doanh',
    icon: Users,
    roles: ['SYSTEM_ADMIN'],
  },
];

export function AdminLayout({ children }: { children?: ReactNode }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const userRoles = user?.roles ?? [];
  const roles = userRoles.map(normalizeRole);
  const isDirector = roles.includes('GENERAL_MANAGER');
  const isSalesManager = roles.includes('SALES_MANAGER');
  const approvalCount = useSalesApprovalCount(isSalesManager);

  const visibleNav = [
    ...(isDirector ? DIRECTOR_NAV : []),
    ...(isSalesManager ? MANAGER_NAV.filter((item) => !item.permission || user?.permissions?.includes(item.permission)) : []),
    ...ADMIN_NAV.filter((item) => roles.some((role) => role && item.roles.includes(role))),
  ].filter((item, index, items) => items.findIndex(({ to }) => to === item.to) === index);

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex h-screen overflow-hidden bg-mist">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col justify-between overflow-y-auto bg-ink p-5 text-white">
        <div>
          <div className="border-b border-white/10 pb-4">
            <p className="text-[11px] font-bold tracking-[0.18em] text-white/50 uppercase">Mekong Auto 3S</p>
            <p className="mt-1 text-base font-extrabold">
              {isDirector ? 'Giám đốc Đại lý' : isSalesManager ? 'Quản lý Kinh doanh' : 'Admin Portal'}
            </p>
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
                end={item.to === MANAGER_BASE_PATH}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition ${
                    isActive ? 'bg-white text-ink' : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <item.icon size={16} />
                {item.label}
                {'showSalesApprovalCount' in item && item.showSalesApprovalCount === true && Boolean(approvalCount) && (
                  <span aria-label={`${approvalCount} hồ sơ chờ duyệt`} className="ml-auto shrink-0 rounded-full bg-amber-100 px-1.5 text-[10px] font-bold text-amber-900">
                    {approvalCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="space-y-2 border-t border-white/10 pt-4">
          <NavLink
            to="/change-password"
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                isActive ? 'bg-white text-ink' : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`
            }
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

      <main className="min-w-0 flex-1 overflow-y-auto p-6 lg:p-8">
        {children ?? <Outlet />}
      </main>
    </div>
  );
}
