import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Lock, LogIn, ShieldCheck, User } from 'lucide-react';
import { portalUrls } from '@mekong/api-client';
import { getDefaultRouteForRoles, getPortalForRoles, loginWithIdentity, logoutWithSession, useAuth } from '@mekong/auth';

const ADMIN_DEMO_ACCOUNTS = [
  { label: 'Admin Hệ thống', username: 'admin.system', role: 'SYSTEM_ADMIN' },
  { label: 'Giám đốc ĐL', username: 'gm.director', role: 'GENERAL_MANAGER' },
  { label: 'TP Kinh doanh', username: 'sales.manager', role: 'SALES_MANAGER' },
];

export function LoginPage() {
  const { isAuthenticated, isInitializing, user, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    setLoading(true);
    try {
      const session = await loginWithIdentity(identifier.trim(), password, 'internal');
      const portal = getPortalForRoles(session.user.roles);
      if (portal !== 'admin') {
        await logoutWithSession(session);
        if (portal === 'staff') {
          setError(
            portalUrls.staff
              ? `Tài khoản nhân viên vận hành vui lòng đăng nhập tại Cổng Nhân viên (${portalUrls.staff}/login).`
              : 'Tài khoản nhân viên vận hành vui lòng đăng nhập tại Cổng Nhân viên.',
          );
        } else {
          setError(
            portalUrls.customer
              ? `Tài khoản khách hàng vui lòng đăng nhập tại Cổng Khách hàng (${portalUrls.customer}/login).`
              : 'Tài khoản khách hàng vui lòng đăng nhập tại Cổng Khách hàng.',
          );
        }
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
    <div className="grid min-h-screen bg-mist lg:grid-cols-[1.05fr_1fr]">
      <div className="hidden flex-col justify-between bg-ink p-10 text-white lg:flex">
        <div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold tracking-wider uppercase">
            <ShieldCheck size={15} /> Mekong Auto 3S · Admin Portal
          </div>
          <p className="mt-8 text-[11px] font-bold tracking-[0.22em] text-white/50 uppercase">
            Cổng Quản trị & Điều hành Đại lý
          </p>
          <h1 className="mt-3 text-3xl leading-tight font-extrabold tracking-tight">
            Tách biệt phân quyền,
            <br />
            kiểm soát tập trung.
          </h1>
          <p className="mt-4 max-w-md text-[13.5px] leading-relaxed text-white/70">
            Dành riêng cho Quản trị hệ thống, Giám đốc đại lý và Trưởng phòng kinh doanh. Các vai trò tác nghiệp xưởng/bán hàng/kho sử dụng Cổng Nhân viên riêng biệt.
          </p>
        </div>

        <div>
          <p className="mb-2.5 text-[11px] font-bold tracking-[0.14em] text-white/50 uppercase">
            Chọn nhanh tên đăng nhập Quản trị
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {ADMIN_DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                onClick={() => {
                  setIdentifier(acc.username);
                  setError('');
                }}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left transition hover:bg-white/10"
              >
                <p className="text-[12px] font-bold text-white">{acc.label}</p>
                <p className="font-mono text-[10.5px] text-white/60">{acc.username}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-sm">
          <p className="text-[11px] font-bold tracking-[0.18em] text-brand-600 uppercase">Admin Portal</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Đăng nhập Quản trị</h2>
          <p className="mt-2 text-[13px] text-muted">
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
                  placeholder="admin.system"
                  className="h-11 w-full rounded-xl border border-line bg-white pr-4 pl-10 text-sm text-ink outline-none focus:border-ink"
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
                  className="h-11 w-full rounded-xl border border-line bg-white pr-11 pl-10 text-sm text-ink outline-none focus:border-ink"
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

          {portalUrls.staff && (
            <p className="mt-6 text-center text-xs text-muted">
              Nhân viên vận hành?{' '}
              <a href={`${portalUrls.staff}/login`} className="font-semibold text-ink underline">
                Chuyển sang Staff Portal
              </a>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
