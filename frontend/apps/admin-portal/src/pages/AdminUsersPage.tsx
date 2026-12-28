import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiEndpoints } from '@mekong/api-client';
import { normalizeRole, useAuth, type Role } from '@mekong/auth';
import { KeyRound, Lock, Plus, RefreshCw, Shield, Unlock, UserCheck, UserMinus } from 'lucide-react';

const ROLE_DISPLAY: Record<Role, { label: string; scope: string }> = {
  CUSTOMER: { label: 'Khách hàng', scope: 'Cổng Khách hàng' },
  CAR_SALES_STAFF: { label: 'Nhân viên bán xe (Sales)', scope: 'Nhân viên · Kinh doanh' },
  SERVICE_ADVISOR: { label: 'Cố vấn dịch vụ', scope: 'Nhân viên · Xưởng dịch vụ' },
  WARRANTY_SPECIALIST: { label: 'Chuyên viên bảo hành', scope: 'Nhân viên · Bảo hành' },
  FOREMAN_QC: { label: 'Quản đốc xưởng / QC', scope: 'Nhân viên · Xưởng dịch vụ' },
  TECHNICIAN: { label: 'Kỹ thuật viên', scope: 'Nhân viên · Xưởng dịch vụ' },
  WAREHOUSE_STAFF: { label: 'Thủ kho phụ tùng', scope: 'Nhân viên · Kho phụ tùng' },
  VEHICLE_WAREHOUSE: { label: 'Thủ kho xe (PDI)', scope: 'Nhân viên · Kho xe' },
  FINANCE_CASHIER: { label: 'Kế toán / Thủ quỹ', scope: 'Nhân viên · Tài chính' },
  SALES_MANAGER: { label: 'Trưởng phòng kinh doanh', scope: 'Quản trị · Kinh doanh' },
  GENERAL_MANAGER: { label: 'Giám đốc đại lý', scope: 'Quản trị · Điều hành' },
  SYSTEM_ADMIN: { label: 'Admin hệ thống', scope: 'Quản trị · Hệ thống' },
};

const PORTAL_DISPLAY: Record<string, string> = {
  ADMIN: 'Quản trị',
  STAFF: 'Nhân viên',
  CUSTOMER: 'Khách hàng',
};

function formatRoleDisplay(roleCode?: string, fallbackName?: string, portal?: string) {
  const normalized = roleCode ? normalizeRole(roleCode) : undefined;
  if (normalized) {
    return ROLE_DISPLAY[normalized];
  }
  return {
    label: fallbackName || roleCode || 'Người dùng',
    scope: (portal && PORTAL_DISPLAY[portal]) || portal || '-',
  };
}

type Tab = 'users' | 'audit' | 'login';
type Status = 'ACTIVE' | 'LOCKED' | 'DISABLED' | 'PENDING';

interface AdminRole {
  roleCode: string;
  roleName: string;
  portal: string;
}

interface AdminUser {
  userId: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  department?: string;
  primaryRole?: string;
  primaryRoleName?: string;
  portal: string;
  status: Status;
  mustChangePassword: boolean;
  lastLoginAt?: string;
  createdAt?: string;
}

interface AuditLog {
  logId: number;
  actorUserId?: string;
  action: string;
  entityId: string;
  ipAddress?: string;
  createdAt: string;
  newValues?: Record<string, unknown>;
}

interface LoginRow {
  logId: number;
  username?: string;
  fullName?: string;
  portal?: string;
  ipAddress?: string;
  loginAt: string;
  result: string;
}

const STATUS_BADGE: Record<Status, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700',
  LOCKED: 'bg-amber-50 text-amber-700',
  DISABLED: 'bg-red-50 text-red-700',
  PENDING: 'bg-slate-100 text-slate-700',
};

export function AdminUsersPage() {
  const { session } = useAuth();
  const [tab, setTab] = useState<Tab>('users');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [logins, setLogins] = useState<LoginRow[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [portalFilter, setPortalFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [detailLogs, setDetailLogs] = useState<AuditLog[]>([]);
  const [form, setForm] = useState({ fullName: '', username: '', email: '', phone: '', roleCode: 'CAR_SALES_STAFF', department: '' });

  const api = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const res = await fetch(`${apiEndpoints.auth}${path}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
          ...(init?.headers ?? {}),
        },
      });
      const json = (await res.json().catch(() => ({}))) as T & { message?: string };
      if (!res.ok) throw new Error(json.message ?? `Lỗi HTTP ${res.status}`);
      return json;
    },
    [session?.accessToken],
  );

  const loadUsersAndMeta = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = new URLSearchParams({ page: String(page), size: '12' });
      if (search.trim()) q.set('search', search.trim());
      if (roleFilter) q.set('role', roleFilter);
      if (portalFilter) q.set('portal', portalFilter);
      if (statusFilter) q.set('status', statusFilter);

      const [uRes, rRes, sRes] = await Promise.all([
        api<{ data: AdminUser[]; meta: { totalPages: number } }>(`/api/v1/identity/admin/users?${q}`),
        api<{ data: AdminRole[] }>('/api/v1/identity/admin/roles'),
        api<{ data: Record<string, number> }>('/api/v1/identity/admin/user-statistics'),
      ]);
      setUsers(uRes.data ?? []);
      setTotalPages(Math.max(1, uRes.meta?.totalPages ?? 1));
      setRoles(rRes.data ?? []);
      setStats(sRes.data ?? {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được dữ liệu quản trị.');
    } finally {
      setLoading(false);
    }
  }, [api, page, search, roleFilter, portalFilter, statusFilter]);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api<{ data: AuditLog[] }>('/api/v1/identity/admin/audit-logs?page=1&size=30');
      setLogs(res.data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được Audit Log.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  const loadLogins = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api<{ data: LoginRow[] }>('/api/v1/identity/admin/login-history?page=1&size=30');
      setLogins(res.data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được lịch sử đăng nhập.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (tab === 'users') void loadUsersAndMeta();
    if (tab === 'audit') void loadAudit();
    if (tab === 'login') void loadLogins();
  }, [tab, loadUsersAndMeta, loadAudit, loadLogins]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await api<{ data: { user: AdminUser; temporaryPassword: string } }>('/api/v1/identity/admin/users', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      setForm({ fullName: '', username: '', email: '', phone: '', roleCode: 'CAR_SALES_STAFF', department: '' });
      setNotice(`Đã tạo ${res.data.user.username} (${res.data.user.portal}). Mật khẩu tạm: ${res.data.temporaryPassword}`);
      await loadUsersAndMeta();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tạo tài khoản thất bại.');
    }
  };

  const openDetail = async (u: AdminUser) => {
    setEditing(u);
    setForm({
      fullName: u.fullName,
      username: u.username,
      email: u.email,
      phone: u.phone,
      roleCode: u.primaryRole ?? 'CAR_SALES_STAFF',
      department: u.department ?? '',
    });
    try {
      const res = await api<{ data: { history: AuditLog[] } }>(`/api/v1/identity/admin/users/${u.userId}`);
      setDetailLogs(res.data.history ?? []);
    } catch {
      setDetailLogs([]);
    }
  };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError('');
    setNotice('');
    try {
      await api(`/api/v1/identity/admin/users/${editing.userId}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          department: form.department,
          roleCode: form.roleCode,
        }),
      });
      setEditing(null);
      setNotice(`Đã cập nhật tài khoản ${editing.username}.`);
      await loadUsersAndMeta();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cập nhật thất bại.');
    }
  };

  const runAction = async (confirmMsg: string, fn: () => Promise<void>) => {
    if (!window.confirm(confirmMsg)) return;
    setError('');
    setNotice('');
    try {
      await fn();
      await loadUsersAndMeta();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Thao tác thất bại.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-5">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Quản trị Tài khoản (SYSTEM_ADMIN)</h1>
          <p className="text-xs text-muted">Quản lý người dùng, gán Role có sẵn, trạng thái, reset mật khẩu, offboarding & audit log.</p>
        </div>
        <div className="flex gap-2">
          {(['users', 'audit', 'login'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold ${tab === t ? 'bg-ink text-white' : 'border border-line text-ink hover:bg-mist'}`}
            >
              {t === 'users' ? 'Tài khoản' : t === 'audit' ? 'Audit Logs' : 'Lịch sử đăng nhập'}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 font-mono text-xs text-emerald-800">{notice}</div>}

      {tab === 'users' && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ['Tổng tài khoản', stats.totalUsers ?? 0],
              ['Đang hoạt động', stats.activeUsers ?? 0],
              ['Đang khóa', stats.lockedUsers ?? 0],
              ['Vô hiệu hóa', stats.disabledUsers ?? 0],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-xl border border-line bg-white p-3.5">
                <p className="text-[11px] font-semibold text-muted">{label}</p>
                <p className="mt-1 text-xl font-extrabold text-ink">{val}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-4">
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên, username, email, SĐT..."
              className="h-9 min-w-[200px] flex-1 rounded-lg border border-line px-3 text-xs outline-none focus:border-ink"
            />
            <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-line px-2.5 text-xs">
              <option value="">Tất cả vai trò</option>
              {roles.map((r) => (
                <option key={r.roleCode} value={r.roleCode}>
                  {formatRoleDisplay(r.roleCode, r.roleName, r.portal).label}
                </option>
              ))}
            </select>
            <select value={portalFilter} onChange={(e) => { setPortalFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-line px-2.5 text-xs">
              <option value="">Tất cả cổng</option>
              <option value="ADMIN">Quản trị</option>
              <option value="STAFF">Nhân viên</option>
              <option value="CUSTOMER">Khách hàng</option>
            </select>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-line px-2.5 text-xs">
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="LOCKED">LOCKED</option>
              <option value="DISABLED">DISABLED</option>
              <option value="PENDING">PENDING</option>
            </select>
            <button type="button" onClick={() => void loadUsersAndMeta()} className="inline-flex h-9 items-center gap-1 rounded-lg border border-line px-3 text-xs font-semibold hover:bg-mist">
              <RefreshCw size={13} />
            </button>
            <button type="button" onClick={() => setShowCreate(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-xs font-bold text-white hover:bg-ink-2">
              <Plus size={14} /> Tạo tài khoản
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-mist/60 text-[11px] font-bold text-muted uppercase">
                <tr>
                  <th className="px-4 py-3">Tài khoản</th>
                  <th className="px-4 py-3">Liên hệ</th>
                  <th className="px-4 py-3">Vai trò / Bộ phận</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {loading ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">Đang tải...</td></tr>
                ) : users.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">Không có tài khoản phù hợp.</td></tr>
                ) : users.map((u) => (
                  <tr key={u.userId} className="hover:bg-mist/30">
                    <td className="px-4 py-3">
                      <p className="font-bold text-ink">{u.fullName}</p>
                      <p className="font-mono text-[11px] text-muted">{u.username}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p>{u.email}</p>
                      <p className="text-muted">{u.phone}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[12px] font-semibold text-ink">
                        {formatRoleDisplay(u.primaryRole, u.primaryRoleName, u.portal).label}
                      </p>
                      <p className="text-[11px] text-muted">
                        {formatRoleDisplay(u.primaryRole, u.primaryRoleName, u.portal).scope}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE[u.status]}`}>
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        <button type="button" onClick={() => void openDetail(u)} title="Chi tiết / Sửa / Role" className="rounded-lg border border-line px-2 py-1 hover:bg-mist">
                          <Shield size={13} />
                        </button>
                        <button
                          type="button"
                          title="Reset mật khẩu"
                          onClick={() => void runAction(`Reset mật khẩu cho ${u.username}?`, async () => {
                            const r = await api<{ data: { temporaryPassword: string } }>(`/api/v1/identity/admin/users/${u.userId}/reset-password`, { method: 'POST', body: '{}' });
                            setNotice(`Mật khẩu tạm mới của ${u.username}: ${r.data.temporaryPassword}`);
                          })}
                          className="rounded-lg border border-line px-2 py-1 hover:bg-mist"
                        >
                          <KeyRound size={13} />
                        </button>
                        {u.status === 'ACTIVE' ? (
                          <button
                            type="button"
                            title="Khóa tài khoản"
                            onClick={() => void runAction(`Khóa tài khoản ${u.username}?`, async () => {
                              await api(`/api/v1/identity/admin/users/${u.userId}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'LOCKED', reason: 'Admin lock' }) });
                              setNotice(`Đã khóa ${u.username}.`);
                            })}
                            className="rounded-lg border border-line px-2 py-1 text-amber-700 hover:bg-amber-50"
                          >
                            <Lock size={13} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            title="Kích hoạt lại"
                            onClick={() => void runAction(`Kích hoạt lại ${u.username}?`, async () => {
                              await api(`/api/v1/identity/admin/users/${u.userId}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'ACTIVE', reason: 'Admin restore' }) });
                              setNotice(`Đã kích hoạt lại ${u.username}.`);
                            })}
                            className="rounded-lg border border-line px-2 py-1 text-emerald-700 hover:bg-emerald-50"
                          >
                            <Unlock size={13} />
                          </button>
                        )}
                        {u.portal !== 'CUSTOMER' && u.status !== 'DISABLED' && (
                          <button
                            type="button"
                            title="Offboarding nghỉ việc"
                            onClick={() => void runAction(`Vô hiệu hóa nhân sự nghỉ việc ${u.username}?`, async () => {
                              await api(`/api/v1/identity/admin/users/${u.userId}/offboarding`, { method: 'POST', body: JSON.stringify({ reason: 'Offboarding' }) });
                              setNotice(`Đã offboarding ${u.username}.`);
                            })}
                            className="rounded-lg border border-line px-2 py-1 text-red-700 hover:bg-red-50"
                          >
                            <UserMinus size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-xs text-muted">
              <span>Trang {page} / {totalPages}</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border border-line px-2.5 py-1 disabled:opacity-40">Trước</button>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border border-line px-2.5 py-1 disabled:opacity-40">Sau</button>
              </div>
            </div>
          </div>
        </>
      )}

      {tab === 'audit' && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-mist/60 text-[11px] font-bold text-muted uppercase">
              <tr><th className="px-4 py-3">Thời gian</th><th className="px-4 py-3">Hành động</th><th className="px-4 py-3">Đối tượng</th><th className="px-4 py-3">IP</th><th className="px-4 py-3">Chi tiết</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {logs.map((l) => (
                <tr key={l.logId}>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{l.createdAt}</td>
                  <td className="px-4 py-2.5 font-bold">{l.action}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{l.entityId}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{l.ipAddress ?? '-'}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-muted">{l.newValues ? JSON.stringify(l.newValues) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'login' && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-mist/60 text-[11px] font-bold text-muted uppercase">
              <tr><th className="px-4 py-3">Thời gian</th><th className="px-4 py-3">Tài khoản</th><th className="px-4 py-3">Portal</th><th className="px-4 py-3">IP</th><th className="px-4 py-3">Kết quả</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {logins.map((l) => (
                <tr key={l.logId}>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{l.loginAt}</td>
                  <td className="px-4 py-2.5 font-semibold">{l.username ?? '-'} ({l.fullName ?? '-'})</td>
                  <td className="px-4 py-2.5">{l.portal ?? '-'}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{l.ipAddress ?? '-'}</td>
                  <td className="px-4 py-2.5 font-bold text-emerald-700">{l.result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(showCreate || editing) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-ink">
                {editing ? `Chi tiết & Cập nhật: ${editing.username}` : 'Tạo tài khoản mới'}
              </h2>
              <button type="button" onClick={() => { setShowCreate(false); setEditing(null); }} className="text-xs font-bold text-muted hover:text-ink">Đóng</button>
            </div>

            <form onSubmit={editing ? handleUpdate : handleCreate} className="mt-4 space-y-3 text-xs">
              <input required placeholder="Họ và tên" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="h-9 w-full rounded-lg border border-line px-3" />
              {!editing && (
                <input required placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="h-9 w-full rounded-lg border border-line px-3" />
              )}
              <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-9 w-full rounded-lg border border-line px-3" />
              <input required placeholder="Số điện thoại (0...)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="h-9 w-full rounded-lg border border-line px-3" />
              <input placeholder="Phòng ban (KINH_DOANH, DICH_VU_XUONG...)" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="h-9 w-full rounded-lg border border-line px-3" />
              <select value={form.roleCode} onChange={(e) => setForm({ ...form, roleCode: e.target.value })} className="h-9 w-full rounded-lg border border-line px-3">
                {roles.map((r) => {
                  const display = formatRoleDisplay(r.roleCode, r.roleName, r.portal);
                  return (
                    <option key={r.roleCode} value={r.roleCode}>
                      {display.label} ({display.scope})
                    </option>
                  );
                })}
              </select>
              <button type="submit" className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-ink font-bold text-white hover:bg-ink-2">
                {editing ? <><UserCheck size={14} /> Lưu thay đổi</> : <><Plus size={14} /> Tạo tài khoản</>}
              </button>
            </form>

            {editing && detailLogs.length > 0 && (
              <div className="mt-4 max-h-36 overflow-y-auto border-t border-line pt-3">
                <p className="mb-1 text-[11px] font-bold text-muted uppercase">Lịch sử gần nhất</p>
                {detailLogs.slice(0, 6).map((dl) => (
                  <p key={dl.logId} className="truncate font-mono text-[10.5px] text-muted">
                    {dl.createdAt} · {dl.action} · {dl.ipAddress ?? '-'}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
