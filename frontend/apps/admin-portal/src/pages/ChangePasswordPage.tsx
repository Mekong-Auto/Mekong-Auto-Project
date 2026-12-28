import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, LogOut } from 'lucide-react';
import { changeIdentityPassword, getDefaultRouteForRoles, useAuth } from '@mekong/auth';

export function ChangePasswordPage() {
  const { session, user, isInitializing, signOut } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (isInitializing) return null;
  if (!session) {
    return <Navigate to="/login" replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    try {
      await changeIdentityPassword('internal', session.accessToken, currentPassword, newPassword);
      await signOut();
      navigate('/login?passwordChanged=1', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể đổi mật khẩu.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const homeRoute = user ? (user.defaultRoute ?? getDefaultRouteForRoles(user.roles)) : '/admin';

  const isForced = Boolean(user?.mustChangePassword);

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-ink px-4 py-10 ${
        isForced ? 'min-h-screen' : 'min-h-[calc(100vh-4rem)] rounded-2xl'
      }`}
    >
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
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/images/brand/logo-lockup.webp" alt="Mekong Auto 3S" className="h-8 w-auto" />
            <span className="rounded-full border border-line bg-mist px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-muted uppercase">
              Admin Portal
            </span>
          </div>
          {user?.username && (
            <span className="truncate rounded-full bg-mist px-2.5 py-1 font-mono text-[11px] font-semibold text-ink">
              {user.username}
            </span>
          )}
        </div>

        <p className="mt-6 text-[11px] font-bold tracking-[0.18em] text-brand-600 uppercase">
          Bảo mật tài khoản
        </p>
        <h1 className="mt-1.5 text-[26px] leading-tight font-extrabold tracking-tight text-ink">
          Đổi mật khẩu Quản trị
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          Mật khẩu mới cần ít nhất 12 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="current-password" className="text-[12.5px] font-semibold text-ink-2">
              Mật khẩu hiện tại
            </label>
            <div className="relative mt-1.5">
              <Lock size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
              <input
                id="current-password"
                type={showCurrent ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Nhập mật khẩu hiện tại"
                className="h-11 w-full rounded-xl border border-line bg-white pr-11 pl-10 text-sm text-ink outline-none transition focus:border-ink"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((p) => !p)}
                aria-label="Hiện/ẩn mật khẩu hiện tại"
                className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-ink"
              >
                {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="new-password" className="text-[12.5px] font-semibold text-ink-2">
              Mật khẩu mới
            </label>
            <div className="relative mt-1.5">
              <Lock size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
              <input
                id="new-password"
                type={showNew ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 12 ký tự"
                className="h-11 w-full rounded-xl border border-line bg-white pr-11 pl-10 text-sm text-ink outline-none transition focus:border-ink"
              />
              <button
                type="button"
                onClick={() => setShowNew((p) => !p)}
                aria-label="Hiện/ẩn mật khẩu mới"
                className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-ink"
              >
                {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirm-password" className="text-[12.5px] font-semibold text-ink-2">
              Xác nhận mật khẩu mới
            </label>
            <div className="relative mt-1.5">
              <Lock size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
              <input
                id="confirm-password"
                type={showConfirm ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className="h-11 w-full rounded-xl border border-line bg-white pr-11 pl-10 text-sm text-ink outline-none transition focus:border-ink"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((p) => !p)}
                aria-label="Hiện/ẩn xác nhận mật khẩu mới"
                className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-ink"
              >
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink text-sm font-bold text-white transition hover:bg-ink-2 disabled:opacity-60"
          >
            <KeyRound size={16} />
            {loading ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-line pt-4 text-xs text-muted">
          {!user?.mustChangePassword ? (
            <Link
              to={homeRoute}
              className="inline-flex items-center gap-1.5 font-semibold text-ink hover:text-brand-600"
            >
              <ArrowLeft size={14} /> Quay lại hệ thống
            </Link>
          ) : (
            <span>Bắt buộc đổi mật khẩu lần đầu</span>
          )}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 font-semibold text-muted hover:text-red-600"
          >
            <LogOut size={14} /> Đăng xuất
          </button>
        </div>
      </div>
    </div>
  );
}
