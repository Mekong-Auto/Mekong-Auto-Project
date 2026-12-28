import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, MapPin, X } from 'lucide-react';
import { getDefaultRouteForRoles, getRoleLabel, ROLE_DEFAULT_ROUTE, useAuth } from '@mekong/auth';
import { NAV } from '../app/nav';
import { useSidebarMode } from '../app/sidebar-theme';
import { normalizeStaffRole } from '../shared/lib/roles';
import { cn, Avatar } from '@mekong/ui';
import { useSalesApprovalCount } from '@mekong/sales/features/hooks/use-sales-approval-count';

export function StaffSidebar({ onClose }: { onClose?: () => void }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [sidebarMode] = useSidebarMode();

  const permissions = user?.permissions ?? [];
  const roleLabel = getRoleLabel(user?.roles ?? []);
  const viewerRoles = new Set((user?.roles ?? []).map(normalizeStaffRole));
  const matchesRoles = (roles?: string[]) =>
    !roles || roles.some((role) => viewerRoles.has(normalizeStaffRole(role)));
  const excludesViewer = (excludeRoles?: string[]) =>
    Boolean(excludeRoles?.some((role) => viewerRoles.has(normalizeStaffRole(role))));

  const isPartsStaff =
    getDefaultRouteForRoles(user?.roles ?? []) === ROLE_DEFAULT_ROUTE.WAREHOUSE_STAFF;

  const groups = NAV.filter((group) => matchesRoles(group.roles))
    .map((group) => ({
      ...group,
      collapsible: isPartsStaff && group.id === 'parts' ? false : group.collapsible,
      items: group.items.filter(
        (item) =>
          (!item.permission || permissions.includes(item.permission)) &&
          matchesRoles(item.roles) &&
          !excludesViewer(item.excludeRoles),
      ),
    }))
    .filter((group) => group.items.length > 0 && !(isPartsStaff && group.id === 'overview'));
  const approvalCount = useSalesApprovalCount(groups.some((group) => group.items.some((item) => item.showSalesApprovalCount)));

  if (isPartsStaff) {
    const parts = groups.find((group) => group.id === 'parts');
    parts?.items.sort((a, b) => Number(b.id === 'inventory') - Number(a.id === 'inventory'));
  }

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <aside className="flex h-full w-[248px] shrink-0 flex-col border-r border-[var(--sidebar-edge)] bg-sidebar">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <img
          src={sidebarMode === 'light' ? '/images/brand/logo-lockup.webp' : '/images/brand/logo-lockup-light.webp'}
          alt="Mekong Auto"
          className="h-7 w-auto"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng menu"
          className="sidebar-hover sidebar-fg-muted grid size-8 place-items-center rounded-full lg:hidden"
        >
          <X size={16} />
        </button>
      </div>

      {/* Thông tin tài khoản & Role hiện tại */}
      <div className="px-3">
        <div className="sidebar-chip flex w-full items-center gap-2.5 rounded-xl p-2.5 text-left">
          <Avatar name={user?.displayName ?? 'Nhân viên'} />
          <span className="min-w-0 flex-1">
            <span className="sidebar-fg block truncate text-[12px] font-extrabold">{user?.displayName}</span>
            <span className="sidebar-fg-muted block truncate text-[10px] font-bold tracking-wide uppercase">
              {roleLabel}
            </span>
          </span>
        </div>
      </div>

      <nav className="thin-scrollbar mt-4 flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((group) => {
          const isCollapsed = Boolean(group.collapsible && collapsedGroups[group.id]);
          const GroupIcon = group.icon;

          return (
            <div key={group.id} className="mb-4">
              {group.collapsible ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="sidebar-hover sidebar-fg-subtle mb-1 flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left transition-colors"
                >
                  <span className="flex items-center gap-2 text-[10px] font-extrabold tracking-[0.16em] uppercase">
                    {GroupIcon ? <GroupIcon size={13} /> : null}
                    {group.label}
                  </span>
                  <ChevronDown
                    size={13}
                    className={cn('transition-transform', isCollapsed ? '-rotate-90' : 'rotate-0')}
                  />
                </button>
              ) : (
                <p className="sidebar-fg-subtle px-2 pb-1 text-[9.5px] font-extrabold tracking-[0.16em] uppercase">
                  {group.label}
                </p>
              )}

              {!isCollapsed &&
                group.items.map((item) => {
                  const exact = item.path === '/staff';
                  const active =
                    pathname === item.path ||
                    (!exact && pathname.startsWith(`${item.path}/`)) ||
                    Boolean(item.activePaths?.includes(pathname));
                  return (
                    <Link
                      key={item.id}
                      to={item.path}
                      onClick={onClose}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'sidebar-link mb-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-bold',
                        isPartsStaff && group.id === 'parts' ? 'transition-none' : 'transition-colors',
                        active && 'shadow-sm',
                      )}
                    >
                      <item.icon size={15} />
                      <span className="truncate">{item.label}</span>
                      {item.showSalesApprovalCount && Boolean(approvalCount) && (
                        <span aria-label={`${approvalCount} hồ sơ chờ duyệt`} className="ml-auto shrink-0 rounded-full bg-amber-100 px-1.5 text-[10px] font-bold text-amber-900">
                          {approvalCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
            </div>
          );
        })}
      </nav>

      <div className="sidebar-fg-faint border-t border-[var(--sidebar-card-border)] px-4 py-3 text-[10.5px]">
        <p className="flex items-center gap-1.5">
          <MapPin size={12} /> Mekong Auto · Biên Hòa
        </p>
        <p className="mt-1">Ca làm 08:00 – 17:00</p>
        <button
          type="button"
          className="sidebar-reset mt-2 inline-flex items-center gap-1 font-bold"
          onClick={handleLogout}
        >
          <LogOut size={11} /> Đăng xuất
        </button>
      </div>
    </aside>
  );
}
