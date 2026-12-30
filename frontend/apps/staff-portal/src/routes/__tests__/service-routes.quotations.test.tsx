/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listAllStaffQuotations, listStaffJobCards } from '@mekong/api-client';
import { serviceRoutes } from '../service-routes';

const auth = vi.hoisted(() => ({ roles: [] as string[], permissions: [] as string[] }));
vi.mock('@mekong/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@mekong/auth')>(),
  useAuth: () => ({ user: auth }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@mekong/api-client')>(),
  listAllStaffQuotations: vi.fn(async () => []),
  listStaffJobCards: vi.fn(async () => []),
}));

function ServiceRoutes() {
  return useRoutes([{ path: '/staff', children: serviceRoutes }]);
}

function openQuotations(roles: string[], permissions: string[]) {
  auth.roles = roles;
  auth.permissions = permissions;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/service/quotations']}>
        <ServiceRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Service quotation route', () => {
  it.each(['CAR_SALES_STAFF', 'ROLE_SALES_MANAGER', 'GENERAL_MANAGER'])('blocks direct access for %s', (role) => {
    openQuotations([role], ['QUOTE_CREATE']);
    expect(screen.getByText('Bạn không có quyền truy cập')).toBeTruthy();
    expect(listAllStaffQuotations).not.toHaveBeenCalled();
    expect(listStaffJobCards).not.toHaveBeenCalled();
  });

  it('lets a service advisor open the page with the create action', async () => {
    openQuotations(['ROLE_SERVICE_ADVISOR'], ['QUOTE_CREATE']);
    expect(await screen.findByRole('heading', { name: 'Báo giá dịch vụ' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tạo báo giá' })).toBeTruthy();
    expect(listAllStaffQuotations).toHaveBeenCalled();
  });

  it.each([
    { roles: ['FOREMAN_QC'], permissions: ['JOB_CARD_VIEW'] },
    { roles: ['FOREMAN_QC', 'SALES_MANAGER'], permissions: ['JOB_CARD_VIEW', 'QUOTE_CREATE'] },
  ])('shows the quotation list without write actions for $roles', async ({ roles, permissions }) => {
    openQuotations(roles, permissions);
    expect(await screen.findByRole('heading', { name: 'Báo giá dịch vụ' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tạo báo giá' })).toBeNull();
    expect(listAllStaffQuotations).toHaveBeenCalled();
  });
});
