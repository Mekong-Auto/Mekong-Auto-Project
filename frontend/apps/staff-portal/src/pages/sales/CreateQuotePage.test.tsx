/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { CreateQuotePage } from '@mekong/sales/pages/CreateQuotePage';

const quoteMock = vi.hoisted(() => ({
  lead: null as Record<string, unknown> | null,
  create: vi.fn(),
  parts: [] as Record<string, unknown>[],
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ session: { accessToken: 'test-token' } }),
}));
vi.mock('@mekong/sales/features/hooks/use-leads', () => ({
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
vi.mock('@mekong/sales/features/hooks/use-lead-workflows', () => ({
  useCreateLeadQuotation: () => ({ mutateAsync: quoteMock.create, isPending: false }),
  useSubmitLeadQuotation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@mekong/sales/features/services/vehicle-models', () => ({
  getVehicleModels: vi.fn().mockResolvedValue([
    { id: 2, modelCode: 'COROLLA', modelName: 'Toyota Corolla', segment: 'SEDAN', manufacturer: 'Toyota' },
  ]),
  getVehicleVariants: vi.fn().mockResolvedValue([
    { id: 7, modelId: 2, name: 'Corolla 1.8G', price: 725_000_000 },
  ]),
}));
vi.mock('@mekong/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mekong/api-client')>()),
  fetchParts: vi.fn().mockImplementation(() => Promise.resolve({ content: quoteMock.parts })),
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

async function chooseVehicle() {
  await screen.findByRole('option', { name: 'Toyota Corolla' });
  fireEvent.change(screen.getByLabelText(/Dòng xe/), { target: { value: '2' } });
  await screen.findByRole('option', { name: /Corolla 1\.8G/ });
  fireEvent.change(screen.getByLabelText(/Mẫu xe/), { target: { value: '7' } });
}

afterEach(() => {
  cleanup();
  quoteMock.lead = null;
  quoteMock.create.mockReset();
  quoteMock.parts = [];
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

  it('blocks submitting an amount with more than two decimal places', async () => {
    mountWithLead({
      id: 'lead-1',
      assignedSalesStaffId: 'staff-1',
      status: 'CONTACTED',
      contactFullName: 'Nguyễn Minh Khoa',
      contactPhone: '0901234567',
      leadCode: 'LEAD-001',
    });

    await chooseVehicle();
    const submitButton = screen.getByRole('button', { name: 'Trình duyệt báo giá' });
    expect((submitButton as HTMLButtonElement).disabled).toBe(false);

    fireEvent.change(screen.getByLabelText(/Chiết khấu/), { target: { value: '100.123' } });

    expect((submitButton as HTMLButtonElement).disabled).toBe(true);
  });

  it('increments an edited fractional accessory quantity to the next integer', async () => {
    quoteMock.parts = [
      {
        partId: 'part-1',
        partNumber: 'WIPER-01',
        partName: 'Gạt mưa',
        quantityAvailable: 4,
        unit: 'cái',
        retailPrice: 100_000,
      },
    ];
    mountWithLead({
      id: 'lead-1',
      assignedSalesStaffId: 'staff-1',
      status: 'CONTACTED',
      contactFullName: 'Nguyễn Minh Khoa',
      contactPhone: '0901234567',
      leadCode: 'LEAD-001',
    });

    fireEvent.click((await screen.findAllByRole('button', { name: /^Gạt mưa/ }))[0]);
    const quantity = screen.getByLabelText('Số lượng Gạt mưa') as HTMLInputElement;
    fireEvent.change(quantity, { target: { value: '1.5' } });
    fireEvent.click(screen.getByRole('button', { name: /^Gạt mưa/ }));

    expect(quantity.value).toBe('2');
  });

  it('resets the expiry date and closes the preview when starting another quote', async () => {
    quoteMock.create.mockResolvedValue({
      id: 'quote-1',
      quotationCode: 'BG-001',
      approvalStatus: 'DRAFT',
      requiresManagerApproval: false,
    });
    mountWithLead({
      id: 'lead-1',
      assignedSalesStaffId: 'staff-1',
      status: 'CONTACTED',
      contactFullName: 'Nguyễn Minh Khoa',
      contactPhone: '0901234567',
      leadCode: 'LEAD-001',
    });

    await chooseVehicle();
    fireEvent.change(screen.getByLabelText('Ngày hết hiệu lực'), { target: { value: '2035-02-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    await waitFor(() => expect(quoteMock.create).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Xem trước báo giá' }));
    expect(screen.getByRole('dialog', { name: 'Xem trước báo giá' })).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Tạo báo giá khác' })[0]);

    const expectedExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const expectedDate = `${expectedExpiry.getFullYear()}-${String(expectedExpiry.getMonth() + 1).padStart(2, '0')}-${String(expectedExpiry.getDate()).padStart(2, '0')}`;
    expect((screen.getByLabelText('Ngày hết hiệu lực') as HTMLInputElement).value).toBe(expectedDate);
    expect(screen.queryByRole('dialog', { name: 'Xem trước báo giá' })).toBeNull();
  });
});
