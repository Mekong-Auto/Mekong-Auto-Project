import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Lock, LogIn, User } from 'lucide-react';
import {
  getDefaultRouteForRoles,
  getPortalForRoles,
  loginWithIdentity,
  logoutIdentitySession,
  useAuth,
} from '@mekong/auth';
import { portalUrls } from '@mekong/config';

export function LoginPage() {
  const { isAuthenticated, isInitializing, user, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHint, setShowForgotHint] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (isInitializing) return null;

  if (isAuthenticated && user && getPortalForRoles(user.roles) === 'admin') {
    const target = user.mustChangePassword
      ? '/change-password'
      : (user.defaultRoute ?? getDefaultRouteForRoles(user.roles));
    return <Navigate to={target} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setShowForgotHint(false);
    setLoading(true);
    try {
      const session = await loginWithIdentity(identifier.trim(), password, 'internal');
      const portal = getPortalForRoles(session.user.roles);
      if (portal !== 'admin') {
        await logoutIdentitySession(session).catch(() => undefined);
        setError(
          portal === 'staff'
            ? `Tài khoản nhân viên vận hành vui lòng đăng nhập tại Cổng Nhân viên (${portalUrls.staff}/login).`
            : `Tài khoản khách hàng vui lòng đăng nhập tại Cổng Khách hàng (${portalUrls.customer}/login).`,
        );
        return;
      }
      signIn(session);
      const target = session.user.mustChangePassword
        ? '/change-password'
        : (session.user.defaultRoute ?? getDefaultRouteForRoles(session.user.roles));
      navigate(target, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kết nối máy chủ xác thực.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-ink px-4 py-10">
      <img
        src="/images/brand/login-bg.webp"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full object-cover opacity-35"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/80 via-ink/60 to-ink/95" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_25%,rgba(8,14,26,0.75)_100%)]"
      />

      <div className="relative z-10 w-full max-w-[440px] rounded-2xl bg-white p-8 shadow-2xl ring-1 ring-white/10 sm:p-10">
        <div className="flex items-center gap-3">
          <img src="/images/brand/logo-lockup.webp" alt="Mekong Auto 3S" className="h-8 w-auto" />
          <span className="rounded-full border border-line bg-mist px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-muted uppercase">
            Admin Portal
          </span>
        </div>

        <p className="mt-6 text-[11px] font-bold tracking-[0.18em] text-brand-600 uppercase">Cổng Quản trị</p>
        <h1 className="mt-1.5 text-[26px] leading-tight font-extrabold tracking-tight text-ink">
          Đăng nhập Quản trị
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          Sử dụng tài khoản Quản trị hệ thống, Giám đốc hoặc Trưởng phòng kinh doanh.
        </p>

        {searchParams.get('passwordChanged') === '1' && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
            Đổi mật khẩu thành công. Vui lòng đăng nhập lại.
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {showForgotHint && (
          <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-medium text-sky-800">
            Vui lòng liên hệ Quản trị hệ thống để được hỗ trợ đặt lại mật khẩu.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-identifier" className="text-[12.5px] font-semibold text-ink-2">
              Tên đăng nhập hoặc Email
            </label>
            <div className="relative mt-1.5">
              <User size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
              <input
                id="admin-identifier"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Nhập tên đăng nhập hoặc email"
                className="h-11 w-full rounded-xl border border-line bg-white pr-4 pl-10 text-sm text-ink outline-none transition focus:border-ink"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-password" className="text-[12.5px] font-semibold text-ink-2">
              Mật khẩu
            </label>
            <div className="relative mt-1.5">
              <Lock size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                className="h-11 w-full rounded-xl border border-line bg-white pr-11 pl-10 text-sm text-ink outline-none transition focus:border-ink"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-ink"
                aria-label="Hiện/ẩn mật khẩu"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <div className="mt-1.5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowForgotHint((prev) => !prev)}
                className="text-[12px] font-medium text-muted transition hover:text-ink"
              >
                Quên mật khẩu?
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink text-sm font-bold text-white transition hover:bg-ink-2 disabled:opacity-60"
          >
            <LogIn size={16} />
            {loading ? 'Đang xác thực...' : 'Đăng nhập Admin Portal'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-muted">
          Nhân viên vận hành?{' '}
          <a href={`${portalUrls.staff}/login`} className="font-semibold text-ink underline hover:text-brand-600">
            Chuyển sang Cổng Nhân viên
          </a>
        </p>
      </div>

      <p className="relative z-10 mt-8 text-center text-[12px] text-white/45">
        © 2026 Mekong Auto 3S · Cổng Quản trị Hệ thống
      </p>
    </div>
  );
}
