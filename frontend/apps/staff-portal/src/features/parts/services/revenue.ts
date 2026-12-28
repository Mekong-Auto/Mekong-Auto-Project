import { requestParts } from '@mekong/api-client';
import { fetchCustomerPartOrders, type StaffCustomerPartOrderDTO } from './parts-api';

type CounterSummary = { counterSaleRevenue: number; counterSaleCount: number };
type Order = Pick<StaffCustomerPartOrderDTO, 'status' | 'updatedAt' | 'totalAmount' | 'orderType'>;

export function vietnamDate(date: Date) {
  return new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}

function cents(value: number) {
  const amount = Math.round(value * 100);
  if (!Number.isFinite(value) || value < 0 || !Number.isSafeInteger(amount)) {
    throw new Error('Số tiền không hợp lệ');
  }
  return amount;
}

export function summarizeSales(summary: CounterSummary, orders: Order[], from: string, to: string) {
  const { counterSaleCount, counterSaleRevenue } = summary;
  if (!Number.isSafeInteger(counterSaleCount) || counterSaleCount < 0 || !Array.isArray(orders)) {
    throw new Error('Dữ liệu chứng từ không hợp lệ');
  }
  const counter = { label: 'Bán tại quầy', count: counterSaleCount, amount: cents(counterSaleRevenue) };
  const pickup = { label: 'Khách đến nhận', count: 0, amount: 0 };
  const service = { label: 'Đơn lắp đặt', count: 0, amount: 0 };
  for (const order of orders) {
    if (order.status !== 'COMPLETED') continue;
    // completeOrder ghi updatedAt theo UTC dưới dạng LocalDateTime không kèm múi giờ.
    const stamp = order.updatedAt;
    const day = vietnamDate(new Date(/[zZ]|[+-]\d\d:\d\d$/.test(stamp) ? stamp : stamp + 'Z'));
    if ((from && day < from) || (to && day > to)) continue;
    const row = order.orderType === 'PICKUP' ? pickup : order.orderType === 'SERVICE' ? service : null;
    if (!row) throw new Error('Loại đơn không hợp lệ');
    row.amount += cents(order.totalAmount);
    row.count++;
  }
  const rows = [counter, pickup, service];
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  if (!Number.isSafeInteger(total)) throw new Error('Tổng tiền vượt giới hạn');
  return {
    total: total / 100,
    count: rows.reduce((sum, row) => sum + row.count, 0),
    rows: rows.map(row => ({ ...row, amount: row.amount / 100 })),
  };
}

export async function fetchPartsRevenue(from: string, to: string, token?: string) {
  const query = new URLSearchParams();
  if (from) query.set('from', from + 'T00:00:00');
  if (to) query.set('to', to + 'T23:59:59.999999');
  // totalRevenue của analytics gồm giá vốn xuất xưởng và cả đơn chưa hoàn tất.
  const [summary, orders] = await Promise.all([
    requestParts<CounterSummary>('/analytics/revenue-summary' + (query.size ? '?' + query : ''), {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    }),
    fetchCustomerPartOrders({ status: 'COMPLETED' }, token),
  ]);
  return summarizeSales(summary, orders, from, to);
}
