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
    if (!session) return;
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
        <h1 className="mt-5 text-2xl font-extrabold text-ink">Đổi mật khẩu</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          Mật khẩu mới cần ít nhất 12 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <PasswordField
            id="current-password"
            label="Mật khẩu hiện tại"
            value={currentPassword}
            onChange={setCurrentPassword}
            visible={showPassword}
          />
          <PasswordField
            id="new-password"
            label="Mật khẩu mới"
            value={newPassword}
            onChange={setNewPassword}
            visible={showPassword}
            minLength={12}
          />
          <PasswordField
            id="confirm-password"
            label="Xác nhận mật khẩu mới"
            value={confirmPassword}
            onChange={setConfirmPassword}
            visible={showPassword}
            minLength={12}
          />

          <label className="flex items-center gap-2 text-[12px] font-medium text-muted">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(event) => setShowPassword(event.target.checked)}
              className="size-3.5 accent-ink"
            />
            {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
            Hiện mật khẩu
          </label>

          {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-600">{error}</p> : null}

          <button
            type="submit"
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink text-[13.5px] font-bold text-white disabled:opacity-60"
          >
            <KeyRound size={16} />
            {loading ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}
          </button>
        </form>
      </div>
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  visible,
  minLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  minLength?: number;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-[12.5px] font-semibold text-ink">
        {label}
      </label>
      <div className="relative mt-1.5">
        <Lock size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          minLength={minLength}
          maxLength={128}
          required
          autoComplete={id === 'current-password' ? 'current-password' : 'new-password'}
          className="h-11 w-full rounded-xl border border-line bg-white pr-3 pl-10 text-[13.5px] text-ink focus:border-ink focus:outline-none"
        />
      </div>
    </div>
  );
}
