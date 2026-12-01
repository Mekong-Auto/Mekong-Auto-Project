import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronDown, LogOut, MapPin, X } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { staff } from '../data/mock';
import { sessionFor } from '../app/demo-session';
import { NAV } from '../app/nav';
import { useSidebarMode } from '../app/sidebar-theme';
import { cn } from '@mekong/ui';
import { Avatar } from '@mekong/ui';

export function StaffSidebar({ onClose }: { onClose?: () => void }) {
  const { user, signIn } = useAuth();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [sidebarMode] = useSidebarMode();

  const member = staff.find((item) => item.role === user?.roles[0]) ?? staff[0];
  const permissions = user?.permissions ?? [];

  const groups = NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.permission || permissions.includes(item.permission)),
  })).filter((group) => group.items.length > 0);

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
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

      {/* Role card + switcher demo */}
      <div className="relative px-3">
        <button
          type="button"
          onClick={() => setSwitcherOpen((open) => !open)}
          className="sidebar-chip flex w-full items-center gap-2.5 rounded-xl p-2.5 text-left transition-colors"
        >
          <Avatar name={user?.displayName ?? 'Nhân viên'} />
          <span className="min-w-0 flex-1">
            <span className="sidebar-fg block truncate text-[12px] font-extrabold">{user?.displayName}</span>
            <span className="sidebar-fg-muted block truncate text-[10px] font-bold tracking-wide uppercase">
              {member.roleLabel}
            </span>
          </span>
          <ChevronDown
            size={14}
            className={cn('sidebar-fg-muted shrink-0 transition-transform', switcherOpen && 'rotate-180')}
          />
        </button>

        {switcherOpen ? (
          <div className="fade-in absolute inset-x-3 top-full z-30 mt-1 rounded-xl border border-[var(--panel-border)] bg-sidebar-2 p-1.5 shadow-2xl">
            <p className="panel-fg-subtle px-2 py-1 text-[9.5px] font-extrabold tracking-[0.14em] uppercase">
              Chế độ demo · đổi vai trò
            </p>
            <div className="max-h-64 overflow-y-auto">
              {staff.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    signIn(sessionFor(item));
                    setSwitcherOpen(false);
                  }}
                  className={cn(
                    'panel-item flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors',
                    item.role === member.role && 'panel-item-selected',
                  )}
                >
                  <Avatar name={item.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="panel-fg block truncate text-[11.5px] font-bold">{item.name}</span>
                    <span className="panel-fg-muted block truncate text-[10px]">{item.roleLabel}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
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
                group.items.map((item) => (
                  <NavLink
                    key={item.id}
                    to={item.path}
                    end={item.path === '/staff'}
                    onClick={onClose}
                    className={({ isActive }) =>
                      cn(
                        'sidebar-link mb-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-bold transition-colors',
                        isActive && 'shadow-sm',
                      )
                    }
                  >
                    {() => (
                      <>
                        <item.icon size={15} />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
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
          onClick={() => signIn(sessionFor(staff.find((item) => item.role === 'FOREMAN_QC') ?? staff[0]))}
        >
          <LogOut size={11} /> Đặt lại phiên demo
        </button>
      </div>
    </aside>
  );
}
