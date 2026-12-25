import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  evaluatePasswordStrength,
  registerCustomer,
  resendCustomerOtp,
  useAuth,
  verifyCustomerOtp,
} from '@mekong/auth';
import { ArrowRight, Check, Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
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
      await registerCustomer({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        confirmPassword,
        acceptedTerms,
      });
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
      await resendCustomerOtp(email.trim());
      setCooldown(60);
      setInfo('Đã gửi lại mã OTP mới qua email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thể gửi lại mã OTP.');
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
              Đồng hành cùng chiếc xe
              <br />
              trên mọi hành trình.
            </p>
            <ul className="mt-6 space-y-2.5">
              {[
                'Đặt lịch bảo dưỡng và sửa chữa trực tuyến 24/7',
                'Lưu trữ lịch sử dịch vụ và sổ bảo hành điện tử theo VIN',
                'Nhận thông báo tiến độ xưởng và ưu đãi chính hãng',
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

      <div className="flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-sm">
          <Link to="/customer" className="inline-block lg:hidden">
            <Logo className="h-9" />
          </Link>

          {step === 'form' ? (
            <>
              <h1 className="mt-8 text-3xl font-extrabold tracking-tight text-ink lg:mt-0">Đăng ký tài khoản</h1>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                Tạo tài khoản để theo dõi xe, đặt lịch bảo dưỡng và sổ bảo hành điện tử.
              </p>

              <form onSubmit={handleRegister} className="mt-6 space-y-3.5">
                <div>
                  <label htmlFor="fullName" className="text-[12.5px] font-semibold text-ink-2">
                    Họ và tên
                  </label>
                  <div className="relative mt-1.5">
                    <UserRound size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="h-12 w-full rounded-2xl border border-line bg-white pr-4 pl-11 text-[14px] text-ink focus:border-ink focus:outline-none"
                      placeholder="Nguyễn Văn An"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-email" className="text-[12.5px] font-semibold text-ink-2">
                    Email
                  </label>
                  <div className="relative mt-1.5">
                    <Mail size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                    <input
                      id="reg-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-12 w-full rounded-2xl border border-line bg-white pr-4 pl-11 text-[14px] text-ink focus:border-ink focus:outline-none"
                      placeholder="ban@example.com"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-phone" className="text-[12.5px] font-semibold text-ink-2">
                    Số điện thoại
                  </label>
                  <div className="relative mt-1.5">
                    <Phone size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                    <input
                      id="reg-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="h-12 w-full rounded-2xl border border-line bg-white pr-4 pl-11 text-[14px] text-ink focus:border-ink focus:outline-none"
                      placeholder="0909123456"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-password" className="text-[12.5px] font-semibold text-ink-2">
                    Mật khẩu
                  </label>
                  <div className="relative mt-1.5">
                    <Lock size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-12 w-full rounded-2xl border border-line bg-white pr-11 pl-11 text-[14px] text-ink focus:border-ink focus:outline-none"
                      placeholder="Tối thiểu 12 ký tự"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute top-1/2 right-3 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-mist"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <PasswordStrengthMeter password={password} />
                </div>

                <div>
                  <label htmlFor="reg-confirm" className="text-[12.5px] font-semibold text-ink-2">
                    Xác nhận mật khẩu
                  </label>
                  <div className="relative mt-1.5">
                    <Lock size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="h-12 w-full rounded-2xl border border-line bg-white pr-4 pl-11 text-[14px] text-ink focus:border-ink focus:outline-none"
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

                {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] font-medium text-red-600">{error}</p> : null}

                <Button type="submit" full size="lg" disabled={loading}>
                  {loading ? 'Đang tạo tài khoản…' : 'Đăng ký'}
                  <ArrowRight size={17} />
                </Button>
              </form>

              <p className="mt-6 text-[12.5px] text-muted">
                Đã có tài khoản?{' '}
                <Link to="/login" className="font-semibold text-ink hover:text-brand-600">
                  Đăng nhập
                </Link>
              </p>
            </>
          ) : (
            <>
              <div className="mt-8 inline-flex size-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 lg:mt-0">
                <ShieldCheck size={22} />
              </div>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">Xác minh OTP</h1>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                Mã OTP 6 chữ số đã được gửi tới email <strong>{email}</strong> (có hiệu lực 5 phút). Vui lòng kiểm tra hộp thư đến hoặc thư mục Spam.
              </p>

              <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="h-12 w-full rounded-2xl border border-line bg-white text-center font-mono text-xl font-bold tracking-[0.4em] text-ink focus:border-ink focus:outline-none"
                  placeholder="000000"
                  required
                />

                {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] font-medium text-red-600">{error}</p> : null}
                {info ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-700">{info}</p> : null}

                <Button type="submit" full size="lg" disabled={loading}>
                  {loading ? 'Đang xác minh…' : 'Xác nhận kích hoạt'}
                  <ArrowRight size={17} />
                </Button>
              </form>

              <div className="mt-5 flex items-center justify-between text-[12.5px] text-muted">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0}
                  className="font-semibold text-ink hover:text-brand-600 disabled:opacity-50"
                >
                  {cooldown > 0 ? `Gửi lại mã sau ${cooldown}s` : 'Gửi lại mã OTP'}
                </button>
                <Link to="/login" className="font-semibold text-brand-600 hover:underline">
                  Về trang đăng nhập
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
