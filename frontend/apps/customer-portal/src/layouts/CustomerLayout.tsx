import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, ClipboardList, LogOut, ShieldCheck, Star, UserRound } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { cn } from '../lib/cn';
import { demoCustomer, demoVehicle } from '../data/account';
import { listMyVehicles } from '../services/bookings';
import { formatDate } from '../lib/format';
import { Navbar } from '../components/site/Navbar';
import { Footer } from '../components/site/Footer';
import { Badge } from '../components/ui/Badge';
import { buttonStyles } from '../components/ui/Button';
import { Container } from '../components/ui/Section';

const items = [
  { to: '/customer/repair-tracking', label: 'Theo dõi sửa chữa', icon: ClipboardList },
  { to: '/customer/warranty', label: 'Sổ bảo hành', icon: ShieldCheck },
  { to: '/customer/reviews', label: 'Đánh giá dịch vụ', icon: Star },
  { to: '/customer/appointments', label: 'Lịch hẹn của tôi', icon: CalendarCheck },
];

export function CustomerLayout() {
  const { isAuthenticated, user, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const displayName = user?.displayName ?? demoCustomer.fullName;

  const { data: myVehicles } = useQuery({
    queryKey: ['my-vehicles'],
    queryFn: listMyVehicles,
    enabled: isAuthenticated,
    retry: false,
    staleTime: 60_000,
  });
  const primaryVehicle = myVehicles?.[0];
  const vehicleName = primaryVehicle
    ? [primaryVehicle.brand, primaryVehicle.model, primaryVehicle.variant].filter(Boolean).join(' ')
    : `${demoVehicle.model} ${demoVehicle.variant}`;
  const vehicleMeta =
    (primaryVehicle
      ? [primaryVehicle.licensePlate, primaryVehicle.color].filter(Boolean).join(' · ')
      : '') || `${demoVehicle.plate} · ${demoVehicle.color}`;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);

  return (
    <div className="min-h-screen bg-mist">
      <Navbar />
      <div className="pt-24 pb-20 lg:pt-28">
        <Container>
          {isAuthenticated ? (
            <div className="grid gap-6 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-8">
              <aside className="lg:sticky lg:top-28 lg:self-start">
                <div className="rounded-4xl border border-line bg-white p-5">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex size-11 items-center justify-center rounded-full bg-ink text-[15px] font-bold text-white">
                      {displayName.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{displayName}</p>
                      <p className="truncate text-[12px] text-muted">{demoCustomer.phone}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <Badge tone="warning">Thành viên Vàng</Badge>
                    <span className="text-[11px] text-muted">
                      từ {formatDate(demoCustomer.memberSince, 'MM/yyyy')}
                    </span>
                  </div>

                  <div className="mt-5 rounded-2xl bg-mist p-3">
                    <p className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
                      Xe của tôi
                    </p>
                    <p className="mt-1 text-[13px] font-bold text-ink">{vehicleName}</p>
                    <p className="text-[12px] text-muted">{vehicleMeta}</p>
                    {myVehicles && myVehicles.length > 1 ? (
                      <p className="mt-1 text-[11px] text-muted">và {myVehicles.length - 1} xe khác</p>
                    ) : null}
                  </div>
                </div>

                <nav className="mt-4 flex gap-2 overflow-x-auto rounded-3xl border border-line bg-white p-2 no-scrollbar lg:flex-col lg:overflow-visible">
                  {items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        className={({ isActive }) =>
                          cn(
                            'flex shrink-0 items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-[13px] font-semibold transition-colors',
                            isActive ? 'bg-ink text-white' : 'text-ink-2 hover:bg-mist',
                          )
                        }
                      >
                        <Icon size={16} />
                        {item.label}
                      </NavLink>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      signOut();
                      navigate('/customer');
                    }}
                    className="flex shrink-0 items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-[13px] font-semibold text-muted transition-colors hover:bg-mist hover:text-ink"
                  >
                    <LogOut size={16} />
                    Đăng xuất
                  </button>
                </nav>
              </aside>

              <div className="min-w-0">
                <Outlet />
              </div>
            </div>
          ) : (
            <AuthGate />
          )}
        </Container>
      </div>
      <Footer />
    </div>
  );
}

function AuthGate() {
  return (
    <div className="mx-auto max-w-2xl rounded-4xl border border-line bg-white p-8 sm:p-12">
      <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-mist text-ink">
        <UserRound size={22} />
      </span>
      <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
        Đăng nhập để xem hồ sơ xe của bạn
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
        Khu vực này hiển thị tiến độ sửa chữa, sổ bảo hành điện tử và lịch sử dịch vụ theo số VIN. Bạn có thể
        dùng tài khoản demo để trải nghiệm ngay.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link to="/login" className={buttonStyles({ variant: 'primary' })}>
          <UserRound size={16} /> Đăng nhập
        </Link>
        <Link to="/customer/vin-lookup" className={buttonStyles({ variant: 'outline' })}>
          Tra cứu VIN không cần đăng nhập
        </Link>
      </div>
      <p className="mt-6 text-[12px] text-muted">
        Hotline hỗ trợ: <span className="font-semibold text-ink">1900 6868</span>
      </p>
    </div>
  );
}
