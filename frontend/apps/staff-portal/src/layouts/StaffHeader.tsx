import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Menu, Search } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { ALL_NAV_ITEMS, isNavItemActive, NAV } from '../app/nav';
import { useSidebarMode } from '../app/sidebar-theme';
import { staff } from '../data/mock';
import { WorkshopSlaBell } from '../features/service/components/WorkshopSlaBell';
import { normalizeStaffRole } from '../shared/lib/roles';
import { cn } from '@mekong/ui';
import { Kbd, Avatar } from '@mekong/ui';

function useCrumbs(userRoles?: string[]) {
  const { pathname, search } = useLocation();
  const viewerRoles = new Set((userRoles ?? []).map(normalizeStaffRole));
  const matchesRoles = (roles?: string[]) =>
    !roles || viewerRoles.size === 0 || roles.some((role) => viewerRoles.has(normalizeStaffRole(role)));
  const excludesViewer = (excludeRoles?: string[]) =>
    Boolean(excludeRoles?.some((role) => viewerRoles.has(normalizeStaffRole(role))));

  const visibleGroups = NAV.filter((group) => matchesRoles(group.roles)).map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => matchesRoles(item.roles) && !excludesViewer(item.excludeRoles),
    ),
  }));
  const visibleItems = visibleGroups.flatMap((group) =>
    group.items.map((item) => ({ item, group })),
  );

  const exactMatch =
    visibleItems.find(({ item }) => (pathname === item.path.split('?')[0] && isNavItemActive(item, pathname, search))
      || item.activePaths?.includes(pathname)) ??
    (() => {
      const item = ALL_NAV_ITEMS.find((entry) => pathname === entry.path);
      const group = NAV.find((entry) => entry.items.some((navItem) => navItem.path === pathname));
      return item && group ? { item, group } : undefined;
    })();
  if (exactMatch) return [exactMatch.group.label, exactMatch.item.label];

  const parentMatch =
    visibleItems.find(({ item }) => pathname.startsWith(`${item.path}/`) && item.path !== '/staff') ??
    (() => {
      const parent = ALL_NAV_ITEMS.find(
        (entry) => pathname.startsWith(`${entry.path}/`) && entry.path !== '/staff',
      );
      if (!parent) return undefined;
      const parentGroup = NAV.find((entry) => entry.items.some((navItem) => navItem.path === parent.path));
      return parentGroup ? { item: parent, group: parentGroup } : undefined;
    })();
  if (parentMatch) return [parentMatch.group.label, parentMatch.item.label, 'Chi tiết'];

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
  const crumbs = useCrumbs(user?.roles);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const [sidebarMode, setSidebarMode] = useSidebarMode();
  const [scrolled, setScrolled] = useState(false);

  const member = staff.find((item) => item.role === user?.roles[0]) ?? staff[0];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!accountOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) setAccountOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountOpen]);

  return (
    <header
      data-staff-header="true"
      className={cn(
        'sticky top-0 z-20 flex h-[60px] items-center gap-3 border-b border-[var(--header-border)] bg-white px-4 transition-shadow md:px-6',
        scrolled && 'shadow-[0_12px_28px_-16px_rgba(8,16,30,0.35)]',
      )}
    >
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
            <span
              className={
                index === crumbs.length - 1 ? 'font-extrabold text-ink' : 'text-[#343b47]'
              }
            >
              {crumb}
            </span>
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

        <WorkshopSlaBell />

        <div ref={accountRef} className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setAccountOpen((open) => !open)}
            aria-haspopup="true"
            aria-expanded={accountOpen}
            aria-label="Tài khoản"
            className="grid place-items-center rounded-full transition-shadow hover:ring-2 hover:ring-line"
          >
            <Avatar name={user?.displayName ?? 'Nhân viên'} />
          </button>

          {accountOpen ? (
            <div className="fade-in absolute top-full right-0 z-30 mt-2 w-60 rounded-xl border border-line bg-white p-1.5 shadow-2xl">
              <div className="px-2 py-2">
                <p className="truncate text-[12px] font-extrabold text-ink">{user?.displayName}</p>
                <p className="truncate text-[10px] font-bold tracking-wide text-muted uppercase">{member.roleLabel}</p>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 border-t border-line px-2 pt-2 pb-1">
                <span className="text-[9px] font-extrabold tracking-[0.14em] text-muted uppercase">Màu nền</span>
                <div role="group" aria-label="Chọn màu nền" className="inline-flex rounded-lg bg-mist p-0.5">
                  {(
                    [
                      { value: 'light', label: 'Sáng' },
                      { value: 'navy', label: 'Navy' },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={sidebarMode === option.value}
                      onClick={() => setSidebarMode(option.value)}
                      className={cn(
                        'rounded-md px-2 py-1 text-[9.5px] font-bold transition-colors',
                        sidebarMode === option.value
                          ? 'bg-ink text-white shadow-sm'
                          : 'text-muted hover:text-ink',
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
