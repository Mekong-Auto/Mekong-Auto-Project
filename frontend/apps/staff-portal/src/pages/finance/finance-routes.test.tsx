/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { financeRoutes } from '../../routes/finance-routes';

const auth = vi.hoisted(() => ({ roles: [] as string[], permissions: [] as string[] }));
vi.mock('@mekong/auth', () => ({ useAuth: () => ({ user: auth }) }));
vi.mock('./FinancePage', () => ({ FinancePage: () => <h1>Quyết toán dịch vụ</h1> }));
vi.mock('./SalesCashierPage', () => ({ SalesCashierPage: () => <h1>Thu tiền bán xe</h1> }));

function Routes() {
  return useRoutes([{ path: '/staff', children: financeRoutes }]);
}

function open(path: string, roles: string[], permissions: string[]) {
  auth.roles = roles;
  auth.permissions = permissions;
  return render(<MemoryRouter initialEntries={[path]}><Routes /></MemoryRouter>);
}

afterEach(cleanup);

it.each([
  ['/staff/finance/sales?kind=payment', 'Thu tiền bán xe'],
  ['/staff/finance/service-queue', 'Quyết toán dịch vụ'],
])('requires the cashier role and permission at %s', (path, heading) => {
  const sales = open(path, ['SALES_MANAGER'], ['PAYMENT_CONFIRM']);
  expect(screen.getByText('Bạn không có quyền truy cập')).toBeTruthy();
  sales.unmount();

  const cashierWithoutPermission = open(path, ['ROLE_FINANCE_CASHIER'], []);
  expect(screen.getByText('Bạn không có quyền truy cập')).toBeTruthy();
  cashierWithoutPermission.unmount();

  open(path, ['ROLE_FINANCE_CASHIER'], ['PAYMENT_CONFIRM']);
  expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
});
