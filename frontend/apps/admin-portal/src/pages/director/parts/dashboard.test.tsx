/** @vitest-environment jsdom */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PartsDashboard } from './PartsDashboard';
import { validateReport, calculate, presetStart, shift, type Report, type Sale } from './report';
import { workbook } from './export';
import { compact, sheets } from './sheets';

vi.mock('@mekong/auth', () => ({ useAuth: () => ({ session: { accessToken: 'test' } }) }));
vi.mock('@mekong/api-client', () => ({ PARTS_API_BASE: 'https://test.invalid/api/v1/parts' }));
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
  receipt_total: 216,
  cost: 80,
};
const data: Report = {
  asOf: '2026-01-03T00:00:00+07:00',
  previousFrom: '2025-12-30',
  sales: [
    sale,
    { ...sale, sku: 'PT-002' },
    { ...sale, receipt: 'HD02', day: '2025-12-31', amount: 54, receipt_total: 54 },
  ],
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
      status: 'ACTIVE',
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
      cost: null,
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
  expect(s.revenue).toMatchObject({ gross: 216, cost: 160, count: 1 });
  expect(s.before.gross).toBe(54);
  expect([s.outgoing, s.value]).toEqual([1, 320]);
  expect(s.empty).toHaveLength(1);
  expect(s.low).toHaveLength(0);
  expect(s.stale).toHaveLength(1);
  expect(s.overdue[0].status).toBe('Nhận một phần');
  expect(s.alerts.some((row) => row[5] === 'JC1')).toBe(true);
});
it('không tạo cảnh báo từ PO hủy và không gán giá vốn khi chưa có giao dịch', () => {
  const s = calculate(
    { ...data, sales: [], orders: [{ ...data.orders[0], state: 'CANCELLED' }] },
    '2026-01-01',
    '2026-01-02',
  );
  expect(s.overdue).toHaveLength(0);
  expect(s.revenue.cost).toBeNull();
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

it('đối chiếu từng chứng từ và từ chối dữ liệu thiếu', () => {
  expect(validateReport(data)).toBe(data);
  expect(() => validateReport({ ...data, sales: [sale] })).toThrow();
  expect(() =>
    validateReport({ ...data, inventory: [{ ...data.inventory[0], available: 10 }] }),
  ).toThrow();
});
it('không dùng vốn hiện tại cho đơn khách và tính ngưỡng như kho Staff', () => {
  const report = validateReport({
    ...data,
    inventory: [{ ...data.inventory[0], held: 1, available: 3 }],
    sales: [{ ...sale, channel: 'PICKUP', cost: null, receipt_total: 108 }],
  });
  const s = calculate(report, '2026-01-01', '2026-01-02');
  expect(s.revenue.gross).toBe(108);
  expect(s.revenue.cost).toBeNull();
  expect(s.low).toHaveLength(1);
});

it('đối chiếu bảng xuất với doanh số ba kênh mà không tự điền vốn đơn khách', () => {
  const report = validateReport({
    ...data,
    sales: [
      ...data.sales,
      { ...sale, channel: 'PICKUP', cost: null, receipt_total: 108 },
      { ...sale, channel: 'SERVICE', cost: null, receipt_total: 108 },
    ],
  });
  const summary = calculate(report, '2026-01-01', '2026-01-02');
  const exported = sheets(summary, report, '2026-01-01', '2026-01-02');
  expect(exported.channels.rows.map((row) => row.slice(1))).toEqual([
    [1, 216, 160, 50],
    [1, 108, null, 25],
    [1, 108, null, 25],
  ]);
  expect(exported.sales.rows).toHaveLength(4);
  expect(summary.revenue).toMatchObject({ count: 3, gross: 432, cost: null });
});

it('giữ chi tiết đơn hãng còn mở ngoài kỳ và gom các dòng cùng phiếu trong kỳ', () => {
  const order = data.orders[0];
  const report = {
    ...data,
    orders: [
      order,
      { ...order, sku: 'PT-002', qty: 6, received: 3 },
      { ...order, po: 'PO2', day: '2025-12-31' },
    ],
  };
  const summary = calculate(report, '2026-01-01', '2026-01-02');
  const exported = sheets(summary, report, '2026-01-01', '2026-01-02');
  expect(summary.active).toHaveLength(2);
  expect(exported.orders.rows).toHaveLength(1);
  expect(exported.orders.rows[0].slice(3, 6)).toEqual([10, 5, 50]);
  expect(exported.orderDetails.rows.map((row) => row[0])).toEqual(['PO1', 'PO1', 'PO2']);
});

it('ghi đầy đủ đơn vị theo độ lớn của số liệu', () => {
  expect(compact(0)).toBe('0');
  expect(compact(12000)).toBe('12 nghìn');
  expect(compact(1850000)).toBe('1,85 triệu');
  expect(compact(-1250000)).toBe('-1,25 triệu');
  expect(compact(337180000000)).toBe('337,18 tỷ');
});
