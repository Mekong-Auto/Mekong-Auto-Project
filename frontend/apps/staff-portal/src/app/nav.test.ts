/** @vitest-environment jsdom */
import { createElement } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isNavItemActive, NAV } from './nav';
import { StaffSidebar } from '../layouts/StaffSidebar';

vi.mock('@mekong/auth', async (importOriginal) => {
  const auth = await importOriginal<typeof import('@mekong/auth')>();
  return { ...auth, useAuth: () => ({ user: {
    id: 'cashier', roles: ['FINANCE_CASHIER'], permissions: auth.permissionsForRoles(['FINANCE_CASHIER']),
  } }) };
});

vi.mock('@mekong/sales/features/hooks/use-sales-approval-count', () => ({ useSalesApprovalCount: () => undefined }));
afterEach(cleanup);

describe('staff navigation', () => {
  it.each([
    ['', 'Thu cọc giữ VIN'],
    ['?source=contract&kind=payment', 'Thu tiền hợp đồng'],
    ['?kind=registration-collect', 'Thu hộ đăng ký'],
    ['?kind=registration-spent', 'Chi thực tế đăng ký'],
  ])('shows only the cashier menu and highlights %s correctly', (search, active) => {
    render(createElement(MemoryRouter, { initialEntries: [`/staff/finance/sales${search}`] }, createElement(StaffSidebar)));
    const links = within(screen.getByRole('navigation')).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Bảng điều khiển', 'Thu cọc giữ VIN', 'Thu tiền hợp đồng', 'Thu hộ đăng ký', 'Chi thực tế đăng ký', 'Quyết toán dịch vụ',
    ]);
    expect(links.filter((link) => link.getAttribute('aria-current') === 'page').map((link) => link.textContent)).toEqual([active]);
  });

  it('shows service quotations only to the workshop roles allowed by the API', () => {
    const items = NAV.flatMap((group) => group.items);
    expect(items.find((item) => item.path === '/staff/service/quotations')?.roles)
      .toEqual(['SERVICE_ADVISOR', 'FOREMAN_QC']);
    expect(items.find((item) => item.path === '/staff/sales/quotes')?.roles)
      .toEqual(expect.arrayContaining(['CAR_SALES_STAFF', 'SALES_MANAGER']));
  });

  it('only links to implemented sales and delivery pages', () => {
    const items = NAV.flatMap((group) => group.items);
    const paths = items.map((item) => item.path);

    expect(paths).not.toContain('/staff/sales/payments');
    expect(paths).not.toContain('/staff/sales/financing');
    expect(paths).not.toContain('/staff/sales/vehicle-registration');
    expect(paths).not.toContain('/staff/vehicle/pdi');
    expect(items.filter((item) => item.id === 'handover')).toHaveLength(1);
    expect(items.filter((item) => item.path === '/staff/service/handover')).toHaveLength(1);
    expect(NAV.find((group) => group.id === 'sales')?.items).toContainEqual(expect.objectContaining({
      label: 'Bàn giao xe',
      path: '/staff/sales/vehicle-handovers',
      roles: ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'],
    }));
    expect(items.find((item) => item.path === '/staff/sales/contracts')?.roles)
      .toContain('FINANCE_CASHIER');
    const approvals = items.find((item) => item.path === '/staff/sales/approvals');
    expect(approvals?.permission).toBe('QUOTE_APPROVE');
    expect(approvals?.roles).toEqual(['SALES_MANAGER']);
    expect(approvals?.showSalesApprovalCount).toBe(true);
  });

  it.each(['new', 'handover-1'])('highlights the handover menu at /vehicle-handovers/%s', (path) => {
    const handover = NAV.flatMap((group) => group.items).find((item) => item.id === 'sales-vehicle-handovers')!;
    expect(isNavItemActive(handover, `${handover.path}/${path}`, '?contractId=contract-1')).toBe(true);
  });
});
