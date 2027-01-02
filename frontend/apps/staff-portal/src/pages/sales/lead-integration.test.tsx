/** @vitest-environment jsdom */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { LeadCustomerConversion } from './LeadCustomerConversion';
import { LeadAssignmentHistory } from '@mekong/sales/pages/LeadAssignmentHistory';
import { LeadCreateDialog } from '@mekong/sales/pages/LeadCreateDialog';
import { LeadsPage } from './LeadsPage';
import { demoLeads } from '@mekong/sales/features/data/demo-leads';
import { useLeadAssignees } from '@mekong/sales/features/hooks/use-leads';

vi.mock('@mekong/api-client', () => ({
  apiEndpoints: { sales: 'http://localhost:8082', vehicle: 'http://localhost:8083' },
}));
vi.mock('@mekong/auth', () => ({
  useAuth: () => ({
    session: { accessToken: 'test-token' },
    user: {
      id: 'staff-1',
      roles: ['CAR_SALES_STAFF'],
      permissions: ['LEAD_VIEW', 'LEAD_CREATE', 'CUSTOMER_VIEW'],
    },
  }),
}));

const lead = {
  ...demoLeads[0],
  id: 'lead-1',
  status: 'NEW' as const,
  customerId: null,
  customer: null,
  customerConvertedAt: null,
};
const response = (data: unknown, status = 200, meta?: unknown) => ({
  ok: status < 400,
  status,
  text: async () => JSON.stringify(status >= 400 ? data : { data, meta }),
});
function mount(element: React.ReactNode, initialEntry = '/') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={client}>{element}</QueryClientProvider>
    </MemoryRouter>,
  );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Lead UI integration with Sales APIs', () => {
  it('opens the linked Lead even when it is outside the current board page', async () => {
    const linkedLead = { ...lead, id: 'linked-lead', contactFullName: 'Khách từ báo cáo' };
    const fetchMock = vi.fn(async (input: unknown) => {
      const { pathname } = new URL(String(input));
      if (pathname.endsWith('/leads/linked-lead')) return response(linkedLead);
      if (pathname.endsWith('/leads')) {
        return response([lead], 200, { page: 1, pageSize: 10, total: 1, totalPages: 1 });
      }
      return response([]);
    });
    vi.stubGlobal('fetch', fetchMock);

    mount(<LeadsPage />, '/staff/sales/leads?leadId=linked-lead');

    const detail = await screen.findByRole('complementary');
    expect(detail.textContent).toContain('Khách từ báo cáo');
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/leads/linked-lead'))).toBe(true);
  });

  it('requests and displays ten leads per page across the board', async () => {
    const leads = Array.from({ length: 11 }, (_, index) => ({
      ...lead,
      id: `paged-lead-${index + 1}`,
      contactFullName: `Khách phân trang ${index + 1}`,
    }));
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/leads')) {
        const page = Number(url.searchParams.get('page'));
        const pageSize = Number(url.searchParams.get('pageSize'));
        const start = (page - 1) * pageSize;
        return response(leads.slice(start, start + pageSize), 200, {
          page,
          pageSize,
          total: leads.length,
          totalPages: Math.ceil(leads.length / pageSize),
        });
      }
      return response(leads.find((entry) => url.pathname.endsWith(`/${entry.id}`)) ?? []);
    });
    vi.stubGlobal('fetch', fetchMock);

    mount(<LeadsPage />, '/staff/sales/leads');

    await screen.findByText('1–10 / 11');
    expect(screen.getAllByRole('button', { name: /Khách phân trang/ })).toHaveLength(10);

    fireEvent.click(screen.getByRole('button', { name: 'Sau' }));
    await screen.findByText('11–11 / 11');
    expect(screen.getAllByRole('button', { name: /Khách phân trang/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Sau' }).hasAttribute('disabled')).toBe(true);
    expect(fetchMock.mock.calls.some(([input]) => {
      const url = new URL(String(input));
      return url.pathname.endsWith('/leads') &&
        url.searchParams.get('page') === '2' && url.searchParams.get('pageSize') === '10';
    })).toBe(true);
  });

  it('creates a Lead from the Staff page without writing Customer and clears the Customer filter', async () => {
    let saved = false;
    const existingLead = { ...lead, status: 'NEGOTIATING', assignedSalesStaffId: 'staff-1' };
    const newLead = {
      ...lead,
      id: 'new-lead',
      contactFullName: 'Lead mới',
      assignedSalesStaffId: 'staff-1',
    };
    const meta = { page: 1, pageSize: 20, total: 1, totalPages: 1 };
    const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input));
      if (init?.method === 'POST') {
        saved = true;
        return response(newLead, 201);
      }
      if (url.pathname.endsWith('/sales/vehicle-catalog/models'))
        return response([
          {
            id: 1,
            modelCode: 'TEST',
            modelName: 'Test model',
            segment: 'SUV',
            manufacturer: 'Test',
          },
        ]);
      if (url.pathname.endsWith('/leads')) {
        const record = saved ? newLead : existingLead;
        const matches =
          !url.searchParams.get('status') || url.searchParams.get('status') === record.status;
        return response(matches ? [record] : [], 200, { ...meta, total: matches ? 1 : 0 });
      }
      if (/\/leads\/(lead-1|new-lead)$/.test(url.pathname))
        return response(saved ? newLead : existingLead);
      return response([], 200, { ...meta, total: 0, totalPages: 0 });
    });
    vi.stubGlobal('fetch', fetchMock);
    mount(<LeadsPage />, '/staff/sales/leads?customerId=old-customer');
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(existingLead.leadCode) }));
    await screen.findByText(/Thành công được ghi nhận tự động/);
    expect(screen.queryByText('Đánh dấu đã mua xe')).toBeNull();
    fireEvent.click(screen.getByText('Thêm Lead'));
    const dialog = screen.getByRole('dialog', { name: 'Thêm khách tiềm năng' });
    fireEvent.change(dialog.querySelector('input[autocomplete=name]')!, {
      target: { value: 'Lead mới' },
    });
    fireEvent.change(dialog.querySelector('input[autocomplete=tel]')!, {
      target: { value: '0912345678' },
    });
    fireEvent.change(dialog.querySelector('input[type=email]')!, {
      target: { value: 'lead@example.com' },
    });
    fireEvent.change(dialog.querySelector('input[autocomplete=street-address]')!, {
      target: { value: 'Test address' },
    });
    await waitFor(() =>
      expect(dialog.querySelector('select')?.textContent).toContain('Test model'),
    );
    fireEvent.change(dialog.querySelector('select')!, { target: { value: '1' } });
    fireEvent.submit(dialog.querySelector('form')!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const writes = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(writes).toHaveLength(1);
    expect(new URL(String(writes[0][0])).pathname).toBe('/api/v1/sales/leads');
    expect(JSON.parse(String(writes[0][1]?.body))).toMatchObject({
      contactFullName: 'Lead mới',
      contactPhone: '0912345678',
      contactEmail: 'lead@example.com',
      contactAddress: 'Test address',
    });
    expect(JSON.parse(String(writes[0][1]?.body))).not.toHaveProperty('customerId');
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([input]) => {
          const url = new URL(String(input));
          return url.pathname.endsWith('/leads') && !url.searchParams.has('customerId');
        }),
      ).toBe(true),
    );
  });
  it('requires an explicit existing Customer selection and converts a NEW Lead', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        response({
          matches: [
            {
              id: 'customer-1',
              fullName: 'Customer cũ',
              phone: '0912345678',
              email: null,
              matchedBy: ['PHONE'],
            },
          ],
          matchesRequireManager: false,
        }),
      )
      .mockResolvedValueOnce(
        response({
          ...lead,
          customerId: 'customer-1',
          customerConvertedAt: '2026-12-05T01:00:00Z',
        }),
      );
    vi.stubGlobal('fetch', fetchMock);
    mount(<LeadCustomerConversion lead={lead} canConvert />);
    fireEvent.click(screen.getByText('Chuyển thành Customer'));
    await screen.findByText(/Customer cũ/);
    expect((screen.getByText('Xác nhận chuyển đổi') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio'));
    fireEvent.click(screen.getByText('Xác nhận chuyển đổi'));
    await screen.findByText('Xem hồ sơ Customer đã chuyển đổi');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ customerId: 'customer-1' });
  });

  it('offers create-new only when no Customer matches and sends createNew=true', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ matches: [], matchesRequireManager: false }))
      .mockResolvedValueOnce(
        response({
          ...lead,
          customerId: 'customer-new',
          customerConvertedAt: '2026-12-05T01:00:00Z',
        }),
      );
    vi.stubGlobal('fetch', fetchMock);
    mount(<LeadCustomerConversion lead={lead} canConvert />);
    fireEvent.click(screen.getByText('Chuyển thành Customer'));
    fireEvent.click(await screen.findByRole('radio'));
    fireEvent.click(screen.getByText('Xác nhận chuyển đổi'));
    await screen.findByText('Xem hồ sơ Customer đã chuyển đổi');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ createNew: true });
  });

  it('blocks conversion when hidden matches require a Manager', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(response({ matches: [], matchesRequireManager: true }));
    vi.stubGlobal('fetch', fetchMock);
    mount(<LeadCustomerConversion lead={lead} canConvert />);
    fireEvent.click(screen.getByText('Chuyển thành Customer'));
    await screen.findByText(/Có hồ sơ cần quản lý/);
    expect(screen.queryByRole('radio')).toBeNull();
    expect((screen.getByText('Xác nhận chuyển đổi') as HTMLButtonElement).disabled).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('displays a preview error and retries without submitting a write', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ message: 'Tạm thời không khả dụng' }, 503))
      .mockResolvedValueOnce(response({ matches: [], matchesRequireManager: false }));
    vi.stubGlobal('fetch', fetchMock);
    mount(<LeadCustomerConversion lead={lead} canConvert />);
    fireEvent.click(screen.getByText('Chuyển thành Customer'));
    await screen.findByText('Tạm thời không khả dụng');
    expect((screen.getByText('Xác nhận chuyển đổi') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText('Thử lại'));
    await screen.findByRole('radio');
    expect(fetchMock.mock.calls.every(([, init]) => !init.method)).toBe(true);
  });

  it('does not offer conversion for LOST Leads or a read-only actor', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const view = mount(<LeadCustomerConversion lead={{ ...lead, status: 'LOST' }} canConvert />);
    expect(screen.queryByText('Chuyển thành Customer')).toBeNull();
    view.unmount();
    mount(<LeadCustomerConversion lead={lead} canConvert={false} />);
    expect(screen.queryByText('Chuyển thành Customer')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads persisted assignment history with 1-based pagination', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        response(
          [
            {
              id: 'assignment-1',
              leadId: 'lead-1',
              fromSalesStaffId: null,
              toSalesStaffId: 'staff-1',
              reason: 'Giao Lead mới',
              assignedAt: '2026-12-05T01:00:00Z',
            },
          ],
          200,
          { page: 1, pageSize: 20, total: 21, totalPages: 2 },
        ),
      )
      .mockResolvedValueOnce(
        response([], 200, { page: 2, pageSize: 20, total: 21, totalPages: 2 }),
      );
    vi.stubGlobal('fetch', fetchMock);
    mount(
      <LeadAssignmentHistory leadId="lead-1" team={[{ id: 'staff-1', name: 'Nhân viên A' }]} />,
    );
    await screen.findByText('Giao Lead mới');
    expect(screen.getByText(/Chưa phân công → Nhân viên A/)).toBeTruthy();
    fireEvent.click(screen.getByText('Sau'));
    await screen.findByText('Trang 2 / 2');
    expect(new URL(String(fetchMock.mock.calls[1][0])).searchParams.get('page')).toBe('2');
  });

  it('loads all active staff from the directory, including a member with zero Leads', async () => {
    function Directory() {
      const query = useLeadAssignees();
      return (
        <>
          {query.data?.map((staff) => (
            <span key={staff.id}>{staff.name}</span>
          ))}
        </>
      );
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValue(response([{ id: 'zero-leads', name: 'Nhân viên mới' }]));
    vi.stubGlobal('fetch', fetchMock);
    mount(<Directory />);
    await screen.findByText('Nhân viên mới');
    expect(String(fetchMock.mock.calls[0][0])).toContain('/leads/assignees');
    expect(screen.queryByText('Nhân viên hiện tại')).toBeNull();
  });

  it('allows Manager to create an unassigned Lead and requires email and address', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        response([
          {
            id: 1,
            modelCode: 'TEST',
            modelName: 'Test model',
            segment: 'SUV',
            manufacturer: 'Test',
          },
        ]),
      ),
    );
    const onCreate = vi.fn().mockResolvedValue(undefined);
    mount(
      <LeadCreateDialog
        accessToken="test-token"
        demoMode={false}
        onClose={() => {}}
        onCreate={onCreate}
        assigneeOptions={[]}
      />,
    );
    const inputs = [...document.querySelectorAll('input')];
    const email = document.querySelector('input[type=email]') as HTMLInputElement;
    const address = document.querySelector(
      'input[autocomplete=street-address]',
    ) as HTMLInputElement;
    expect(email.required).toBe(true);
    expect(address.required).toBe(true);
    fireEvent.change(inputs[0], { target: { value: 'Test Lead' } });
    fireEvent.change(inputs[1], { target: { value: '0912345678' } });
    fireEvent.change(email, { target: { value: 'lead@example.com' } });
    fireEvent.change(address, { target: { value: 'Test address' } });
    await screen.findByText('TEST — Test model');
    const modelSelect = [...document.querySelectorAll('select')].find((select) =>
      select.textContent?.includes('Chọn dòng xe'),
    )!;
    fireEvent.change(modelSelect, { target: { value: '1' } });
    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(onCreate).toHaveBeenCalledOnce());
    expect(onCreate.mock.calls[0][0].assignedSalesStaffId).toBe('');
  });

  it('displays SCORED AI metadata after GET reload while hiding 0/COLD or old HOT on NOT_SCORED/unverified leads', async () => {
    const scoredLead = {
      ...lead,
      id: 'lead-scored',
      leadCode: 'LEAD-2026-0901',
      contactFullName: 'Scored Lead',
      score: 84.5,
      temperature: 'HOT' as const,
      aiScoringStatus: 'SCORED' as const,
      aiModelVersion: 'rf-v1',
      aiScoredAt: '2026-12-06T10:00:00Z',
    };
    const notScoredOldHotLead = {
      ...lead,
      id: 'lead-not-scored-hot',
      leadCode: 'LEAD-2026-0902',
      contactFullName: 'Old Hot Not Scored',
      score: 88,
      temperature: 'HOT' as const,
      aiScoringStatus: 'NOT_SCORED' as const,
      aiModelVersion: null,
      aiScoredAt: null,
    };
    const unavailableLead = {
      ...lead,
      id: 'lead-unavail',
      leadCode: 'LEAD-2026-0903',
      contactFullName: 'Unavailable Lead',
      score: 0,
      temperature: 'COLD' as const,
      aiScoringStatus: 'UNAVAILABLE' as const,
      aiModelVersion: null,
      aiScoredAt: null,
    };
    const legacyUnverifiedLead = {
      ...lead,
      id: 'lead-legacy',
      leadCode: 'LEAD-2026-0904',
      contactFullName: 'Legacy Unverified Lead',
      score: 91,
      temperature: 'HOT' as const,
      aiScoringStatus: undefined,
      aiModelVersion: undefined,
      aiScoredAt: undefined,
    };

    const allLeads = [scoredLead, notScoredOldHotLead, unavailableLead, legacyUnverifiedLead];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const parsed = new URL(String(input));
        if (parsed.pathname.endsWith('/leads/assignees')) return response([]);
        if (parsed.pathname.endsWith('/leads/metrics')) {
          return response({ total: 4, hot: 1, overdueFollowUp: 0, needFollowUp: 0 });
        }
        if (parsed.pathname.endsWith('/leads/lead-scored/activities')) return response([]);
        if (parsed.pathname.endsWith('/leads/lead-scored')) return response(scoredLead);
        if (parsed.pathname.endsWith('/leads')) {
          const statusParam = parsed.searchParams.get('status');
          const items = statusParam ? allLeads.filter((item) => item.status === statusParam) : allLeads;
          return response(items, 200, {
            page: 1,
            pageSize: 50,
            total: items.length,
            totalPages: items.length ? 1 : 0,
          });
        }
        return response([], 200, { page: 1, pageSize: 50, total: 0, totalPages: 0 });
      }),
    );

    mount(<LeadsPage />);

    await screen.findAllByText('Scored Lead');
    expect(screen.getByText('Điểm 84.5 · rf-v1')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Scored Lead/ }));
    expect(await screen.findByText(/Model rf-v1/)).toBeTruthy();
    expect(screen.getByText(/kết quả hợp lệ gần nhất\. Hệ thống tự chấm lại khi ghi nhận hoạt động chăm sóc, thay đổi ngân sách/i)).toBeTruthy();
    expect(screen.getByText('Chưa chấm AI')).toBeTruthy();
    expect(screen.getByText('AI không khả dụng')).toBeTruthy();
    expect(screen.getByText('Chưa xác minh / chưa chấm')).toBeTruthy();
    expect(screen.queryByText(/Điểm 88/)).toBeNull();
    expect(screen.queryByText(/Điểm 91/)).toBeNull();
    expect(screen.queryByText(/Điểm 0\b/)).toBeNull();
    expect(screen.getAllByText('HOT')).toHaveLength(1);
  });

  it('hides customer detail panel initially, shows on first click, and hides on second click', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const parsed = new URL(String(input));
        if (parsed.pathname.endsWith('/leads') && !parsed.searchParams.get('status')) {
          return response([lead], 200, { page: 1, pageSize: 50, total: 1, totalPages: 1 });
        }
        if (parsed.pathname.endsWith(`/leads/${lead.id}`)) return response(lead);
        return response([], 200, { page: 1, pageSize: 50, total: 0, totalPages: 0 });
      }),
    );

    mount(<LeadsPage />);

    const card = await screen.findByRole('button', { name: new RegExp(lead.leadCode) });
    expect(screen.queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull();
    expect(screen.queryByText('Lịch sử phân công')).toBeNull();

    fireEvent.click(card);
    expect(await screen.findByRole('button', { name: 'Chỉnh sửa' })).toBeTruthy();
    expect(screen.getByText('Lịch sử phân công')).toBeTruthy();

    fireEvent.click(card);
    expect(screen.queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull();
    expect(screen.queryByText('Lịch sử phân công')).toBeNull();
  });
});
