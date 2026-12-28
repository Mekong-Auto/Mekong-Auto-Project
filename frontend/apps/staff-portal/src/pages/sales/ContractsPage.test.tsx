/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ContractsPage } from '@mekong/sales/pages/ContractsPage';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  listAllContracts: vi.fn(),
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => mocks.useAuth(),
}));

vi.mock('@mekong/sales/features/services/contracts', () => ({
  listAllContracts: mocks.listAllContracts,
}));

const contractRows = [
  {
    id: 'contract-1',
    contractNumber: 'HD-2026-001',
    quotationId: 'quote-1',
    reservationId: 'reservation-1',
    leadId: 'lead-1',
    customerId: 'customer-1',
    customer: { id: 'customer-1', fullName: 'Nguyễn An', phone: '0901000001' },
    salesStaffId: 'staff-1',
    vin: 'VIN-0001',
    totalPrice: 1_000_000_000,
    paidAmount: 0,
    contractStatus: 'DRAFT' as const,
    paymentMethodExpected: 'BANK_TRANSFER' as const,
    signedAt: null,
    pdiPassedSnapshot: false,
    createdAt: '2026-12-10T09:00:00Z',
    updatedAt: '2026-12-10T09:00:00Z',
  },
  {
    id: 'contract-2',
    contractNumber: 'HD-2026-002',
    quotationId: 'quote-2',
    reservationId: 'reservation-2',
    leadId: 'lead-2',
    customerId: 'customer-2',
    customer: { id: 'customer-2', fullName: 'Trần Bình', phone: '0902000002' },
    salesStaffId: 'staff-1',
    vin: 'VIN-0002',
    totalPrice: 800_000_000,
    paidAmount: 800_000_000,
    contractStatus: 'FULLY_PAID' as const,
    paymentMethodExpected: 'CASH' as const,
    signedAt: '2026-12-11T09:00:00Z',
    pdiPassedSnapshot: true,
    createdAt: '2026-12-11T09:00:00Z',
    updatedAt: '2026-12-11T09:00:00Z',
  },
];

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ContractsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ContractsPage', () => {
  it('keeps signing and payment states distinct and searches by VIN', async () => {
    mocks.useAuth.mockReturnValue({
      session: { accessToken: 'real-access-token' },
      user: { id: 'staff-1', roles: ['CAR_SALES_STAFF'] },
    });
    mocks.listAllContracts.mockResolvedValue(contractRows);

    renderPage();

    expect(await screen.findByText('HD-2026-001')).toBeDefined();
    expect(screen.getAllByText('Chưa ký').length).toBeGreaterThan(0);
    expect(screen.getByText('Chưa ghi nhận thanh toán (theo Sales)')).toBeDefined();
    expect(screen.getByText('Đã thanh toán đủ')).toBeDefined();

    fireEvent.change(screen.getByRole('textbox', { name: 'Tìm hợp đồng' }), {
      target: { value: 'VIN-0002' },
    });

    await waitFor(() => {
      expect(screen.queryByText('HD-2026-001')).toBeNull();
      expect(screen.getByText('HD-2026-002')).toBeDefined();
    });
  });
});
