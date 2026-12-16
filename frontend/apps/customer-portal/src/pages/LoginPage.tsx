import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useState, type FormEvent } from 'react';
import { loginWithIdentity, useAuth } from '@mekong/auth';
import { ArrowRight, Check, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { demoCustomer } from '../data/account';
import { Button } from '../components/ui/Button';
import { Logo } from '../components/site/Logo';

export function LoginPage() {
  const { signIn, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/customer/repair-tracking';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const session = await loginWithIdentity(identifier.trim(), password, 'customer', rememberMe);
      signIn(session);
      navigate(from, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Thông tin đăng nhập không chính xác hoặc tài khoản không thể đăng nhập.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <img
          src="/images/catalog/hero-camry-tunnel.webp"
          alt="Toyota Camry trong hầm"
          className="absolute inset-0 size-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-ink/20" />

        <div className="relative flex h-full flex-col justify-between p-10">
          <Link to="/customer" aria-label="Mekong Auto — trang chủ">
            <Logo mono className="h-9" />
          </Link>

          <div className="max-w-md">
            <p className="text-[11px] font-bold tracking-[0.22em] text-white/50 uppercase">Cổng khách hàng</p>
            <p className="mt-4 text-3xl leading-tight font-extrabold tracking-tight text-white">
              Mọi dấu mốc của chiếc xe,
              <br />
              trong một tài khoản.
            </p>
            <ul className="mt-6 space-y-2.5">
              {[
                'Theo dõi tiến độ sửa chữa theo thời gian thực',
                'Sổ bảo hành điện tử theo số VIN',
                'Phê duyệt báo giá và hạng mục phát sinh',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-[13px] text-white/70">
                  <Check size={15} className="text-brand-300" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[11.5px] text-white/35">© 2026 Mekong Auto · 123 Quốc lộ 1A, Biên Hòa, Đồng Nai</p>
        </div>
      </div>

      <div className="flex items-center justify-center bg-white px-6 py-14">
        <div className="w-full max-w-sm">
          <Link to="/customer" className="inline-block lg:hidden">
            <Logo className="h-9" />
          </Link>

          <h1 className="mt-8 text-3xl font-extrabold tracking-tight text-ink lg:mt-0">Đăng nhập</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
            Sử dụng email, số điện thoại hoặc tên đăng nhập tại đại lý.
          </p>

          <form onSubmit={handleLogin} className="mt-7 space-y-4">
            <div>
              <label htmlFor="identifier" className="text-[12.5px] font-semibold text-ink-2">
                Email / Số điện thoại / Tên đăng nhập
              </label>
              <div className="relative mt-1.5">
                <Mail size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                <input
                  id="identifier"
                  type="text"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  className="h-12 w-full rounded-2xl border border-line bg-white pr-4 pl-11 text-[14px] text-ink focus:border-ink focus:outline-none"
                  placeholder="kh.nguyenvanan hoặc email / SĐT"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="text-[12.5px] font-semibold text-ink-2">
                Mật khẩu
              </label>
              <div className="relative mt-1.5">
                <Lock size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-12 w-full rounded-2xl border border-line bg-white pr-11 pl-11 text-[14px] text-ink focus:border-ink focus:outline-none"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute top-1/2 right-3 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-mist"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] font-medium text-red-600">{error}</p> : null}

            <Button type="submit" full size="lg" disabled={loading}>
              {loading ? 'Đang xác thực…' : 'Đăng nhập'}
              <ArrowRight size={17} />
            </Button>
          </form>

          <div className="mt-4 flex items-center justify-between text-[12px] text-muted">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="size-3.5 rounded border-line accent-ink"
              />
              Ghi nhớ đăng nhập (30 ngày)
            </label>
            <Link to="/forgot-password" className="font-semibold text-ink hover:text-brand-600">
              Quên mật khẩu?
            </Link>
          </div>

          {import.meta.env.DEV && (
            <div className="mt-7 rounded-2xl bg-mist p-4">
              <p className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">Tài khoản mẫu</p>
              <p className="mt-1.5 text-[12.5px] text-ink-2">
                {demoCustomer.email} / kh.nguyenvanan · MK: MekongAuto@2026
              </p>
            </div>
          )}

          <p className="mt-6 text-[12.5px] text-muted">
            Chưa có tài khoản?{' '}
            <Link to="/register" className="font-semibold text-ink hover:text-brand-600">
              Đăng ký tài khoản mới
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
