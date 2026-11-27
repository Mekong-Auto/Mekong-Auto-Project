import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronDown, LogOut, MapPin, X } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { staff } from '../data/mock';
import { sessionFor } from '../app/demo-session';
import { NAV } from '../app/nav';
import { cn } from '@mekong/ui';
import { Avatar } from '@mekong/ui';

export function StaffSidebar({ onClose }: { onClose?: () => void }) {
  const { user, signIn } = useAuth();
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const member = staff.find((item) => item.role === user?.roles[0]) ?? staff[0];
  const permissions = user?.permissions ?? [];

  const groups = NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.permission || permissions.includes(item.permission)),
  })).filter((group) => group.items.length > 0);

  return (
    <aside className="flex h-full w-[248px] shrink-0 flex-col border-r border-line bg-white">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <img src="/images/brand/logo-lockup.webp" alt="Mekong Auto" className="h-7 w-auto" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng menu"
          className="grid size-8 place-items-center rounded-full text-muted hover:bg-mist lg:hidden"
        >
          <X size={16} />
        </button>
      </div>

      {/* Role card + switcher demo */}
      <div className="relative px-3">
        <button
          type="button"
          onClick={() => setSwitcherOpen((open) => !open)}
          className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-mist/60 p-2.5 text-left transition-colors hover:border-ink/20"
        >
          <Avatar name={user?.displayName ?? 'Nhân viên'} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12px] font-extrabold text-ink">{user?.displayName}</span>
            <span className="block truncate text-[10px] font-bold tracking-wide text-muted uppercase">
              {member.roleLabel}
            </span>
          </span>
          <ChevronDown size={14} className={cn('shrink-0 text-muted transition-transform', switcherOpen && 'rotate-180')} />
        </button>

        {switcherOpen ? (
          <div className="fade-in absolute inset-x-3 top-full z-30 mt-1 rounded-xl border border-line bg-white p-1.5 shadow-xl">
            <p className="px-2 py-1 text-[9.5px] font-extrabold tracking-[0.14em] text-muted uppercase">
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
                    'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-mist',
                    item.role === member.role && 'bg-mist',
                  )}
                >
                  <Avatar name={item.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] font-bold text-ink">{item.name}</span>
                    <span className="block truncate text-[10px] text-muted">{item.roleLabel}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <nav className="thin-scrollbar mt-4 flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((group) => (
          <div key={group.id} className="mb-4">
            <p className="px-2 pb-1 text-[9.5px] font-extrabold tracking-[0.16em] text-muted/70 uppercase">
              {group.label}
            </p>
            {group.items.map((item) => (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === '/staff'}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'mb-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-bold transition-colors',
                    isActive ? 'bg-ink text-white' : 'text-ink-3 hover:bg-mist',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon size={15} className={isActive ? 'text-white' : 'text-muted'} />
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-line px-4 py-3 text-[10.5px] text-muted">
        <p className="flex items-center gap-1.5">
          <MapPin size={12} /> Mekong Auto · Biên Hòa
        </p>
        <p className="mt-1">Ca làm 08:00 – 17:00</p>
        <button
          type="button"
          className="mt-2 inline-flex items-center gap-1 font-bold text-ink hover:text-brand-600"
          onClick={() => signIn(sessionFor(staff.find((item) => item.role === 'FOREMAN_QC') ?? staff[0]))}
        >
          <LogOut size={11} /> Đặt lại phiên demo
        </button>
      </div>
    </aside>
  );
}
