import { Link, useLocation } from 'react-router-dom';
import { Bell, ChevronRight, Menu, Search } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { ALL_NAV_ITEMS, NAV } from '../app/nav';
import { Kbd, Avatar } from '@mekong/ui';

function useCrumbs() {
  const { pathname } = useLocation();
  const item = ALL_NAV_ITEMS.find((entry) => pathname === entry.path);
  const group = NAV.find((entry) => entry.items.some((navItem) => navItem.path === pathname));
  if (item && group) return [group.label, item.label];
  const parent = ALL_NAV_ITEMS.find((entry) => pathname.startsWith(entry.path) && entry.path !== '/staff');
  if (parent) return ['Xưởng dịch vụ', parent.label, 'Chi tiết'];
  return ['Mekong Auto', 'Staff Portal'];
}

export function StaffHeader({
  onOpenMenu,
  onOpenPalette,
}: {
  onOpenMenu: () => void;
  onOpenPalette: () => void;
}) {
  const { user } = useAuth();
  const crumbs = useCrumbs();

  return (
    <header className="sticky top-0 z-20 flex h-[60px] items-center gap-3 border-b border-line bg-white/95 px-4 backdrop-blur md:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Mở menu"
        className="grid size-9 place-items-center rounded-full text-ink hover:bg-mist lg:hidden"
      >
        <Menu size={18} />
      </button>

      <img src="/images/brand/logo-mark.webp" alt="Mekong Auto" className="h-6 w-auto lg:hidden" />

      <nav className="hidden min-w-0 items-center gap-1.5 text-[12px] md:flex" aria-label="Breadcrumb">
        {crumbs.map((crumb, index) => (
          <span key={crumb} className="flex items-center gap-1.5">
            {index > 0 ? <ChevronRight size={12} className="text-muted/60" /> : null}
            <span className={index === crumbs.length - 1 ? 'font-extrabold text-ink' : 'text-muted'}>{crumb}</span>
          </span>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenPalette}
          className="hidden h-9 items-center gap-2 rounded-full border border-line bg-mist/60 pr-2 pl-3 text-[12px] text-muted transition-colors hover:border-ink/20 hover:bg-white sm:flex"
        >
          <Search size={14} />
          <span className="pr-6">Tìm nhanh…</span>
          <Kbd>⌘K</Kbd>
        </button>

        <Link
          to="/staff/service/kanban"
          className="hidden items-center gap-1.5 rounded-full border border-line px-2.5 py-1.5 text-[10.5px] font-extrabold tracking-wide text-muted uppercase lg:flex"
          title="Chi nhánh đang làm việc"
        >
          <span className="size-1.5 rounded-full bg-emerald-500" />
          Biên Hòa
        </Link>

        <button
          type="button"
          aria-label="Thông báo"
          className="relative grid size-9 place-items-center rounded-full border border-line bg-white text-ink hover:bg-mist"
        >
          <Bell size={15} />
          <span className="absolute top-2 right-2.5 size-1.5 rounded-full bg-red-500" />
        </button>

        <div className="hidden min-w-0 items-center gap-2 pl-1 sm:flex">
          <Avatar name={user?.displayName ?? 'Nhân viên'} size="sm" />

        </div>
      </div>
    </header>
  );
}
