/** @vitest-environment jsdom */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PartsDashboard } from './PartsDashboard';
import { calculate, presetStart, shift, type Report, type Sale } from './report';
import { workbook } from './export';

vi.mock('@mekong/auth', () => ({ useAuth: () => ({ session: { accessToken: 'test' } }) }));
vi.mock('@mekong/api-client', () => ({ apiEndpoints: { auth: 'https://test.invalid' } }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const line = { sku: 'PT-001', name: 'Lọc dầu' };
const sale: Sale = {
  ...line,
  day: '2026-01-01',
  channel: 'POS',
  receipt: 'HD01',
  qty: 1,
  amount: 108,
  cost: 80,
};
const data: Report = {
  asOf: '2026-01-03T00:00:00+07:00',
  previousFrom: '2025-12-30',
  sales: [sale, { ...sale, sku: 'PT-002' }, { ...sale, day: '2025-12-31', amount: 54 }],
  inventory: [
    {
      ...line,
      minimum: 3,
      unit: 'Cái',
      location: 'A',
      stock: 4,
      held: 4,
      available: 0,
      cost: 80,
      after_start: -2,
      after_end: -1,
      last_out: '2025-10-01',
    },
  ],
  movements: [
    {
      ...line,
      stamp: '2026-01-01 12:00:00',
      kind: 'OUTBOUND_WORKSHOP',
      ref: 'WO1',
      qty: -1,
      balance: 5,
      cost: 80,
      actor: null,
      location: null,
    },
  ],
  orders: [
    {
      ...line,
      po: 'PO1',
      state: 'IN_TRANSIT',
      qty: 4,
      received: 2,
      job: 'JC1',
      day: '2026-01-01',
      due: '2026-01-02',
    },
  ],
  waiting: [],
};
it('tách kỳ, đếm một lần mỗi hóa đơn và loại xuất xưởng khỏi doanh thu', () => {
  const s = calculate(data, '2026-01-01', '2026-01-02');
  expect(s.revenue).toMatchObject({ net: 200, gross: 216, profit: 40, count: 1, margin: 20 });
  expect(s.before.net).toBe(50);
  expect([s.outgoing, s.opening, s.closing, s.value]).toEqual([80, 480, 400, 320]);
  expect(s.empty).toHaveLength(1);
  expect(s.low).toHaveLength(0);
  expect(s.stale).toHaveLength(1);
  expect(s.overdue[0].status).toBe('Nhận một phần');
  expect(s.alerts.some((row) => row[5] === 'JC1')).toBe(true);
});
it('không tạo cảnh báo từ PO hủy và không gán biên lãi khi chưa có giao dịch', () => {
  const s = calculate(
    { ...data, sales: [], orders: [{ ...data.orders[0], state: 'CANCELLED' }] },
    '2026-01-01',
    '2026-01-02',
  );
  expect(s.overdue).toHaveLength(0);
  expect(s.revenue.margin).toBeNull();
  expect(presetStart('Quý này', '2026-12-31')).toBe('2026-10-01');
  expect(shift('2024-03-01', -1)).toBe('2024-02-29');
});
it('giữ mã dạng văn bản và mã hóa ký tự XML khi xuất Excel', () => {
  const xml = workbook([{ title: 'A&B', columns: ['SKU'], rows: [['=X<1']] }]);
  expect(xml).toContain('ss:Type="String">=X&lt;1');
  expect(xml).toContain('A&amp;B');
  expect(
    new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror'),
  ).toBeNull();
});
it('chỉ đọc báo cáo với Bearer, mở cảnh báo và tìm kiếm không dấu', async () => {
  const fetcher = vi.fn(async () => Response.json({ data }));
  vi.stubGlobal('fetch', fetcher);
  render(<PartsDashboard />);
  fireEvent.click(await screen.findByRole('button', { name: /PO quá hạn/ }));
  expect(screen.getByText('PO1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Tồn kho' }));
  fireEvent.change(screen.getByLabelText('Tìm trong Tồn kho hiện tại'), {
    target: { value: 'loc dau' },
  });
  expect(screen.getByText('PT-001')).toBeTruthy();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledWith(
    expect.stringContaining('/parts/analytics/director/dashboard?'),
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer test' }) }),
  );
});
it('báo lỗi phân quyền thay vì hiển thị số 0', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 403 }));
  render(<PartsDashboard />);
  expect((await screen.findByRole('alert')).textContent).toContain('chưa có quyền');
  expect(screen.queryByText('Excel')).toBeNull();
});
