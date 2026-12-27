// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReceiptSummary } from './ReceiptSummary';

vi.mock('@mekong/api-client', () => ({ apiEndpoints: { finance: 'http://finance.test/api/v1/finance' } }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('reads the ledger without synchronizing pending payments', async () => {
  const request = vi.fn(async () => Response.json({
    contractId: 'ct-1', financeConfirmedPaidAmount: 50000000, salesConfirmedPaidAmount: 0,
    pendingCount: 1, receiptCount: 1, syncStatus: 'PENDING',
  }));
  vi.stubGlobal('fetch', request);
  render(<QueryClientProvider client={new QueryClient()}><ReceiptSummary id="ct-1" owner="cash" token="test" /></QueryClientProvider>);
  await screen.findByText(/PENDING/);
  expect(screen.getByText(/50.000.000/).textContent).toMatch(/Sales ghi nhận 0/);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith('http://finance.test/api/v1/finance/sales/contracts/ct-1/receipt-summary',
    expect.objectContaining({ cache: 'no-store' }));
});

it('does not present a missing Finance response as zero', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
  render(<QueryClientProvider client={new QueryClient()}><ReceiptSummary id="ct-2" owner="cash" token="test" /></QueryClientProvider>);
  await screen.findByRole('alert');
  expect(screen.queryByText(/Thực thu/)).toBeNull();
});
