import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  evaluatePasswordStrength,
  forgotCustomerPassword,
  resetCustomerPassword,
} from '@mekong/auth';
import { ArrowLeft, CheckCircle2, KeyRound, Lock, Mail } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Logo } from '../components/site/Logo';
import { PasswordStrengthMeter } from '../components/auth/PasswordStrengthMeter';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await forgotCustomerPassword(identifier.trim());
      setDevOtpHint(res.devOtp ?? '');
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi yêu cầu khôi phục.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (!evaluatePasswordStrength(newPassword).valid) {
      setError('Mật khẩu mới chưa đạt tiêu chuẩn bảo mật tối thiểu.');
      return;
    }

    setLoading(true);
    try {
      await resetCustomerPassword({
        identifier: identifier.trim(),
        otp: otp.trim(),
        newPassword,
        confirmPassword,
      });
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đặt lại mật khẩu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-mist px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-line bg-white p-7 shadow-sm">
        <Link to="/customer" className="inline-block">
          <Logo className="h-8" />
        </Link>

        <div className="mt-6 inline-flex size-10 items-center justify-center rounded-xl bg-mist text-ink">
          <KeyRound size={18} />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-ink">Khôi phục mật khẩu</h1>

        {step === 'request' ? (
          <>
            <p className="mt-1.5 text-[13px] text-muted">
              Nhập email hoặc số điện thoại đã đăng ký để nhận mã OTP đặt lại mật khẩu.
            </p>
            <form onSubmit={handleRequestOtp} className="mt-5 space-y-4">
              <div className="relative">
                <Mail size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="h-11 w-full rounded-xl border border-line pr-3 pl-10 text-[13.5px] focus:border-ink focus:outline-none"
                  placeholder="Email hoặc số điện thoại"
                  required
                />
              </div>

              {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-600">{error}</p> : null}

              <Button type="submit" full size="lg" disabled={loading}>
                {loading ? 'Đang gửi…' : 'Gửi mã OTP khôi phục'}
              </Button>
            </form>
          </>
        ) : (
          <>
            <p className="mt-1.5 text-[13px] text-muted">
              Nếu tài khoản hợp lệ, mã OTP đã được gửi. Vui lòng nhập OTP và mật khẩu mới.
            </p>

            {devOtpHint ? (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-800">
                <CheckCircle2 size={14} className="mr-1 inline" />
                Mã OTP môi trường Dev: <strong className="font-mono">{devOtpHint}</strong>
              </div>
            ) : null}

            <form onSubmit={handleReset} className="mt-5 space-y-3.5">
              <div>
                <label className="text-[12px] font-semibold text-ink-2">Mã OTP (6 chữ số)</label>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="mt-1 h-11 w-full rounded-xl border border-line text-center font-mono text-lg font-bold tracking-[0.35em] focus:border-ink focus:outline-none"
                  placeholder="000000"
                  required
                />
              </div>

              <div>
                <label className="text-[12px] font-semibold text-ink-2">Mật khẩu mới</label>
                <div className="relative mt-1">
                  <Lock size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line pr-3 pl-10 text-[13.5px] focus:border-ink focus:outline-none"
                    placeholder="Tối thiểu 12 ký tự"
                    required
                  />
                </div>
                <PasswordStrengthMeter password={newPassword} />
              </div>

              <div>
                <label className="text-[12px] font-semibold text-ink-2">Xác nhận mật khẩu mới</label>
                <div className="relative mt-1">
                  <Lock size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line pr-3 pl-10 text-[13.5px] focus:border-ink focus:outline-none"
                    placeholder="Nhập lại mật khẩu mới"
                    required
                  />
                </div>
              </div>

              {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-600">{error}</p> : null}

              <Button type="submit" full size="lg" disabled={loading}>
                {loading ? 'Đang cập nhật…' : 'Đặt lại mật khẩu'}
              </Button>
            </form>
          </>
        )}

        <Link to="/login" className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted hover:text-ink">
          <ArrowLeft size={14} /> Quay lại đăng nhập
        </Link>
      </div>
    </div>
  );
}
