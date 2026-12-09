import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  evaluatePasswordStrength,
  registerCustomer,
  resendCustomerOtp,
  useAuth,
  verifyCustomerOtp,
} from '@mekong/auth';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Logo } from '../components/site/Logo';
import { PasswordStrengthMeter } from '../components/auth/PasswordStrengthMeter';

export function RegisterPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  if (isAuthenticated) {
    return <Navigate to="/customer/garage" replace />;
  }

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!acceptedTerms) {
      setError('Vui lòng đồng ý điều khoản và chính sách sử dụng.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (!evaluatePasswordStrength(password).valid) {
      setError('Mật khẩu chưa đạt tiêu chuẩn tối thiểu 12 ký tự và độ phức tạp.');
      return;
    }

    setLoading(true);
    try {
      const res = await registerCustomer({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        confirmPassword,
        acceptedTerms,
      });
      setDevOtpHint(res.devOtp ?? '');
      setCooldown(60);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng ký tài khoản.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await verifyCustomerOtp(email.trim(), otp.trim());
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mã OTP không chính xác.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setError('');
    setInfo('');
    try {
      const res = await resendCustomerOtp(email.trim());
      if (res.devOtp) setDevOtpHint(res.devOtp);
      setCooldown(60);
      setInfo('Đã gửi lại mã OTP mới.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thể gửi lại mã OTP.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-mist px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-line bg-white p-7 shadow-sm">
        <Link to="/customer" className="inline-block">
          <Logo className="h-8" />
        </Link>

        {step === 'form' ? (
          <>
            <h1 className="mt-6 text-2xl font-extrabold text-ink">Đăng ký tài khoản Khách hàng</h1>
            <p className="mt-1.5 text-[13px] text-muted">
              Tạo tài khoản để theo dõi xe, đặt lịch bảo dưỡng và sổ bảo hành điện tử.
            </p>

            <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
              <div>
                <label htmlFor="fullName" className="text-[12px] font-semibold text-ink-2">
                  Họ và tên
                </label>
                <div className="relative mt-1">
                  <UserRound size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                  <input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line pr-3 pl-10 text-[13.5px] focus:border-ink focus:outline-none"
                    placeholder="Nguyễn Văn An"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="text-[12px] font-semibold text-ink-2">
                  Email
                </label>
                <div className="relative mt-1">
                  <Mail size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line pr-3 pl-10 text-[13.5px] focus:border-ink focus:outline-none"
                    placeholder="ban@example.com"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-phone" className="text-[12px] font-semibold text-ink-2">
                  Số điện thoại
                </label>
                <div className="relative mt-1">
                  <Phone size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                  <input
                    id="reg-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line pr-3 pl-10 text-[13.5px] focus:border-ink focus:outline-none"
                    placeholder="0909123456"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-password" className="text-[12px] font-semibold text-ink-2">
                  Mật khẩu
                </label>
                <div className="relative mt-1">
                  <Lock size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line pr-10 pl-10 text-[13.5px] focus:border-ink focus:outline-none"
                    placeholder="Tối thiểu 12 ký tự"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-muted hover:text-ink"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <PasswordStrengthMeter password={password} />
              </div>

              <div>
                <label htmlFor="reg-confirm" className="text-[12px] font-semibold text-ink-2">
                  Xác nhận mật khẩu
                </label>
                <div className="relative mt-1">
                  <Lock size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                  <input
                    id="reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line pr-3 pl-10 text-[13.5px] focus:border-ink focus:outline-none"
                    placeholder="Nhập lại mật khẩu"
                    required
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2 pt-1 text-[12px] text-muted">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 size-4 rounded border-line accent-ink"
                />
                <span>Tôi đồng ý với Điều khoản sử dụng và Chính sách bảo mật của Mekong Auto 3S.</span>
              </label>

              {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-600">{error}</p> : null}

              <Button type="submit" full size="lg" disabled={loading}>
                {loading ? 'Đang tạo tài khoản…' : 'Đăng ký'}
                <ArrowRight size={16} />
              </Button>
            </form>

            <p className="mt-5 text-center text-[12.5px] text-muted">
              Đã có tài khoản?{' '}
              <Link to="/login" className="font-semibold text-ink hover:text-brand-600">
                Đăng nhập
              </Link>
            </p>
          </>
        ) : (
          <>
            <div className="mt-6 inline-flex size-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <ShieldCheck size={22} />
            </div>
            <h1 className="mt-4 text-2xl font-extrabold text-ink">Xác minh tài khoản OTP</h1>
            <p className="mt-1.5 text-[13px] text-muted">
              Nhập mã OTP 6 chữ số đã gửi tới <strong>{email}</strong> (có hiệu lực 5 phút).
            </p>

            {devOtpHint ? (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-800">
                <CheckCircle2 size={14} className="mr-1 inline" />
                Mã OTP môi trường Dev: <strong className="font-mono">{devOtpHint}</strong>
              </div>
            ) : null}

            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              <input
                type="text"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                className="h-12 w-full rounded-xl border border-line text-center font-mono text-xl font-bold tracking-[0.4em] focus:border-ink focus:outline-none"
                placeholder="000000"
                required
              />

              {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-600">{error}</p> : null}
              {info ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[12px] text-emerald-700">{info}</p> : null}

              <Button type="submit" full size="lg" disabled={loading}>
                {loading ? 'Đang xác minh…' : 'Xác nhận kích hoạt'}
              </Button>
            </form>

            <div className="mt-4 flex items-center justify-between text-[12px] text-muted">
              <button
                type="button"
                onClick={handleResend}
                disabled={cooldown > 0}
                className="font-semibold text-ink disabled:opacity-50"
              >
                {cooldown > 0 ? `Gửi lại mã sau ${cooldown}s` : 'Gửi lại mã OTP'}
              </button>
              <Link to="/login" className="font-semibold text-brand-600">
                Về trang đăng nhập
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
