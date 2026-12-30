import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Clock, Mail, MapPin, Phone } from 'lucide-react';
import { dealer } from '../../data/content';
import { vehicleModels } from '../../data/catalog';
import { Logo } from './Logo';

const serviceLinks = [
  { to: '/customer/service-bookings', label: 'Đặt lịch bảo dưỡng' },
  { to: '/customer/repair-tracking', label: 'Theo dõi sửa chữa' },
  { to: '/customer/warranty', label: 'Sổ bảo hành điện tử' },
  { to: '/customer/reviews', label: 'Đánh giá dịch vụ' },
];

const supportLinks = [
  { to: '/customer/vin-lookup', label: 'Tra cứu số VIN' },
  { to: '/customer/test-drives', label: 'Đăng ký lái thử' },
  { to: '/customer/vehicles', label: 'Bảng giá xe' },
  { to: '/login', label: 'Tài khoản khách hàng' },
];

export function Footer() {
  const { pathname } = useLocation();
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const handleHomeLogoClick = () => {
    if (pathname === '/customer' || pathname === '/') {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, left: 0, behavior: prefersReduced ? 'instant' : 'smooth' });
    }
  };

  return (
    <footer className="print-hide bg-ink text-white">
      <div className="mx-auto w-full max-w-[1320px] px-5 pt-16 pb-10 sm:px-8 lg:px-12">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Link
              to="/customer"
              onClick={handleHomeLogoClick}
              className="inline-flex items-center"
              aria-label="Mekong Auto — quay về đầu trang chủ"
            >
              <Logo mono className="h-10" />
            </Link>
            <p className="mt-5 max-w-xs text-[13px] leading-relaxed text-white/55">
              Đại lý ô tô 3S chính hãng tại Đồng Nai. Kinh doanh xe, dịch vụ xưởng và phụ tùng — tất cả
              trên một hồ sơ xe theo số VIN.
            </p>

            <form
              className="mt-7 flex max-w-sm items-center gap-2 rounded-full border border-white/15 p-1 pl-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (email.trim()) setSubscribed(true);
              }}
            >
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Nhận ưu đãi qua email"
                aria-label="Email nhận ưu đãi"
                className="h-9 w-full bg-transparent text-[13px] text-white placeholder:text-white/35 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Đăng ký nhận ưu đãi"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-ink transition-colors hover:bg-brand-500 hover:text-white"
              >
                <ArrowRight size={16} />
              </button>
            </form>
            {subscribed ? (
              <p className="mt-2 pl-1 text-[12px] text-emerald-400">
                Đã ghi nhận email. Chúng tôi sẽ gửi ưu đãi mới nhất.
              </p>
            ) : null}
          </div>

          <div>
            <h3 className="text-[11px] font-bold tracking-[0.22em] text-white/40 uppercase">Dòng xe</h3>
            <ul className="mt-5 space-y-3">
              {vehicleModels.map((model) => (
                <li key={model.modelCode}>
                  <Link
                    to={`/customer/vehicles/${model.modelCode}`}
                    className="text-[13px] text-white/70 transition-colors hover:text-white"
                  >
                    {model.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  to="/customer/showroom-3d"
                  className="text-[13px] text-white/70 transition-colors hover:text-white"
                >
                  Phòng trưng bày 3D
                </Link>
              </li>
              <li>
                <Link
                  to="/customer/vehicles"
                  className="text-[13px] font-semibold text-brand-300 transition-colors hover:text-white"
                >
                  Xem tất cả →
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-bold tracking-[0.22em] text-white/40 uppercase">Dịch vụ</h3>
            <ul className="mt-5 space-y-3">
              {serviceLinks.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="text-[13px] text-white/70 transition-colors hover:text-white"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-bold tracking-[0.22em] text-white/40 uppercase">Liên hệ</h3>
            <ul className="mt-5 space-y-4 text-[13px] text-white/70">
              <li className="flex gap-3">
                <MapPin size={16} className="mt-0.5 shrink-0 text-brand-300" />
                <span>{dealer.address}</span>
              </li>
              <li className="flex gap-3">
                <Phone size={16} className="mt-0.5 shrink-0 text-brand-300" />
                <a href={dealer.hotlineHref} className="transition-colors hover:text-white">
                  {dealer.hotline}
                </a>
              </li>
              <li className="flex gap-3">
                <Mail size={16} className="mt-0.5 shrink-0 text-brand-300" />
                <a href={`mailto:${dealer.email}`} className="transition-colors hover:text-white">
                  {dealer.email}
                </a>
              </li>
              <li className="flex gap-3">
                <Clock size={16} className="mt-0.5 shrink-0 text-brand-300" />
                <span>{dealer.hours}</span>
              </li>
            </ul>

            <div className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-[12px] text-white/45">
              {supportLinks.slice(0, 2).map((link) => (
                <Link key={link.to} to={link.to} className="transition-colors hover:text-white">
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-14 border-t border-white/10 pt-6">
          <div className="flex flex-col gap-3 text-[12px] text-white/40 sm:flex-row sm:items-center sm:justify-between">
            <p>© 2026 Mekong Auto. Bảo lưu mọi quyền.</p>
            <p className="max-w-xl sm:text-right">
              Giá niêm yết chỉ mang tính tham khảo, chưa bao gồm phí lăn bánh. Vui lòng liên hệ đại lý để
              nhận báo giá chính xác.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
