/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CustomerResponse } from '../../features/sales/types';
import type { ContractWorkflow, ContractWorkflowStatus, SalesContract } from '../../features/sales/services/contracts';
import { EMPTY_PRINT_DRAFT, contractPrintDraftKey, saveContractPrintDraft } from '../../features/sales/lib/contract-print-draft';
import { ContractDetailPage } from './ContractDetailPage';

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: { id: 'staff-1', roles: ['CAR_SALES_STAFF'] }, session: { accessToken: 'sales-token' } }),
}));
vi.mock('@mekong/api-client', () => ({ apiEndpoints: { sales: 'http://gateway.test' } }));
vi.mock('./ContractPreDeliveryAccessories', () => ({ ContractPreDeliveryAccessories: () => null }));
vi.mock('./ContractRegistrationExpense', () => ({ ContractRegistrationExpense: () => null }));
vi.mock('./ContractVehicleHandover', () => ({ ContractVehicleHandover: () => null }));

const contract: SalesContract = {
  id: 'contract-1', contractNumber: 'HDMB-2026-0208', leadId: 'lead-1', customerId: 'customer-1',
  customer: { id: 'customer-1', fullName: 'Tên trên hợp đồng', phone: '0901234567' },
  salesStaffId: 'staff-1', vin: 'RLLAB12C3S0000001', quotationId: null, reservationId: null,
  totalPrice: '1415000000.00', paidAmount: 0, contractStatus: 'DRAFT', paymentMethodExpected: 'BANK_TRANSFER',
  signedAt: '2026-12-26T18:00:00Z', pdiPassedSnapshot: false, createdAt: '2026-12-25', updatedAt: '2026-12-25',
};

const customer: CustomerResponse = {
  id: 'customer-1', userId: null, salesStaffId: 'staff-1', fullName: 'Nguyễn Thị An', phone: '0901234567', email: null,
  identityNumber: '079012345678', address: 'Địa chỉ liên hệ CRM', preferredContactMethod: 'PHONE',
  consentMarketing: false, createdAt: null, updatedAt: null,
};

function renderContract(customerResponse: CustomerResponse, currentContract = contract, status: ContractWorkflowStatus = 'DRAFT') {
  let workflow: ContractWorkflow = { contractId: currentContract.id, status, events: [], latestSignedDocument: null };
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const { pathname } = new URL(String(input));
    if (pathname.endsWith('/contracts/contract-1')) return Response.json({ data: currentContract });
    if (pathname.endsWith('/contracts/contract-1/workflow')) {
      return Response.json({ data: workflow });
    }
    if (pathname.endsWith('/contracts/contract-1/workflow/signed-document')) {
      workflow = { ...workflow, status: 'PENDING_SIGNATURE_VERIFICATION' };
      return Response.json({ data: workflow });
    }
    if (pathname.endsWith('/customers/customer-1')) return Response.json({ data: customerResponse });
    if (pathname.endsWith('/leads/lead-1')) return Response.json({ data: { id: 'lead-1' } });
    throw new Error(`Unexpected API: ${pathname}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/sales/contracts/contract-1']}>
        <Routes><Route path="/staff/sales/contracts/:contractId" element={<ContractDetailPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fetchMock;
}

async function openPrintDialog() {
  fireEvent.click(await screen.findByRole('button', { name: 'Chỉnh bản in' }));
  return within(screen.getByRole('dialog'));
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Bản in hợp đồng mua bán xe ô tô', () => {
  it('tự điền từ hợp đồng và CRM, in tên đã sửa trên 3 trang và giữ chế độ in tóm tắt', async () => {
    const fetchMock = renderContract({
      ...customer, dateOfBirth: '1988-05-04', identityIssueDate: '2022-06-03',
      identityIssuePlace: 'Công an Đồng Nai', permanentAddress: 'Biên Hòa, Đồng Nai',
    });
    const printedSheets: (HTMLElement | null)[] = [];
    vi.spyOn(window, 'print').mockImplementation(() => {
      printedSheets.push(document.getElementById('contract-legal-print-sheet'));
    });

    const dialog = await openPrintDialog();
    await waitFor(() => expect((dialog.getByLabelText('Họ tên bên mua') as HTMLInputElement).value).toBe('Nguyễn Thị An'));
    expect((dialog.getByLabelText('Ngày lập hợp đồng') as HTMLInputElement).value).toBe('2026-12-27');
    expect((dialog.getByLabelText('Năm sinh') as HTMLInputElement).value).toBe('1988');
    expect((dialog.getByLabelText('Số CMND/CCCD') as HTMLInputElement).value).toBe(customer.identityNumber);
    expect((dialog.getByLabelText('Ngày cấp') as HTMLInputElement).value).toBe('2022-06-03');
    expect((dialog.getByLabelText('Nơi cấp') as HTMLInputElement).value).toBe('Công an Đồng Nai');
    expect((dialog.getByLabelText('Hộ khẩu thường trú') as HTMLInputElement).value).toBe('Biên Hòa, Đồng Nai');
    expect(dialog.getByText(contract.vin)).toBeDefined();

    fireEvent.change(dialog.getByLabelText('Họ tên bên mua'), { target: { value: 'Trần Thị Bình' } });
    fireEvent.change(dialog.getByLabelText('Đại diện bên bán'), { target: { value: 'Lê Văn Minh' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu dữ liệu in' }));
    expect(printedSheets).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'In hợp đồng (3 trang)' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    expect(printedSheets).toHaveLength(1);
    const printSheet = printedSheets[0]!;
    expect(printSheet.parentElement).toBe(document.body);
    const sheet = within(printSheet);
    expect(sheet.getAllByLabelText(/^Trang [1-3]$/)).toHaveLength(3);
    expect(sheet.getAllByText(/^ĐIỀU [1-8]:/)).toHaveLength(8);
    expect(sheet.getByText('Ông/bà: Trần Thị Bình')).toBeDefined();
    expect(sheet.getByText('Đại diện: Lê Văn Minh')).toBeDefined();
    expect(sheet.getByText('Cấp ngày: 03/06/2022')).toBeDefined();
    expect(sheet.getByText('1.415.000.000 VNĐ')).toBeDefined();
    expect(sheet.getByText('Bằng chữ: Một tỷ bốn trăm mười lăm triệu đồng')).toBeDefined();
    expect(sheet.getByText('Phương thức thanh toán: Chuyển khoản')).toBeDefined();
    expect(document.querySelector('#contract-print-sheet')).not.toBeNull();

    act(() => { window.dispatchEvent(new Event('afterprint')); });
    const reopened = await openPrintDialog();
    expect((reopened.getByLabelText('Họ tên bên mua') as HTMLInputElement).value).toBe('Trần Thị Bình');
    fireEvent.click(reopened.getByRole('button', { name: 'Quay lại' }));
    fireEvent.click(screen.getByRole('button', { name: 'In tóm tắt' }));
    expect(printedSheets).toEqual([printSheet, null]);
    expect(fetchMock.mock.calls.every(([, init]) => !init?.method || init.method === 'GET')).toBe(true);
  });

  it('dùng địa chỉ CRM khi thiếu địa chỉ thường trú và để trống các trường chưa có dữ liệu', async () => {
    renderContract(customer, { ...contract, signedAt: null, totalPrice: 820000000 }, 'APPROVED');
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const dialog = await openPrintDialog();
    await waitFor(() => expect((dialog.getByLabelText('Hộ khẩu thường trú') as HTMLInputElement).value).toBe(customer.address));
    expect(dialog.getByText(/Vui lòng đối chiếu với thông tin thường trú/)).toBeDefined();
    expect((dialog.getByLabelText('Năm sinh') as HTMLInputElement).value).toBe('');
    expect((dialog.getByLabelText('Ngày cấp') as HTMLInputElement).value).toBe('');

    fireEvent.click(dialog.getByRole('button', { name: 'Quay lại' }));
    fireEvent.click(screen.getByRole('button', { name: 'In hợp đồng (3 trang)' }));
    const sheet = within(document.getElementById('contract-legal-print-sheet')!);
    expect(sheet.getByText('Cấp ngày: ............')).toBeDefined();
    expect(sheet.getByText('Biển số: ............')).toBeDefined();
    expect(sheet.getByText('Bằng chữ: Tám trăm hai mươi triệu đồng')).toBeDefined();
  });

  it('in thẳng dữ liệu lưu từ màn tạo hợp đồng và ưu tiên giá trị đã nhập', async () => {
    saveContractPrintDraft(contractPrintDraftKey('staff-1', contract.id), {
      ...EMPTY_PRINT_DRAFT,
      buyerName: 'Người mua trên bản in',
      sellerRepresentative: 'Đại diện đã nhập',
      plateNumber: '60A-123.45',
      accessoryDetails: '01 camera hành trình',
      deliveryLocation: 'Biên Hòa',
    });
    renderContract(customer);
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    fireEvent.click(await screen.findByRole('button', { name: 'In hợp đồng (3 trang)' }));

    expect(print).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    const sheet = within(document.getElementById('contract-legal-print-sheet')!);
    expect(sheet.getByText('Ông/bà: Người mua trên bản in')).toBeDefined();
    expect(sheet.getByText('Đại diện: Đại diện đã nhập')).toBeDefined();
    expect(sheet.getByText('Biển số: 60A-123.45')).toBeDefined();
    expect(sheet.getByText('Phụ kiện: 01 camera hành trình')).toBeDefined();
    expect(sheet.getByText('Địa điểm: Biên Hòa')).toBeDefined();
    expect(sheet.getByText(`Số khung (VIN): ${contract.vin}`)).toBeDefined();
  });

  it('khôi phục thông tin bổ sung từ trình duyệt khi không còn phiên cũ', async () => {
    localStorage.setItem(contractPrintDraftKey('staff-1', contract.id), JSON.stringify({
      sellerName: 'Mekong Auto', deliveryLocation: 'Chi nhánh Biên Hòa', numberOfCopies: '4', buyerName: 'Tên ngoài phần bổ sung',
    }));
    renderContract(customer, { ...contract, signedAt: null }, 'APPROVED');
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const button = await screen.findByRole<HTMLButtonElement>('button', { name: 'In hợp đồng (3 trang)' });
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    const sheet = within(document.getElementById('contract-legal-print-sheet')!);
    expect(sheet.getByText('Tên bên bán: Mekong Auto')).toBeDefined();
    expect(sheet.getByText('Địa điểm: Chi nhánh Biên Hòa')).toBeDefined();
    expect(sheet.getByText(/lập thành 4 bản/)).toBeDefined();
    expect(sheet.getByText('Ông/bà: Nguyễn Thị An')).toBeDefined();
  });

  it('giữ form và yêu cầu chỉnh sửa nếu nội dung vượt khổ in', async () => {
    renderContract(customer);
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.id === 'contract-legal-print-sheet') return new DOMRect(0, 0, 640, 960);
      if (this.classList.contains('contract-legal-first-page')) return new DOMRect(0, 0, 640, 1000);
      return new DOMRect();
    });

    const dialog = await openPrintDialog();
    fireEvent.change(dialog.getByLabelText('Họ tên bên mua'), { target: { value: 'Tên đã sửa' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu dữ liệu in' }));
    fireEvent.click(screen.getByRole('button', { name: 'In hợp đồng (3 trang)' }));
    expect(screen.getByRole('alert').textContent).toContain('Nội dung vượt quá khổ A4');
    const reopened = await openPrintDialog();
    expect((reopened.getByLabelText('Họ tên bên mua') as HTMLInputElement).value).toBe('Tên đã sửa');
    expect(print).not.toHaveBeenCalled();
    expect(document.getElementById('contract-legal-print-sheet')).toBeNull();
  });
});

describe('Duyệt và nộp bản scan hợp đồng', () => {
  it.each([
    ['DRAFT', 'Bản in chính thức mở sau khi quản lý duyệt hợp đồng.'],
    ['PENDING_REVIEW', 'Bản in chính thức mở sau khi quản lý duyệt hợp đồng.'],
    ['CHANGES_REQUESTED', 'Bản in chính thức mở sau khi quản lý duyệt hợp đồng.'],
    ['PENDING_SIGNATURE_VERIFICATION', 'Bản scan đang chờ quản lý xác minh.'],
  ] as const)('khóa in chính thức ở trạng thái %s khi chưa có ngày ký', async (status, reason) => {
    renderContract(customer, { ...contract, signedAt: null }, status);
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    expect(await screen.findByText(reason)).toBeDefined();
    const officialPrint = screen.getByRole<HTMLButtonElement>('button', { name: 'In hợp đồng (3 trang)' });
    expect(officialPrint.disabled).toBe(true);
    fireEvent.click(officialPrint);
    expect(print).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'In tóm tắt' }));
    expect(print).toHaveBeenCalledOnce();
  });

  it('hiện ba bước sau khi duyệt, chặn file sai và gửi đúng bản scan để quản lý xác minh', async () => {
    const fetchMock = renderContract(customer, { ...contract, signedAt: null }, 'APPROVED');
    const guide = within(await screen.findByRole('region', { name: 'Ký và nộp bản scan' }));
    expect(guide.getAllByRole('listitem')).toHaveLength(3);
    expect(guide.getByText(/để hai bên ký tươi/)).toBeDefined();
    expect(guide.getByText(/PDF, JPG hoặc PNG, tối đa 10 MB/)).toBeDefined();
    expect(guide.getByText(/Quản lý bán hàng sẽ kiểm tra và xác minh/)).toBeDefined();
    expect(guide.getByText('Đã xác minh bản ký')).toBeDefined();
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'In hợp đồng (3 trang)' }).disabled).toBe(false));
    const input = guide.getByLabelText('Bản scan đã ký với khách');
    const submit = guide.getByRole<HTMLButtonElement>('button', { name: 'Tải lên & gửi xác minh' });
    expect(submit.disabled).toBe(true);

    fireEvent.change(input, { target: { files: [new File(['text'], 'hop-dong.txt', { type: 'text/plain' })] } });
    expect(guide.getByRole('alert').textContent).toBe('Chỉ nhận file PDF, JPG hoặc PNG.');
    expect(submit.disabled).toBe(true);
    const oversizedFile = new File(['%PDF'], 'qua-lon.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversizedFile, 'size', { value: 10 * 1024 * 1024 + 1 });
    fireEvent.change(input, { target: { files: [oversizedFile] } });
    expect(guide.getByRole('alert').textContent).toBe('Dung lượng file vượt quá 10 MB.');
    expect(submit.disabled).toBe(true);
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);

    const validFile = new File(['%PDF'], 'hop-dong-da-ky.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [validFile] } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    expect(await screen.findByText('Bản scan đang chờ quản lý xác minh.')).toBeDefined();
    const upload = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith('/workflow/signed-document') && init?.method === 'POST');
    expect((upload?.[1]?.body as FormData).get('file')).toBe(validFile);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'In hợp đồng (3 trang)' }).disabled).toBe(true);
  });
});
