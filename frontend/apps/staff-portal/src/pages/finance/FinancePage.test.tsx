/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { FinancePage } from './FinancePage';

const workshop = vi.hoisted(() => vi.fn());
vi.mock('@mekong/auth', () => ({ useAuth: () => ({ user: { id: 'cashier' }, session: { accessToken: 'jwt' } }) }));
vi.mock('@mekong/api-client', () => ({ apiEndpoints: { finance: 'http://finance.test' }, staffWorkshopHttp: { get: workshop } }));

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('loads the Workshop queue, creates the Finance invoice and retries the same payment after a disconnect', async () => {
  workshop.mockResolvedValue({ data: { items: [{ id: 'job-1', jobCardNumber: 'JC-01', vin: 'VIN-01', customerName: 'An' }], hasNext: false } });
  const invoice = {
    invoiceId: 'invoice-1', invoiceNumber: 'SRV-JC-01', sourceId: 'job-1', sourceType: 'SERVICE_REPAIR',
    currency: 'VND', finalAmount: 120_000, paidAmount: 0, remainingAmount: 120_000, isCleared: false, status: 'UNPAID',
  };
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ code: 'INVOICE_NOT_FOUND' }, { status: 404 }))
    .mockResolvedValueOnce(Response.json(invoice, { status: 201 }))
    .mockRejectedValueOnce(new TypeError('Mất kết nối'))
    .mockResolvedValueOnce(Response.json({ ...invoice, status: 'PAID', isCleared: true, paidAmount: 120_000, remainingAmount: 0 }));
  vi.stubGlobal('fetch', fetchMock);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><FinancePage /></QueryClientProvider>);

  fireEvent.click(await screen.findByRole('button', { name: 'Mở quyết toán' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Lập hóa đơn Finance' }));
  expect(await screen.findByRole('heading', { name: 'Hóa đơn SRV-JC-01' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Số tiền thực nhận (VND)'), { target: { value: '120000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận thu tiền dịch vụ' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Mất kết nối');
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại giao dịch' }));
  expect(await screen.findByText('Finance đã ghi nhận thanh toán đủ.')).toBeTruthy();

  expect(workshop).toHaveBeenCalledWith('/job-cards/settlement-queue', expect.objectContaining({ headers: { Authorization: 'Bearer jwt' } }));
  const [lookup, create, payment, retry] = fetchMock.mock.calls;
  expect(lookup[0]).toBe('http://finance.test/api/v1/finance/invoices/by-source?sourceType=SERVICE_REPAIR&sourceId=job-1');
  expect(create[0]).toBe('http://finance.test/api/v1/finance/invoices');
  expect(payment[0]).toBe('http://finance.test/api/v1/finance/invoices/invoice-1/payments');
  expect(retry[0]).toBe(payment[0]);
  const key = new Headers(payment[1]?.headers).get('Idempotency-Key');
  expect(key).toBeTruthy();
  expect(new Headers(retry[1]?.headers).get('Idempotency-Key')).toBe(key);
  expect(JSON.parse(String(retry[1]?.body))).toEqual({ paymentPurpose: 'SERVICE_PAYMENT', amount: '120000', currency: 'VND', paymentMethod: 'BANK_TRANSFER' });
});
