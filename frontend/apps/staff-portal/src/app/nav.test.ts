import { describe, expect, it } from 'vitest';
import { NAV } from './nav';

describe('staff navigation', () => {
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
      roles: ['CAR_SALES_STAFF', 'SALES_MANAGER'],
    }));
    expect(items.find((item) => item.path === '/staff/sales/contracts')?.roles)
      .toContain('FINANCE_CASHIER');
    const approvals = items.find((item) => item.path === '/staff/sales/approvals');
    expect(approvals?.permission).toBe('QUOTE_APPROVE');
    expect(approvals?.roles).toEqual(['SALES_MANAGER']);
    expect(approvals?.showSalesApprovalCount).toBe(true);
  });
});
