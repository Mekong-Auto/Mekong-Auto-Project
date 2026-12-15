/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { CreateQuotePage } from './CreateQuotePage';

const quoteMock = vi.hoisted(() => ({ lead: null as Record<string, unknown> | null }));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ session: { accessToken: 'test-token' } }),
}));
vi.mock('../../features/sales/hooks/use-leads', () => ({
  useLeads: () => ({
    data: { items: quoteMock.lead ? [quoteMock.lead] : [] },
    isLoading: false,
    isError: false,
    isFetched: true,
  }),
  useLead: () => ({
    data: quoteMock.lead,
    isLoading: false,
    isError: false,
    isFetched: true,
  }),
}));
vi.mock('../../features/sales/hooks/use-lead-workflows', () => ({
  useCreateLeadQuotation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSubmitLeadQuotation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('../../features/sales/services/vehicle-models', () => ({
  getVehicleModels: vi.fn().mockResolvedValue([]),
  getVehicleVariants: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../features/parts/services/parts-api', () => ({
  fetchParts: vi.fn().mockResolvedValue({ content: [] }),
}));

function mountWithLead(lead: Record<string, unknown>) {
  quoteMock.lead = lead;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <MemoryRouter initialEntries={['/staff/sales/quotes/new?leadId=lead-1']}>
      <QueryClientProvider client={queryClient}>
        <CreateQuotePage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  quoteMock.lead = null;
});

describe('CreateQuotePage linked Lead', () => {
  it('does not reselect the linked Lead after the user chooses to change it', async () => {
    mountWithLead({
      id: 'lead-1',
      assignedSalesStaffId: 'staff-1',
      status: 'CONTACTED',
      contactFullName: 'Nguyễn Minh Khoa',
      contactPhone: '0901234567',
      leadCode: 'LEAD-001',
    });

    fireEvent.click(await screen.findByRole('button', { name: /Đổi Lead/ }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Đổi Lead/ })).toBeNull();
    });
    expect(screen.getByText('Tìm khách hàng / Lead')).toBeTruthy();
  });

  it('does not auto-select a linked Lead without an assignee', async () => {
    mountWithLead({
      id: 'lead-1',
      assignedSalesStaffId: null,
      status: 'CONTACTED',
      contactFullName: 'Lead chưa phân công',
      leadCode: 'LEAD-001',
    });

    expect(await screen.findByText('Tìm khách hàng / Lead')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Đổi Lead/ })).toBeNull();
  });
});
