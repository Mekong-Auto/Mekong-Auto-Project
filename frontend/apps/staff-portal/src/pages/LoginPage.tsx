import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Lock, LogIn, User } from 'lucide-react';
import { portalUrls } from '@mekong/api-client';
import { getDefaultRouteForRoles, getPortalForRoles, loginWithIdentity, logoutWithSession, useAuth } from '@mekong/auth';

const DEMO_ACCOUNTS = [
  { label: 'Tư vấn bán xe', username: 'sales.staff01', role: 'CAR_SALES_STAFF' },
  { label: 'Cố vấn dịch vụ', username: 'service.advisor', role: 'SERVICE_ADVISOR' },
  { label: 'Chuyên viên bảo hành', username: 'warranty', role: 'WARRANTY_SPECIALIST' },
  { label: 'Quản đốc / QC', username: 'foreman.qc', role: 'FOREMAN_QC' },
  { label: 'Kỹ thuật viên', username: 'tech.staff01', role: 'TECHNICIAN' },
  { label: 'Thủ kho xe (PDI)', username: 'vehicle.wh', role: 'VEHICLE_WAREHOUSE' },
  { label: 'Thủ kho phụ tùng', username: 'parts.wh', role: 'WAREHOUSE_STAFF' },
  { label: 'Kế toán / Thủ quỹ', username: 'finance.cashier', role: 'FINANCE_CASHIER' },
  { label: 'Quản trị hệ thống', username: 'admin.system', role: 'SYSTEM_ADMIN' },
  { label: 'Tổng giám đốc', username: 'gm.director', role: 'GENERAL_MANAGER' },
  { label: 'Quản lý bán xe', username: 'sales.manager', role: 'SALES_MANAGER' },
];

export function LoginPage() {
  const { isAuthenticated, isInitializing, user, signIn } = useAuth();
  const hasDedicatedAdminPortal = Boolean(portalUrls.admin);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (isInitializing) return null;

  if (isAuthenticated && user) {
    const portal = getPortalForRoles(user.roles);
    const allowedInStaff = portal === 'staff' || (portal === 'admin' && !hasDedicatedAdminPortal);
    if (allowedInStaff) {
      const target = user.mustChangePassword
        ? '/change-password'
        : (user.defaultRoute ?? getDefaultRouteForRoles(user.roles));
      if (!target.startsWith('/customer') && (!hasDedicatedAdminPortal || !target.startsWith('/admin'))) {
        return <Navigate to={target} replace />;
      }
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const session = await loginWithIdentity(identifier.trim(), password, 'internal');
      const portal = getPortalForRoles(session.user.roles);
      const allowedInStaff = portal === 'staff' || (portal === 'admin' && !hasDedicatedAdminPortal);
      if (!allowedInStaff) {
        await logoutWithSession(session);
        if (portal === 'admin') {
          setError(
            portalUrls.admin
              ? `Tài khoản Quản trị / Quản lý vui lòng đăng nhập tại Cổng Quản trị (${portalUrls.admin}/login).`
              : 'Tài khoản Quản trị / Quản lý vui lòng đăng nhập tại Cổng Quản trị.',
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
          <img src="/images/brand/logo-lockup-light.webp" alt="Mekong Auto 3S" className="h-8 w-auto" />
          <p className="mt-8 text-[11px] font-bold tracking-[0.22em] text-white/50 uppercase">
            Cổng Nghiệp vụ Nội bộ 3S
          </p>
          <h1 className="mt-3 text-3xl leading-tight font-extrabold tracking-tight">
            Đăng nhập một cửa,
            <br />
            phân luồng đúng vai trò.
          </h1>
          <p className="mt-4 max-w-md text-[13.5px] leading-relaxed text-white/70">
            Hệ thống tự động nhận diện vai trò từ Identity Service (JWT RS256) và điều hướng trực tiếp vào phân hệ tác nghiệp tương ứng.
          </p>
        </div>

        <div>
          <p className="mb-2.5 text-[11px] font-bold tracking-[0.14em] text-white/50 uppercase">
            Chọn nhanh tên đăng nhập mẫu
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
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
          <h2 className="text-2xl font-extrabold text-ink">Đăng nhập nhân sự</h2>
          <p className="mt-1.5 text-[13px] text-muted">
            Sử dụng tài khoản nội bộ được cấp bởi quản trị hệ thống.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {searchParams.get('passwordChanged') === '1' ? (
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-700">
                Đổi mật khẩu thành công. Vui lòng đăng nhập lại.
              </p>
            ) : null}
            <div>
              <label htmlFor="identifier" className="text-[12.5px] font-semibold text-ink">
                Tên đăng nhập hoặc Email
              </label>
              <div className="relative mt-1.5">
                <User size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                <input
                  id="identifier"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="h-11 w-full rounded-xl border border-line bg-white pr-3 pl-10 text-[13.5px] text-ink focus:border-ink focus:outline-none"
                  placeholder="vd: sales.staff01"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="text-[12.5px] font-semibold text-ink">
                Mật khẩu
              </label>
              <div className="relative mt-1.5">
                <Lock size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-xl border border-line bg-white pr-10 pl-10 text-[13.5px] text-ink focus:border-ink focus:outline-none"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error ? (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] font-medium text-red-600">{error}</p>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink text-[13.5px] font-bold text-white transition hover:bg-ink/90 disabled:opacity-60"
            >
              <LogIn size={16} />
              {loading ? 'Đang xác thực…' : 'Đăng nhập'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
