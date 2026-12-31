/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContractSignedDocument, ContractWorkflowEvent, ContractWorkflowStatus, SalesContract, VinReservationStatus } from '../../features/sales/services/contracts';
import { ContractDetailPage } from './ContractDetailPage';

const auth = vi.hoisted(() => ({ roles: ['ROLE_SALES_MANAGER'], id: 'actor-1' }));
vi.mock('@mekong/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mekong/auth')>()),
  useAuth: () => ({ user: { id: auth.id, roles: auth.roles }, session: { accessToken: 'test-token' } }),
}));
vi.mock('./ContractHandoverSummary', () => ({ ContractHandoverSummary: () => null }));
vi.mock('./ContractRegistrationExpense', () => ({ ContractRegistrationExpense: () => null }));
vi.mock('./ContractPreDeliveryAccessories', () => ({ ContractPreDeliveryAccessories: () => null }));

const signedAt = '2026-12-27T03:00:00Z';
const contract: SalesContract = {
  id: 'contract-1', contractNumber: 'HD-001', quotationId: null, reservationId: null, leadId: 'lead-1',
  customerId: 'customer-1', customer: { id: 'customer-1', fullName: 'Nguyễn Văn A', phone: '0900000000' },
  salesStaffId: 'staff-1', vin: 'RLLAB12C3S0000001', totalPrice: 750_000_000, paidAmount: 10_000_000,
  contractStatus: 'DEPOSITED', paymentMethodExpected: 'BANK_TRANSFER', signedAt: null,
  pdiPassedSnapshot: true, createdAt: '2026-12-26T03:00:00Z', updatedAt: '2026-12-26T03:00:00Z',
};
const pendingDocument: ContractSignedDocument = {
  id: 'scan-1', contentType: 'application/pdf', sizeBytes: 5, status: 'PENDING',
  uploadedAt: '2026-12-26T04:00:00Z', verifiedAt: null, verificationNote: null,
};
const fetchApi = vi.fn<typeof fetch>();
let status: ContractWorkflowStatus;
let scan: ContractSignedDocument | null;
let apiError: string | null;
let paymentStatus: SalesContract['contractStatus'];
let reservationStatus: VinReservationStatus | null;
let submittedStatus: 'APPROVED' | 'PENDING_REVIEW';
let workflowEvents: ContractWorkflowEvent[];

beforeEach(() => {
  auth.roles = ['ROLE_SALES_MANAGER'];
  auth.id = 'actor-1';
  status = 'PENDING_REVIEW';
  paymentStatus = contract.contractStatus;
  reservationStatus = null;
  submittedStatus = 'PENDING_REVIEW';
  workflowEvents = [];
  scan = null;
  apiError = null;
  fetchApi.mockReset().mockImplementation(async (input, init) => {
    const { pathname } = new URL(String(input));
    if (pathname.endsWith('/contracts/contract-1')) {
      return Response.json({ data: { ...contract, contractStatus: paymentStatus, reservationId: reservationStatus ? 'hold-1' : null,
        paidAmount: paymentStatus === 'DEPOSITED' ? contract.paidAmount : 0, signedAt: status === 'VERIFIED' ? signedAt : null } });
    }
    if (pathname.endsWith('/vin-reservations/hold-1')) {
      return Response.json({ data: {
        id: 'hold-1', status: reservationStatus, vin: contract.vin, leadId: contract.leadId,
        salesStaffId: contract.salesStaffId, expiresAt: '2099-12-31',
      } });
    }
    if (pathname.endsWith('/customers/customer-1')) return Response.json({ data: contract.customer });
    if (pathname.endsWith('/leads/lead-1')) return Response.json({ data: { id: 'lead-1' } });
    if (pathname.endsWith('/workflow/documents/scan-1')) {
      return new Response('%PDF-', { headers: { 'Content-Type': 'application/pdf' } });
    }
    if (init?.method === 'POST') {
      if (apiError) return Response.json({ code: apiError, message: 'API error' }, { status: 422 });
      if (pathname.endsWith('/cancel')) {
        paymentStatus = 'CANCELLED';
        return Response.json({ data: { contract: { ...contract, paidAmount: 0, contractStatus: paymentStatus }, reservationStatus: 'LOCKED' } });
      }
      if (pathname.endsWith('/verify')) {
        status = 'VERIFIED';
        scan = { ...pendingDocument, status: 'VERIFIED', verifiedAt: signedAt };
      } else if (pathname.endsWith('/signature-resubmission')) {
        status = 'APPROVED';
        scan = { ...pendingDocument, status: 'REJECTED', verificationNote: JSON.parse(String(init.body)).note };
      } else if (pathname.endsWith('/review')) {
        status = JSON.parse(String(init.body)).decision === 'APPROVE' ? 'APPROVED' : 'CHANGES_REQUESTED';
      } else if (pathname.endsWith('/submit')) {
        const previousStatus = status;
        status = submittedStatus;
        if (status === 'APPROVED') {
          workflowEvents = [{
            id: 'event-1', action: 'APPROVED', previousStatus, nextStatus: status, actorId: auth.id,
            note: 'Hệ thống chốt bản in tự động vì tổng tiền khớp với báo giá đã duyệt.',
            createdAt: signedAt,
          }];
        }
      }
    }
    return Response.json({ data: { contractId: contract.id, status, events: workflowEvents, latestSignedDocument: scan } });
  });
  vi.stubGlobal('fetch', fetchApi);
});

describe('Hủy hợp đồng nháp tại trang chi tiết', () => {
  it('chặn lý do trống, giữ nội dung khi API từ chối và cập nhật trạng thái khi nhân viên hủy thành công', async () => {
    auth.roles = ['CAR_SALES_STAFF'];
    auth.id = 'staff-1';
    paymentStatus = 'DRAFT';
    apiError = 'LOAN_DOSSIER_EXISTS';
    const client = renderDetail();
    client.setQueryData(['sales', 'contract-candidates', 'staff-1'], []);
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy hợp đồng' }));
    const dialog = within(screen.getByRole('dialog'));
    const confirm = dialog.getByRole<HTMLButtonElement>('button', { name: 'Xác nhận hủy hợp đồng' });
    expect(confirm.disabled).toBe(true);
    const reason = dialog.getByRole<HTMLTextAreaElement>('textbox', { name: /Lý do hủy/ });
    fireEvent.change(reason, { target: { value: '  Khách đổi xe  ' } });
    fireEvent.click(confirm);
    expect((await dialog.findByRole('alert')).textContent).toContain('Hợp đồng còn hồ sơ vay.');
    expect(reason.value).toBe('  Khách đổi xe  ');

    apiError = null;
    fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận hủy hợp đồng' }));
    expect(await screen.findByText('Đã hủy hợp đồng HD-001.')).toBeTruthy();
    expect(screen.getByText(/VIN vẫn đang khóa cọc/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Hủy hợp đồng' })).toBeNull();
    await waitFor(() => expect(client.getQueryState(['sales', 'contract-candidates', 'staff-1'])?.isInvalidated).toBe(true));
    const request = fetchApi.mock.calls.filter(([url]) => String(url).endsWith('/contracts/contract-1/cancel')).at(-1);
    expect(request?.[1]).toMatchObject({ method: 'POST', body: JSON.stringify({ reason: 'Khách đổi xe' }) });
  });

  it.each([
    { role: 'GENERAL_MANAGER', id: 'actor-1', current: 'DRAFT', workflow: 'DRAFT' },
    { role: 'CAR_SALES_STAFF', id: 'other-staff', current: 'DRAFT', workflow: 'DRAFT' },
    { role: 'SALES_MANAGER', id: 'actor-1', current: 'DEPOSITED', workflow: 'DRAFT' },
    { role: 'SALES_MANAGER', id: 'actor-1', current: 'DRAFT', workflow: 'VERIFIED' },
  ] as const)('ẩn nút hủy với $role / $id ở trạng thái $current / $workflow', async ({ role, id, current, workflow }) => {
    auth.roles = [role];
    auth.id = id;
    paymentStatus = current;
    status = workflow;
    renderDetail();
    await screen.findByText(/Trạng thái hiện tại:/);
    expect(screen.queryByRole('button', { name: 'Hủy hợp đồng' })).toBeNull();
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderDetail() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/sales/contracts/contract-1']}>
        <Routes><Route path="/staff/sales/contracts/:contractId" element={<ContractDetailPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

function startSignatureReview() {
  status = 'PENDING_SIGNATURE_VERIFICATION';
  scan = pendingDocument;
}

function confirmAction() {
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xác nhận' }));
}

describe('Nhân viên theo dõi kết quả duyệt trên trang chi tiết', () => {
  it('cập nhật trạng thái và ngày ký sau khi Manager xác minh ở một phiên khác', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    auth.roles = ['ROLE_CAR_SALES_STAFF'];
    auth.id = 'staff-1';
    startSignatureReview();
    const client = renderDetail();
    await screen.findByText(/Trạng thái hiện tại:/);

    status = 'VERIFIED';
    scan = { ...pendingDocument, status: 'VERIFIED', verifiedAt: signedAt };
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });

    await waitFor(() => expect(client.getQueryData<SalesContract>(['sales', 'contract', contract.id])?.signedAt).toBe(signedAt));
    const workflowRequests = () => fetchApi.mock.calls.filter(([url]) => String(url).endsWith('/workflow'));
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(workflowRequests()).toHaveLength(2);
  });
});

describe('Quản lý xử lý hợp đồng tại trang chi tiết', () => {
  it('duyệt ngay trong panel quy trình và mở bước in ký với khách', async () => {
    renderDetail();
    expect(await screen.findByRole('heading', { name: 'Quy trình duyệt & ký' })).toBeTruthy();
    const printButton = await screen.findByRole<HTMLButtonElement>('button', { name: /^in hợp đồng$/i });
    expect(printButton.disabled).toBe(true);
    fireEvent.click(await screen.findByRole('button', { name: 'Duyệt hợp đồng' }));
    confirmAction();
    expect(await screen.findByText('Đã duyệt hợp đồng HD-001.')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Ký và nộp bản scan' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: /^in hợp đồng$/i }).disabled).toBe(false));
  });

  it('tải đúng bản scan và xác minh, sau đó cập nhật ngày ký từ API', async () => {
    startSignatureReview();
    const createObjectURL = vi.fn(() => 'blob:scan-1');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });
    const downloadNames: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloadNames.push(this.download);
    });
    const client = renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: 'Tải bản scan đã nộp' }));
    await waitFor(() => expect(downloadNames).toEqual(['HD-001-signed.pdf']));
    const downloadCall = fetchApi.mock.calls.find(([url]) => String(url).endsWith('/workflow/documents/scan-1'));
    expect(new Headers(downloadCall?.[1]?.headers).get('Authorization')).toBe('Bearer test-token');
    fireEvent.click(screen.getByRole('button', { name: 'Xác minh chữ ký' }));
    confirmAction();
    expect(await screen.findByText('Đã xác minh chữ ký hợp đồng HD-001.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Tải bản ký đã xác minh' })).toBeTruthy();
    await waitFor(() => expect(client.getQueryData(['sales', 'contract', 'contract-1'])).toMatchObject({ signedAt }));
    expect(fetchApi.mock.calls.some(([url, init]) => String(url).endsWith('/workflow/verify') && init?.method === 'POST')).toBe(true);
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:scan-1'), { timeout: 2000 });
  });

  it('yêu cầu ghi chú khi nộp lại, dịch lỗi API và hiển thị lý do để nhân viên xử lý', async () => {
    startSignatureReview();
    apiError = 'CONTRACT_SIGNED_DOCUMENT_REQUIRED';
    renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu nộp lại bản scan' }));
    const dialog = within(screen.getByRole('dialog'));
    const confirm = dialog.getByRole<HTMLButtonElement>('button', { name: 'Xác nhận' });
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(fetchApi.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
    fireEvent.change(dialog.getByRole('textbox', { name: /Ghi chú cho nhân viên/ }), { target: { value: '  Thiếu chữ ký bên mua  ' } });
    confirmAction();
    expect((await dialog.findByRole('alert')).textContent).toContain('Không có bản scan hợp lệ đang chờ xử lý.');
    expect(screen.queryByText(/Đã gửi yêu cầu nộp lại/)).toBeNull();

    apiError = null;
    confirmAction();
    expect(await screen.findByText('Đã gửi yêu cầu nộp lại bản scan hợp đồng HD-001.')).toBeTruthy();
    expect(await screen.findByText('Quản lý yêu cầu nộp lại bản scan. Thiếu chữ ký bên mua')).toBeTruthy();
    const posts = fetchApi.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(String(posts.at(-1)?.[0])).toMatch(/\/workflow\/signature-resubmission$/);
    expect(posts.at(-1)?.[1]?.body).toBe(JSON.stringify({ note: 'Thiếu chữ ký bên mua' }));
  });

  it('đưa hồ sơ cần kiểm tra vào hàng chờ và ẩn các thao tác của quản lý', async () => {
    auth.roles = ['CAR_SALES_STAFF'];
    status = 'DRAFT';
    const client = renderDetail();
    client.setQueryData(['sales', 'review-queue', 'manager-1'], []);
    fireEvent.click(await screen.findByRole('button', { name: 'Chốt bản in' }));
    expect(await screen.findByText(/Hợp đồng đã chuyển vào hàng chờ SALES_MANAGER/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Duyệt hợp đồng' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Yêu cầu chỉnh sửa' })).toBeNull();
    await waitFor(() => expect(client.getQueryState(['sales', 'review-queue', 'manager-1'])?.isInvalidated).toBe(true));
  });

  it('mở bản in và nộp scan sau khi chốt tự động, vẫn cảnh báo lượt giữ chưa khóa cọc', async () => {
    auth.roles = ['CAR_SALES_STAFF'];
    auth.id = 'staff-1';
    status = 'DRAFT';
    paymentStatus = 'DRAFT';
    reservationStatus = 'PENDING_DEPOSIT';
    submittedStatus = 'APPROVED';
    const client = renderDetail();
    expect(await screen.findByText('Giữ VIN chưa khóa cọc.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: '/staff/finance/sales' })).toBeNull();
    const printButton = screen.getByRole<HTMLButtonElement>('button', { name: /^in hợp đồng$/i });
    expect(printButton.disabled).toBe(true);
    fireEvent.click(await screen.findByRole('button', { name: 'Chốt bản in' }));
    expect(await screen.findByText('Hệ thống chốt bản in tự động')).toBeTruthy();
    await waitFor(() => expect(printButton.disabled).toBe(false));
    expect(screen.getByLabelText('Bản scan đã ký với khách')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Duyệt hợp đồng' })).toBeNull();
    expect(client.getQueryData(['sales', 'contract', 'contract-1'])).toMatchObject({ signedAt: null });
  });

  it('cho Thu ngân mở đúng lượt giữ và bỏ cảnh báo sau khi tải lại trạng thái LOCKED', async () => {
    auth.roles = ['FINANCE_CASHIER'];
    reservationStatus = 'PENDING_DEPOSIT';
    status = 'APPROVED';
    renderDetail();
    expect((await screen.findByRole('link', { name: '/staff/finance/sales' })).getAttribute('href'))
      .toBe('/staff/finance/sales?kind=deposit&source=hold-1');
    reservationStatus = 'LOCKED';
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại tiến độ' }));
    await waitFor(() => expect(screen.queryByText('Giữ VIN chưa khóa cọc.')).toBeNull());
  });

  it('hiển thị lỗi xác minh trước khi khóa cọc và giữ nguyên trạng thái chờ xác minh', async () => {
    startSignatureReview();
    reservationStatus = 'PENDING_DEPOSIT';
    apiError = 'DEPOSIT_NOT_CONFIRMED';
    const client = renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: 'Xác minh chữ ký' }));
    confirmAction();
    expect((await within(screen.getByRole('dialog')).findByRole('alert')).textContent)
      .toContain('cần xác nhận tiền cọc và khóa VIN trước');
    expect(client.getQueryData(['sales', 'contract-workflow', 'contract-1']))
      .toMatchObject({ status: 'PENDING_SIGNATURE_VERIFICATION', latestSignedDocument: { status: 'PENDING' } });
    expect(client.getQueryData(['sales', 'contract', 'contract-1'])).toMatchObject({ signedAt: null });
  });
});
