import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { LogIn, Menu, Phone, UserRound, X } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { cn } from '../../lib/cn';
import { dealer } from '../../data/content';
import { buttonStyles } from '../ui/Button';
import { Logo } from './Logo';

const links = [
  { to: '/customer', label: 'Trang chủ', end: true },
  { to: '/customer/vehicles', label: 'Dòng xe' },
  { to: '/customer/parts', label: 'Phụ tùng' },
  { to: '/customer/test-drives', label: 'Lái thử' },
  { to: '/customer/service-bookings', label: 'Đặt lịch dịch vụ' },
  { to: '/customer/vin-lookup', label: 'Tra cứu VIN' },
];

export function Navbar() {
  const { pathname } = useLocation();
  const { isAuthenticated, user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  const overHero = pathname === '/customer' || pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const solid = scrolled || !overHero;

  return (
    <>
      <header
        className={cn(
          'print-hide fixed inset-x-0 top-0 z-50 py-3 transition-colors duration-300',
          solid
            ? 'border-b border-line/80 bg-white/85 backdrop-blur-xl'
            : 'border-b border-transparent bg-transparent',
        )}
      >
        <div className="mx-auto flex w-full max-w-[1320px] items-center justify-between gap-6 px-5 sm:px-8 lg:px-12">
          <Link to="/customer" className="flex items-center" aria-label="Mekong Auto — trang chủ">
            <Logo
              mono={!solid}
              className="h-8 transition-opacity duration-300"
            />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Điều hướng chính">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn(
                    'relative rounded-full px-4 py-2 text-[13px] font-semibold transition-colors duration-200',
                    solid ? 'text-ink-2 hover:text-brand-600' : 'text-white/85 hover:text-white',
                    isActive && (solid ? 'text-brand-600' : 'text-white'),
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
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={dealer.hotlineHref}
              className={cn(
                'hidden items-center gap-2 rounded-full px-3 py-2 text-[13px] font-semibold transition-colors xl:flex',
                solid ? 'text-ink-2 hover:text-brand-600' : 'text-white/80 hover:text-white',
              )}
            >
              <Phone size={15} />
              {dealer.hotline}
            </a>

            <Link
              to={isAuthenticated ? '/customer/repair-tracking' : '/login'}
              className={cn(
                'hidden h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-all sm:inline-flex',
                solid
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
            {links.map((link, index) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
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
            ))}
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
