import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  evaluatePasswordStrength,
  forgotCustomerPassword,
  resetCustomerPassword,
} from '@mekong/auth';
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react';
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
  const [showPassword, setShowPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await forgotCustomerPassword(identifier.trim());
      setCooldown(60);
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi yêu cầu khôi phục.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0) return;
    setError('');
    setInfo('');
    try {
      await forgotCustomerPassword(identifier.trim());
      setCooldown(60);
      setInfo('Đã gửi lại mã OTP mới qua email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thể gửi lại mã OTP.');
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
              Khôi phục quyền truy cập
              <br />
              nhanh chóng, an toàn.
            </p>
            <ul className="mt-6 space-y-2.5">
              {[
                'Xác thực bằng mã OTP 6 chữ số gửi qua email',
                'Mã bảo mật hiệu lực 5 phút, tự động vô hiệu hóa sau khi dùng',
                'Bảo vệ thông tin xe, lịch bảo dưỡng và hồ sơ bảo hành',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-[13px] text-white/70">
                  <Check size={15} className="shrink-0 text-brand-300" />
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

          <div className="mt-8 inline-flex size-11 items-center justify-center rounded-2xl bg-mist text-ink lg:mt-0">
            <KeyRound size={19} />
          </div>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">Khôi phục mật khẩu</h1>

          {step === 'request' ? (
            <>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                Nhập email hoặc số điện thoại đã đăng ký để nhận mã OTP đặt lại mật khẩu.
              </p>

              <form onSubmit={handleRequestOtp} className="mt-7 space-y-4">
                <div>
                  <label htmlFor="forgot-identifier" className="text-[12.5px] font-semibold text-ink-2">
                    Email hoặc Số điện thoại
                  </label>
                  <div className="relative mt-1.5">
                    <Mail size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                    <input
                      id="forgot-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="h-12 w-full rounded-2xl border border-line bg-white pr-4 pl-11 text-[14px] text-ink focus:border-ink focus:outline-none"
                      placeholder="Email hoặc số điện thoại"
                      required
                    />
                  </div>
                </div>

                {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] font-medium text-red-600">{error}</p> : null}

                <Button type="submit" full size="lg" disabled={loading}>
                  {loading ? 'Đang gửi…' : 'Gửi mã OTP khôi phục'}
                  <ArrowRight size={17} />
                </Button>
              </form>
            </>
          ) : (
            <>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                Nếu tài khoản hợp lệ, mã OTP 6 chữ số đã được gửi tới email đăng ký (hiệu lực 5 phút). Vui lòng kiểm tra hộp thư đến hoặc thư mục Spam.
              </p>

              {info ? (
                <p className="mt-4 rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-700">
                  {info}
                </p>
              ) : null}

              <form onSubmit={handleReset} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="forgot-otp" className="text-[12.5px] font-semibold text-ink-2">
                    Mã OTP (6 chữ số)
                  </label>
                  <input
                    id="forgot-otp"
                    type="text"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    className="mt-1.5 h-12 w-full rounded-2xl border border-line bg-white text-center font-mono text-lg font-bold tracking-[0.35em] text-ink focus:border-ink focus:outline-none"
                    placeholder="000000"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="forgot-new-password" className="text-[12.5px] font-semibold text-ink-2">
                    Mật khẩu mới
                  </label>
                  <div className="relative mt-1.5">
                    <Lock size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                    <input
                      id="forgot-new-password"
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="h-12 w-full rounded-2xl border border-line bg-white pr-11 pl-11 text-[14px] text-ink focus:border-ink focus:outline-none"
                      placeholder="Tối thiểu 12 ký tự"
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
                  <PasswordStrengthMeter password={newPassword} />
                </div>

                <div>
                  <label htmlFor="forgot-confirm-password" className="text-[12.5px] font-semibold text-ink-2">
                    Xác nhận mật khẩu mới
                  </label>
                  <div className="relative mt-1.5">
                    <Lock size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                    <input
                      id="forgot-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="h-12 w-full rounded-2xl border border-line bg-white pr-4 pl-11 text-[14px] text-ink focus:border-ink focus:outline-none"
                      placeholder="Nhập lại mật khẩu mới"
                      required
                    />
                  </div>
                </div>

                {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] font-medium text-red-600">{error}</p> : null}

                <Button type="submit" full size="lg" disabled={loading}>
                  {loading ? 'Đang cập nhật…' : 'Đặt lại mật khẩu'}
                  <ArrowRight size={17} />
                </Button>
              </form>

              <div className="mt-4 flex items-center justify-between text-[12px] text-muted">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={cooldown > 0}
                  className="font-semibold text-ink hover:text-brand-600 disabled:opacity-50"
                >
                  {cooldown > 0 ? `Gửi lại mã sau ${cooldown}s` : 'Gửi lại mã OTP'}
                </button>
              </div>
            </>
          )}

          <p className="mt-6 text-[12.5px] text-muted">
            <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-ink hover:text-brand-600">
              <ArrowLeft size={14} /> Quay lại đăng nhập
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
