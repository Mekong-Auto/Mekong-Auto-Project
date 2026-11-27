import type { ReactNode } from 'react';
import { DevActorControl } from './DevActorControl';
import { useSalesAuth } from './useSalesAuth';

export function SalesCustomersGuard({ children }: { children: ReactNode }) {
  const { devAuthEnabled, isAuthenticated, canViewCustomers } = useSalesAuth();

  if (!isAuthenticated) {
    return (
      <section aria-label="Yêu cầu xác thực" data-testid="customers-auth-required" style={{ padding: 24 }}>
        <h2>Yêu cầu đăng nhập</h2>
        <p>Vui lòng đăng nhập hoặc chọn một actor dev hợp lệ để xem danh sách khách hàng.</p>
        {devAuthEnabled && <DevActorControl />}
      </section>
    );
  }

  if (!canViewCustomers) {
    return (
      <section aria-label="Không có quyền truy cập" data-testid="customers-forbidden" style={{ padding: 24 }}>
        <h2>403 — Không có quyền</h2>
        <p>Tài khoản hiện tại không có quyền đọc dữ liệu khách hàng Sales.</p>
        {devAuthEnabled && <DevActorControl />}
      </section>
    );
  }

  return <>{children}</>;
}
