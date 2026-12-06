import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  changeIdentityPassword,
  evaluatePasswordStrength,
  listSessions,
  revokeSession,
  useAuth,
} from '@mekong/auth';
import type { SessionDeviceInfo } from '@mekong/types';
import { KeyRound, Laptop, LogOut, ShieldAlert, Trash2, UserRound } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { PasswordStrengthMeter } from '../components/auth/PasswordStrengthMeter';

export function AccountPage() {
  const { user, session, signOut, signOutAll } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  const [sessions, setSessions] = useState<SessionDeviceInfo[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  const fetchSessions = useCallback(async () => {
    if (!session?.accessToken) return;
    setLoadingSessions(true);
    try {
      const list = await listSessions(session.accessToken);
      setSessions(list);
    } catch {
      // Bỏ qua lỗi tải danh sách phiên
    } finally {
      setLoadingSessions(false);
    }
  }, [session?.accessToken]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!session?.accessToken) return;
    setPwError('');
    setPwSuccess('');

    if (newPassword !== confirmPassword) {
      setPwError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (!evaluatePasswordStrength(newPassword).valid) {
      setPwError('Mật khẩu mới chưa đạt tiêu chuẩn bảo mật tối thiểu.');
      return;
    }

    setPwLoading(true);
    try {
      await changeIdentityPassword('customer', session.accessToken, currentPassword, newPassword, confirmPassword);
      setPwSuccess('Đổi mật khẩu thành công. Hệ thống sẽ đăng xuất để bạn đăng nhập lại.');
      await signOut();
      navigate('/login', { replace: true });
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu.');
    } finally {
      setPwLoading(false);
    }
  };

  const handleRevokeSession = async (sessionId: string, isCurrent: boolean) => {
    if (!session?.accessToken) return;
    if (isCurrent) {
      await signOut();
      navigate('/login', { replace: true });
      return;
    }
    await revokeSession(session.accessToken, sessionId);
    await fetchSessions();
  };

  const handleLogoutAll = async () => {
    await signOutAll();
    navigate('/login', { replace: true });
  };

  return (
    <div className="space-y-6">
      {/* 1. Thông tin tài khoản */}
      <section className="rounded-4xl border border-line bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-ink text-white">
              <UserRound size={20} />
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-ink">{user?.displayName ?? 'Khách hàng'}</h1>
              <p className="text-[13px] text-muted">
                {user?.email ?? user?.username} {user?.phone ? `· ${user.phone}` : ''}
              </p>
            </div>
          </div>
          <Badge tone="success">Đang hoạt động (CUSTOMER)</Badge>
        </div>
      </section>

      {/* 2. Đổi mật khẩu */}
      <section className="rounded-4xl border border-line bg-white p-6">
        <div className="flex items-center gap-2.5">
          <KeyRound size={18} className="text-ink" />
          <h2 className="text-lg font-extrabold text-ink">Đổi mật khẩu</h2>
        </div>
        <p className="mt-1 text-[13px] text-muted">
          Sau khi đổi mật khẩu, tất cả các phiên đăng nhập khác sẽ tự động bị thu hồi.
        </p>

        <form onSubmit={handleChangePassword} className="mt-5 max-w-md space-y-3.5">
          <div>
            <label className="text-[12px] font-semibold text-ink-2">Mật khẩu hiện tại</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-line px-3 text-[13.5px] focus:border-ink focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="text-[12px] font-semibold text-ink-2">Mật khẩu mới</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-line px-3 text-[13.5px] focus:border-ink focus:outline-none"
              required
            />
            <PasswordStrengthMeter password={newPassword} />
          </div>
          <div>
            <label className="text-[12px] font-semibold text-ink-2">Xác nhận mật khẩu mới</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-line px-3 text-[13.5px] focus:border-ink focus:outline-none"
              required
            />
          </div>

          {pwError ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-600">{pwError}</p> : null}
          {pwSuccess ? (
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[12px] text-emerald-700">{pwSuccess}</p>
          ) : null}

          <Button type="submit" disabled={pwLoading}>
            {pwLoading ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}
          </Button>
        </form>
      </section>

      {/* 3. Quản lý phiên & thiết bị */}
      <section className="rounded-4xl border border-line bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Laptop size={18} className="text-ink" />
            <h2 className="text-lg font-extrabold text-ink">Thiết bị &amp; Phiên đăng nhập</h2>
          </div>
          <button
            type="button"
            onClick={handleLogoutAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-[12.5px] font-bold text-red-600 hover:bg-red-100"
          >
            <ShieldAlert size={15} />
            Đăng xuất tất cả thiết bị
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {loadingSessions ? (
            <p className="text-[13px] text-muted">Đang tải danh sách phiên…</p>
          ) : sessions.length === 0 ? (
            <p className="text-[13px] text-muted">Chưa có phiên nào được ghi nhận.</p>
          ) : (
            sessions.map((item) => (
              <div
                key={item.sessionId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-3.5"
              >
                <div>
                  <p className="text-[13.5px] font-bold text-ink">
                    {item.deviceInfo}{' '}
                    {item.current ? <span className="ml-1.5 text-[11px] font-semibold text-emerald-600">(Hiện tại)</span> : null}
                  </p>
                  <p className="text-[12px] text-muted">
                    IP: {item.ipAddress} · Tạo lúc: {item.createdAt.slice(0, 19).replace('T', ' ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevokeSession(item.sessionId, item.current)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-mist"
                >
                  {item.current ? <LogOut size={13} /> : <Trash2 size={13} />}
                  {item.current ? 'Đăng xuất' : 'Thu hồi'}
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
