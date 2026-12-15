import type { ReactNode } from 'react';
import { useAuth, type Permission } from '@mekong/auth';
import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonClass } from '@mekong/ui';

export function Can({
  permission,
  children,
  fallback = null,
}: {
  permission: Permission;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { user } = useAuth();
  return user?.permissions.includes(permission) ? <>{children}</> : <>{fallback}</>;
}

export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { user } = useAuth();
  if (!user?.permissions.includes(permission)) return <Forbidden permission={permission} />;
  return <>{children}</>;
}

export function RequireRole({ roles, children }: { roles: string[]; children: ReactNode }) {
  const { user } = useAuth();
  const userRoles = user?.roles ?? [];
  const allowed = roles.some((r) => userRoles.includes(r) || userRoles.includes(`ROLE_${r}`));
  if (!allowed) return <Forbidden permission={roles.join(' | ')} />;
  return <>{children}</>;
}

export function Forbidden({ permission }: { permission?: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-line bg-white px-6 py-14 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-red-50 text-red-600">
        <ShieldAlert size={22} />
      </div>
      <p className="text-[17px] font-extrabold text-ink">Bạn không có quyền truy cập</p>
      <p className="text-[12.5px] text-muted">
        Trang này yêu cầu quyền <span className="font-mono text-[11.5px] text-ink">{permission}</span>. Liên hệ
        quản trị viên nếu bạn cần được cấp quyền.
      </p>
      <Link to="/staff" className={buttonClass('primary', 'md', 'mt-2')}>
        Về bảng điều khiển
      </Link>
    </div>
  );
}
