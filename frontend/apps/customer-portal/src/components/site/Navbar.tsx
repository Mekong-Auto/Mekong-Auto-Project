import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, LogIn, Menu, Phone, UserRound, X } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { cn } from '../../lib/cn';
import { dealer } from '../../data/content';
import { getDevice3DProfile } from '../../lib/deviceTier';
import { buttonStyles } from '../ui/Button';
import { Logo } from './Logo';

type NavItem = {
  to: string;
  label: string;
  end?: boolean;
  children?: { to: string; label: string }[];
};

const links: NavItem[] = [
  { to: '/customer', label: 'Trang chủ', end: true },
  {
    to: '/customer/vehicles',
    label: 'Dòng xe',
    children: [
      { to: '/customer/vehicles', label: 'Tất cả dòng xe' },
      { to: '/customer/showroom-3d', label: 'Showroom 3D' },
    ],
  },
  { to: '/customer/parts', label: 'Phụ tùng' },
  { to: '/customer/test-drives', label: 'Lái thử' },
  {
    to: '/customer/service-bookings',
    label: 'Dịch vụ',
    children: [
      { to: '/customer/service-bookings', label: 'Đặt lịch dịch vụ' },
      { to: '/customer/service-prices', label: 'Bảng giá dịch vụ' },
    ],
  },
  { to: '/customer/vin-lookup', label: 'Tra cứu VIN' },
];

export function Navbar() {
  const { pathname } = useLocation();
  const { isAuthenticated, user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [heroTheme, setHeroTheme] = useState<'dark' | 'light'>('dark');
  const [open, setOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [openMobileDropdown, setOpenMobileDropdown] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  const overHero = pathname === '/customer' || pathname === '/';
  const isDropdownActive = (item: NavItem) =>
    Boolean(
      item.children?.some((child) => pathname === child.to || pathname.startsWith(`${child.to}/`)),
    );

  useEffect(() => {
    let lastScrolled = window.scrollY > 16;
    setScrolled(lastScrolled);
    const onScroll = () => {
      const next = window.scrollY > 16;
      if (next !== lastScrolled) {
        lastScrolled = next;
        setScrolled(next);
      }
    };
    const onHeroTheme = (e: Event) => {
      const detail = (e as CustomEvent<'dark' | 'light'>).detail;
      if (detail === 'dark' || detail === 'light') setHeroTheme(detail);
    };
    if (document.documentElement.dataset.heroTheme === 'light') setHeroTheme('light');
    else setHeroTheme('dark');
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('mekong:hero-theme', onHeroTheme);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('mekong:hero-theme', onHeroTheme);
    };
  }, [pathname]);

  useEffect(() => {
    setOpen(false);
    setOpenDropdown(null);
    setOpenMobileDropdown(null);
    headerRef.current?.style.removeProperty('--navbar-push-y');
    document.documentElement.style.removeProperty('--navbar-push-y');
  }, [pathname]);

  useEffect(() => {
    if (!openDropdown) return;
    const onClick = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenDropdown(null);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openDropdown]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const onDarkHero = overHero && heroTheme === 'dark';
  const solid = !onDarkHero;
  const transparentTopLight = overHero && !onDarkHero && !scrolled;

  const handleHomeClick = () => {
    setOpen(false);
    if (overHero) {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, left: 0, behavior: prefersReduced ? 'instant' : 'smooth' });
    }
  };

  // Khi đang ở trang con và khách rê chuột / focus vào Logo hoặc "Trang chủ",
  // kích hoạt tải & biên dịch sẵn 3D Camry ngay trước cả cú click!
  const warmHome3DOnIntent = useCallback(() => {
    if (overHero) return;
    if (!getDevice3DProfile().autoStartHero3D) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    void import('../home/camryHeroRig').then(({ getHeroPreloadState, preloadCamryHeroAsset, warmCamryHeroController }) => {
      const st = getHeroPreloadState();
      if (st.sceneReady || st.failed) return;
      void preloadCamryHeroAsset().catch(() => {});
      warmCamryHeroController();
    });
  }, [overHero]);

  return (
    <>
      <header
        ref={headerRef}
        data-site-navbar
        style={{ transform: 'translate3d(0, var(--navbar-push-y, 0px), 0)' }}
        className={cn(
          'print-hide fixed inset-x-0 top-0 z-50 py-3 transition-[background-color,border-color,backdrop-filter] duration-300 will-change-transform',
          transparentTopLight
            ? 'border-b border-transparent bg-transparent'
            : solid
              ? 'border-b border-line/80 bg-white/88 backdrop-blur-md'
              : scrolled
                ? 'border-b border-white/10 bg-ink/75 backdrop-blur-md'
                : 'border-b border-transparent bg-transparent',
        )}
      >
        <div className="mx-auto flex w-full max-w-[1320px] items-center justify-between gap-6 px-5 sm:px-8 lg:px-12">
          <Link
            to="/customer"
            onClick={handleHomeClick}
            onMouseEnter={warmHome3DOnIntent}
            onFocus={warmHome3DOnIntent}
            className="flex items-center"
            aria-label="Mekong Auto — trang chủ"
          >
            <Logo
              mono={!solid}
              className="h-8 transition-opacity duration-300"
            />
          </Link>

          <nav ref={navRef} className="hidden items-center gap-1 lg:flex" aria-label="Điều hướng chính">
            {links.map((link) =>
              link.children ? (
                <div key={link.to} className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenDropdown((current) => (current === link.to ? null : link.to))
                    }
                    aria-expanded={openDropdown === link.to}
                    aria-haspopup="true"
                    className={cn(
                      'relative flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-semibold transition-colors duration-200 xl:px-4',
                      transparentTopLight
                        ? 'text-ink hover:text-brand-800'
                        : solid
                          ? 'text-ink-2 hover:text-brand-600'
                          : 'text-white/85 hover:text-white',
                      isDropdownActive(link) &&
                        (transparentTopLight ? 'text-ink' : solid ? 'text-brand-600' : 'text-white'),
                    )}
                  >
                    {link.label}
                    <ChevronDown
                      size={13}
                      className={cn(
                        'transition-transform duration-200',
                        openDropdown === link.to && 'rotate-180',
                      )}
                    />
                    <span
                      className={cn(
                        'absolute inset-x-4 -bottom-0.5 h-px origin-left scale-x-0 bg-current transition-transform duration-300',
                        isDropdownActive(link) && 'scale-x-100',
                      )}
                    />
                  </button>

                  {openDropdown === link.to ? (
                    <div className="absolute top-full left-0 mt-2 w-60 rounded-2xl border border-line bg-white p-1.5 shadow-2xl shadow-ink/10">
                      {link.children.map((child) => (
                        <NavLink
                          key={child.to}
                          to={child.to}
                          className={({ isActive }) =>
                            cn(
                              'block rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition-colors',
                              isActive ? 'bg-mist text-brand-600' : 'text-ink-2 hover:bg-mist hover:text-ink',
                            )
                          }
                        >
                          {child.label}
                        </NavLink>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  onClick={link.to === '/customer' ? handleHomeClick : undefined}
                  onMouseEnter={link.to === '/customer' ? warmHome3DOnIntent : undefined}
                  onFocus={link.to === '/customer' ? warmHome3DOnIntent : undefined}
                  className={({ isActive }) =>
                    cn(
                      'relative whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-semibold transition-colors duration-200 xl:px-4',
                      transparentTopLight
                        ? 'text-ink hover:text-brand-800'
                        : solid
                          ? 'text-ink-2 hover:text-brand-600'
                          : 'text-white/85 hover:text-white',
                      isActive && (transparentTopLight ? 'text-ink' : solid ? 'text-brand-600' : 'text-white'),
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {link.label}
                      <span
                        className={cn(
                          'absolute inset-x-4 -bottom-0.5 h-px origin-left scale-x-0 bg-current transition-transform duration-300',
                          isActive && 'scale-x-100',
                        )}
                      />
                    </>
                  )}
                </NavLink>
              ),
            )}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={dealer.hotlineHref}
              className={cn(
                'hidden items-center gap-2 rounded-full px-3 py-2 text-[13px] font-semibold transition-colors xl:flex',
                transparentTopLight
                  ? 'text-ink hover:text-brand-800'
                  : solid
                    ? 'text-ink-2 hover:text-brand-600'
                    : 'text-white/80 hover:text-white',
              )}
            >
              <Phone size={15} />
              {dealer.hotline}
            </a>

            <Link
              to={isAuthenticated ? '/customer/repair-tracking' : '/login'}
              className={cn(
                'hidden h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-all sm:inline-flex',
                transparentTopLight
                  ? 'border border-ink/20 bg-white/35 text-ink backdrop-blur-md hover:border-ink hover:bg-ink hover:text-white'
                  : solid
                    ? 'border border-ink/15 text-ink hover:border-ink hover:bg-ink hover:text-white'
                    : 'border border-white/40 text-white hover:bg-white hover:text-ink',
              )}
            >
              {isAuthenticated ? <UserRound size={15} /> : <LogIn size={15} />}
              {isAuthenticated ? user?.displayName ?? 'Tài khoản' : 'Đăng nhập'}
            </Link>

            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-label={open ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={open}
              className={cn(
                'inline-flex size-10 items-center justify-center rounded-full transition-colors lg:hidden',
                solid ? 'text-ink hover:bg-mist' : 'text-white hover:bg-white/10',
              )}
            >
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile menu */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-ink text-white transition-all duration-500 lg:hidden',
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
        )}
      >
        <div className="flex h-full flex-col justify-between px-6 pt-24 pb-10">
          <nav className="flex flex-col gap-1" aria-label="Điều hướng di động">
            {links.map((link, index) =>
              link.children ? (
                <div key={link.to} className="border-b border-white/10">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMobileDropdown((current) => (current === link.to ? null : link.to))
                    }
                    aria-expanded={openMobileDropdown === link.to}
                    className="flex w-full items-center justify-between py-4 text-2xl font-bold tracking-tight text-white"
                  >
                    {link.label}
                    <ChevronDown
                      size={20}
                      className={cn(
                        'text-white/60 transition-transform duration-200',
                        openMobileDropdown === link.to && 'rotate-180',
                      )}
                    />
                  </button>
                  {openMobileDropdown === link.to ? (
                    <div className="pb-3">
                      {link.children.map((child) => (
                        <NavLink
                          key={child.to}
                          to={child.to}
                          className={({ isActive }) =>
                            cn(
                              'block rounded-xl px-3 py-2.5 text-base font-semibold transition-colors',
                              isActive ? 'bg-white/10 text-brand-300' : 'text-white/70 hover:text-white',
                            )
                          }
                        >
                          {child.label}
                        </NavLink>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  onClick={link.to === '/customer' ? handleHomeClick : undefined}
                  onMouseEnter={link.to === '/customer' ? warmHome3DOnIntent : undefined}
                  onFocus={link.to === '/customer' ? warmHome3DOnIntent : undefined}
                  className={({ isActive }) =>
                    cn(
                      'border-b border-white/10 py-4 text-2xl font-bold tracking-tight transition-colors',
                      isActive ? 'text-brand-300' : 'text-white',
                    )
                  }
                  style={{ transitionDelay: `${index * 40}ms` }}
                >
                  {link.label}
                </NavLink>
              ),
            )}
          </nav>

          <div className="space-y-3">
            <Link
              to={isAuthenticated ? '/customer/repair-tracking' : '/login'}
              className={buttonStyles({ variant: 'light', full: true, size: 'lg' })}
            >
              {isAuthenticated ? 'Vào tài khoản của tôi' : 'Đăng nhập'}
            </Link>
            <a
              href={dealer.hotlineHref}
              className={buttonStyles({ variant: 'outlineLight', full: true, size: 'lg' })}
            >
              <Phone size={16} /> Gọi {dealer.hotline}
            </a>
            <p className="pt-2 text-center text-[12px] text-white/45">{dealer.address}</p>
          </div>
        </div>
      </div>
    </>
  );
}
