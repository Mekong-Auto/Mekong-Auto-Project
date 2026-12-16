import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { changeIdentityPassword, useAuth } from '@mekong/auth';

export function ChangePasswordPage() {
  const { session, isInitializing, signOut } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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

  return (
    <div className="flex min-h-screen items-center justify-center bg-mist px-6 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-7 shadow-sm">
        <span className="inline-flex size-11 items-center justify-center rounded-xl bg-ink text-white">
          <KeyRound size={20} />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold text-ink">Đổi mật khẩu Quản trị</h1>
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
            <label className="text-xs font-semibold text-ink-2">Mật khẩu hiện tại</label>
            <div className="relative mt-1">
              <Lock size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="h-10 w-full rounded-xl border border-line pr-10 pl-9 text-sm outline-none focus:border-ink"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-ink-2">Mật khẩu mới</label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-line px-3.5 text-sm outline-none focus:border-ink"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-ink-2">Xác nhận mật khẩu mới</label>
            <div className="relative mt-1">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-10 w-full rounded-xl border border-line pr-10 pl-3.5 text-sm outline-none focus:border-ink"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-muted"
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="h-10 w-full rounded-xl bg-ink text-sm font-bold text-white hover:bg-ink-2 disabled:opacity-60"
          >
            {loading ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
          </button>
        </form>
      </div>
    </div>
  );
}
