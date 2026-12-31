export type Line = { sku: string; name: string };
export type Sale = Line & {
  day: string;
  channel: 'POS' | 'PICKUP' | 'SERVICE';
  receipt: string;
  qty: number;
  amount: number;
  receipt_total: number;
  cost: number | null;
};
type Stock = Line & {
  unit: string;
  minimum: number;
  cost: number;
  location: string | null;
  stock: number | null;
  held: number | null;
  available: number | null;
  last_out: string | null;
  status: 'ACTIVE' | 'DISCONTINUED';
};
type Movement = Line & {
  stamp: string;
  kind: string;
  ref: string | null;
  actor: string | null;
  qty: number;
  cost: number | null;
  location: string | null;
  balance: number;
};
type Order = Line & {
  po: string;
  state: string;
  day: string;
  due: string | null;
  qty: number;
  received: number;
  job: string | null;
};
type Waiting = Line & { ref: string; qty: number; day: string; state: string };
export type Report = {
  asOf: string;
  previousFrom: string;
  sales: Sale[];
  inventory: Stock[];
  movements: Movement[];
  orders: Order[];
  waiting: Waiting[];
};
export type Cell = number | string | null;
export type Sheet = {
  title: string;
  columns: string[];
  rows: Cell[][];
  filter?: number;
};
export const channels = { POS: 'Tại quầy', PICKUP: 'Khách đến lấy', SERVICE: 'Đặt kèm dịch vụ' };
export const labels: Record<string, string> = {
  INBOUND_PO: 'Nhập từ hãng',
  INBOUND_MANUAL: 'Nhập thủ công',
  OUTBOUND_WORKSHOP: 'Xuất xưởng',
  OUTBOUND_POS: 'Xuất tại quầy',
  STOCK_ADJUSTMENT: 'Điều chỉnh',
  DRAFT: 'Nháp',
  ORDERED_FACTORY: 'Đã đặt hãng',
  IN_TRANSIT: 'Đang vận chuyển',
  RECEIVED: 'Đã nhận đủ',
  CANCELLED: 'Đã hủy',
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  HELD: 'Đang giữ chỗ',
};
export const sum = <T>(items: T[], value: (item: T) => number) =>
  items.reduce((s, i) => s + value(i), 0);
export const dateVN = (s: string) => s.slice(0, 10).split('-').reverse().join('/');
export const daysBetween = (start: string, end: string) =>
  (Date.parse(end) - Date.parse(start)) / 86400000;
export const shift = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
export function presetStart(preset: string, today: string) {
  const month = Number(today.slice(5, 7));
  switch (preset) {
    case 'Hôm nay':
      return today;
    case '7 ngày qua':
      return shift(today, -6);
    case 'Quý này':
      return today.slice(0, 5) + String(month - ((month - 1) % 3)).padStart(2, '0') + '-01';
    case 'Năm nay':
      return today.slice(0, 4) + '-01-01';
    default:
      return today.slice(0, 8) + '01';
  }
}
function cents(v: number) {
  const n = Math.round(v * 100);
  if (!Number.isFinite(v) || v < 0 || !Number.isSafeInteger(n))
    throw new Error('Số tiền chứng từ không hợp lệ');
  return n;
}
export function validateReport(data: Report) {
  if (
    !data?.asOf ||
    !data.previousFrom ||
    ![data.inventory, data.sales, data.orders, data.movements, data.waiting].every(Array.isArray)
  )
    throw new Error('Thiếu dữ liệu Parts');
  for (const receipt of group(data.sales, (i) => i.channel + ':' + i.receipt)) {
    const total = cents(receipt[0].receipt_total);
    if (
      receipt.some(
        (i) =>
          !i.receipt ||
          !i.sku ||
          !Object.hasOwn(channels, i.channel) ||
          !Number.isSafeInteger(i.qty) ||
          i.qty <= 0 ||
          cents(i.receipt_total) !== total,
      ) ||
      sum(receipt, (i) => cents(i.amount)) !== total
    )
      throw new Error('Chênh lệch chứng từ');
  }
  for (const i of data.inventory) {
    if (
      !i.sku ||
      !Number.isFinite(i.cost) ||
      !Number.isFinite(i.minimum) ||
      !['ACTIVE', 'DISCONTINUED'].includes(i.status) ||
      (i.stock === null
        ? i.held !== null || i.available !== null
        : !Number.isInteger(i.stock) ||
          !Number.isInteger(i.held) ||
          i.available !== i.stock - i.held!)
    )
      throw new Error('Sai số lượng tồn kho');
  }
  return data;
}
export function totals(items: Sale[]) {
  const gross = sum(items, (i) => cents(i.amount)) / 100;
  const count = new Set(items.map((i) => i.channel + ':' + i.receipt)).size;
  const cost =
    items.length && items.every((i) => i.channel === 'POS' && i.cost != null)
      ? sum(items, (i) => cents(i.cost!)) / 100
      : null;
  return {
    gross,
    cost,
    count,
    average: count ? gross / count : null,
    qty: sum(items, (i) => i.qty),
  };
}
export function group<T>(items: T[], key: (i: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    const bucket = groups.get(id);
    if (bucket) bucket.push(item);
    else groups.set(id, [item]);
  }
  return [...groups.values()];
}
export function calculate(data: Report, from: string, to: string) {
  const today = data.asOf.slice(0, 10);
  const sales = data.sales.filter((i) => i.day >= from && i.day <= to);
  const revenue = totals(sales),
    before = totals(data.sales.filter((i) => i.day < from && i.day >= data.previousFrom));
  const best = group(sales, (i) => i.sku)
    .map((items) => ({ ...totals(items), sku: items[0].sku, name: items[0].name }))
    .sort((a, b) => b.qty - a.qty);
  const stock = data.inventory.map((i) => {
    const age = i.last_out ? daysBetween(i.last_out, today) : null;
    const ageBand =
      age === null
        ? 'Chưa ghi nhận xuất'
        : age >= 180
          ? 'Từ 180 ngày'
          : age >= 90
            ? '90–179 ngày'
            : age >= 60
              ? '60–89 ngày'
              : age >= 30
                ? '30–59 ngày'
                : 'Dưới 30 ngày';
    const state =
      i.available === null
        ? 'Thiếu dữ liệu'
        : i.available === 0
          ? 'Hết khả dụng'
          : i.available <= i.minimum
            ? 'Đến ngưỡng'
            : 'Đủ hàng';
    return { ...i, state, ageBand, age, value: i.stock === null ? null : i.stock * i.cost };
  });
  const known = stock.filter((i) => i.stock !== null);
  const low = stock.filter((i) => i.state === 'Đến ngưỡng'),
    empty = stock.filter((i) => i.available === 0);
  const stale = known.filter((i) => i.stock && i.age !== null && i.age >= 90);
  const value = known.length ? sum(known, (i) => i.value!) : null;
  const orders = group(data.orders, (i) => i.po).map((lines) => {
    const first = lines[0],
      qty = sum(lines, (i) => i.qty),
      received = sum(lines, (i) => i.received);
    const open = !['RECEIVED', 'CANCELLED'].includes(first.state);
    const late = Boolean(open && first.due && first.due < today && qty > received);
    return {
      ...first,
      lines,
      qty,
      received,
      open,
      late,
      status:
        open && received > 0 && received < qty
          ? 'Nhận một phần'
          : (labels[first.state] ?? first.state),
    };
  });
  const active = orders.filter((i) => i.open),
    overdue = active.filter((i) => i.late);
  const alerts: Cell[][] = [];
  for (const i of [...empty, ...low])
    alerts.push([
      i.available === 0 ? 'Cao' : 'Lưu ý',
      i.state,
      i.sku,
      i.name,
      i.available,
      'Tối thiểu ' + i.minimum,
    ]);
  for (const o of active) {
    if (o.late || o.state === 'DRAFT')
      alerts.push([
        o.late ? 'Cao' : 'Lưu ý',
        o.late ? 'PO quá hạn' : 'PO nháp',
        o.po,
        'Chưa nhận đủ',
        o.qty - o.received,
        o.due ? dateVN(o.due) : null,
      ]);
    for (const line of o.lines)
      if (line.job && line.qty > line.received)
        alerts.push([
          'Cao',
          'Xưởng chờ hàng',
          line.sku,
          line.name,
          line.qty - line.received,
          line.job,
        ]);
  }
  for (const i of stale)
    alerts.push(['Theo dõi', 'Chậm luân chuyển', i.sku, i.name, i.stock, i.age + ' ngày']);
  for (const i of data.waiting) {
    const age = daysBetween(i.day, today);
    if (i.state !== 'HELD' || age >= 7)
      alerts.push([
        'Lưu ý',
        i.state === 'HELD' ? 'Giữ từ 7 ngày' : 'Đơn khách chờ',
        i.sku,
        i.name,
        i.qty,
        i.ref + ' · ' + age + ' ngày',
      ]);
  }
  const movements = data.movements;
  const incoming = sum(
    movements.filter((m) => m.qty > 0),
    (i) => i.qty,
  );
  const outgoing = sum(
    movements.filter((m) => m.qty < 0),
    (i) => -i.qty,
  );
  return {
    sales,
    revenue,
    before,
    best,
    stock,
    low,
    empty,
    stale,
    value,
    orders,
    active,
    overdue,
    alerts,
    incoming,
    outgoing,
  };
}
export type Summary = ReturnType<typeof calculate>;
