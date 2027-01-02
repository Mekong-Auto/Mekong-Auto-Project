/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContractReviewQueueItem } from '../../features/sales/services/contracts';
import { SalesApprovalsView } from './SalesApprovalsView';
import { SalesNavigationProvider } from './sales-navigation';

const auth = vi.hoisted(() => ({ roles: ['ROLE_SALES_MANAGER'] }));
vi.mock('@mekong/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mekong/auth')>()),
  useAuth: () => ({ user: { id: 'manager-1', roles: auth.roles }, session: { accessToken: 'test-token' } }),
}));

const pendingReview: ContractReviewQueueItem = {
  contractId: 'review-1', contractNumber: 'HD-001', vin: 'RLLAB12C3S0000001', customerId: 'customer-1',
  customerName: 'Nguyễn Văn A', salesStaffId: 'staff-1', paymentStatus: 'DEPOSITED', totalPrice: 750_000_000,
  createdAt: '2026-12-26T10:00:00Z', workflowStatus: 'PENDING_REVIEW', latestSignedDocument: null,
};
const pendingSignature: ContractReviewQueueItem = {
  ...pendingReview, contractId: 'signature-1', contractNumber: 'HD-002', workflowStatus: 'PENDING_SIGNATURE_VERIFICATION',
  latestSignedDocument: {
    id: 'scan-1', contentType: 'application/pdf', sizeBytes: 111, status: 'PENDING',
    uploadedAt: '2026-12-27T10:00:00Z', verifiedAt: null, verificationNote: null,
  },
};
const fetchApi = vi.fn<typeof fetch>();
let queue: ContractReviewQueueItem[];
let reviewError: string | null;

beforeEach(() => {
  auth.roles = ['ROLE_SALES_MANAGER'];
  queue = [pendingReview, pendingSignature];
  reviewError = null;
  fetchApi.mockReset().mockImplementation(async (input, init) => {
    const { pathname } = new URL(String(input));
    if (pathname.endsWith('/contracts/review-queue')) return Response.json({ data: queue });
    if (init?.method === 'POST' && pathname.includes('/contracts/')) {
      if (reviewError) return Response.json({ code: reviewError, message: 'API error' }, { status: 422 });
      const contractId = pathname.split('/').at(-3);
      const status = pathname.endsWith('/verify') ? 'VERIFIED'
        : init.body && JSON.parse(String(init.body)).decision === 'REQUEST_CHANGES' ? 'CHANGES_REQUESTED' : 'APPROVED';
      queue = queue.filter((row) => row.contractId !== contractId);
      return Response.json({ data: { contractId, status, events: [], latestSignedDocument: null } });
    }
    return Response.json({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });
  });
  vi.stubGlobal('fetch', fetchApi);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderQueue() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SalesNavigationProvider value="/admin/sales-manager"><SalesApprovalsView /></SalesNavigationProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

function openContractTab() {
  fireEvent.click(screen.getByRole('button', { name: /Hợp đồng chờ duyệt/ }));
}

function postCalls() {
  return fetchApi.mock.calls.filter(([, init]) => init?.method === 'POST');
}

describe('Hợp đồng trong hàng chờ Sales', () => {
  it('đếm cả hai trạng thái, liên kết đúng portal và làm mới cache sau khi duyệt', async () => {
    const client = renderQueue();
    client.setQueryData(['sales', 'contracts'], []);
    client.setQueryData(['sales', 'contract-workflow', 'review-1'], { status: 'PENDING_REVIEW' });
    expect(await screen.findByText('2 hồ sơ')).toBeTruthy();
    openContractTab();
    const review = within(screen.getByRole('row', { name: /HD-001/ }));
    expect(review.getByRole('link', { name: 'Xem chi tiết hợp đồng' }).getAttribute('href'))
      .toBe('/admin/sales-manager/contracts/review-1');
    const signature = within(screen.getByRole('row', { name: /HD-002/ }));
    expect(signature.getByText('Chờ xác minh chữ ký')).toBeTruthy();
    expect(signature.getByRole('button', { name: 'Tải bản scan đã nộp' })).toBeTruthy();

    fireEvent.click(review.getByRole('button', { name: 'Duyệt hợp đồng' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Đã duyệt hợp đồng HD-001.')).toBeTruthy();
    expect(await screen.findByText('1 hồ sơ')).toBeTruthy();
    expect(screen.queryByRole('row', { name: /HD-001/ })).toBeNull();
    expect(postCalls()).toEqual([
      [expect.objectContaining({ pathname: '/api/v1/sales/contracts/review-1/workflow/review' }),
        expect.objectContaining({ body: JSON.stringify({ decision: 'APPROVE', note: null }) })],
    ]);
    expect(client.getQueryState(['sales', 'contracts'])?.isInvalidated).toBe(true);
    expect(client.getQueryData(['sales', 'contract-workflow', 'review-1'])).toMatchObject({ status: 'APPROVED' });

    fireEvent.click(signature.getByRole('button', { name: 'Xác minh chữ ký' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Đã xác minh chữ ký hợp đồng HD-002.')).toBeTruthy();
    expect(await screen.findByText('0 hồ sơ')).toBeTruthy();
    expect(String(postCalls().at(-1)?.[0])).toMatch(/\/contracts\/signature-1\/workflow\/verify$/);
  });

  it('chặn ghi chú trắng, hiện lỗi API và giữ ghi chú để gửi lại', async () => {
    reviewError = 'CONTRACT_NOT_AWAITING_REVIEW';
    renderQueue();
    openContractTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu chỉnh sửa' }));
    const dialog = within(screen.getByRole('dialog'));
    const note = dialog.getByRole('textbox', { name: /Ghi chú cho nhân viên/ });
    const confirmation = dialog.getByRole<HTMLButtonElement>('button', { name: 'Xác nhận' });
    fireEvent.change(note, { target: { value: '   ' } });
    expect(confirmation.disabled).toBe(true);
    fireEvent.click(confirmation);
    expect(postCalls()).toHaveLength(0);

    fireEvent.change(note, { target: { value: '  Sửa địa chỉ  ' } });
    fireEvent.click(confirmation);
    expect((await dialog.findByRole('alert')).textContent).toContain('Hợp đồng không còn chờ quản lý kiểm tra.');
    expect((note as HTMLTextAreaElement).value).toBe('  Sửa địa chỉ  ');
    expect(screen.queryByText(/Đã gửi yêu cầu chỉnh sửa/)).toBeNull();
    reviewError = null;
    fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Đã gửi yêu cầu chỉnh sửa hợp đồng HD-001.')).toBeTruthy();
    expect(postCalls().at(-1)?.[1]?.body).toBe(JSON.stringify({ decision: 'REQUEST_CHANGES', note: 'Sửa địa chỉ' }));
  });

  it('cho giám đốc xem hợp đồng chờ duyệt và xác minh qua API chỉ đọc', async () => {
    auth.roles = ['GENERAL_MANAGER'];
    const contracts = [...queue, { ...pendingReview, contractId: 'verified' }, { ...pendingReview, contractId: 'cancelled' }];
    fetchApi.mockImplementation(async (input) => {
      const { pathname } = new URL(String(input));
      if (pathname.endsWith('/contracts/review-queue')) {
        return Response.json({ message: 'Forbidden' }, { status: 403 });
      }
      if (pathname.endsWith('/contracts')) {
        return Response.json({
          data: contracts.map((row) => ({
            id: row.contractId,
            contractNumber: row.contractNumber,
            leadId: 'lead-1',
            customerId: row.customerId,
            customer: { fullName: row.customerName },
            salesStaffId: row.salesStaffId,
            vin: row.vin,
            totalPrice: row.totalPrice,
            paidAmount: 0,
            contractStatus: row.contractId === 'cancelled' ? 'CANCELLED' : row.paymentStatus,
            paymentMethodExpected: 'CASH',
            createdAt: row.createdAt,
            updatedAt: row.createdAt,
          })),
          meta: { page: 1, pageSize: 100, total: contracts.length, totalPages: 1 },
        });
      }
      const id = pathname.split('/').at(-2);
      const row = contracts.find((contract) => contract.contractId === id);
      if (pathname.endsWith('/workflow') && row) return Response.json({ data: {
        contractId: id,
        status: id === 'verified' ? 'VERIFIED' : row.workflowStatus,
        events: [],
        latestSignedDocument: row.latestSignedDocument,
      } });
      return Response.json({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });
    });
    renderQueue();
    openContractTab();

    const review = within(await screen.findByRole('row', { name: /HD-001/ }));
    const signature = within(screen.getByRole('row', { name: /HD-002/ }));
    expect(review.getByText('Chờ duyệt')).toBeTruthy();
    expect(signature.getByText('Chờ xác minh chữ ký')).toBeTruthy();
    expect(signature.getByRole('button', { name: 'Tải bản scan đã nộp' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^(Duyệt hợp đồng|Yêu cầu chỉnh sửa|Xác minh chữ ký|Yêu cầu nộp lại bản scan)$/ })).toBeNull();
    expect(fetchApi.mock.calls.some(([input]) => String(input).endsWith('/contracts/review-queue'))).toBe(false);
    expect(fetchApi.mock.calls.some(([input]) => String(input).endsWith('/contracts/cancelled/workflow'))).toBe(false);
    expect(postCalls()).toHaveLength(0);
  });
});
