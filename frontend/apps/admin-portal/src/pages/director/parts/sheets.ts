import {
  channels,
  group,
  sum,
  totals,
  dateVN,
  labels,
  type Cell,
  type Report,
  type Sheet,
  type Summary,
} from './report';
export function compact(value: number) {
  const n = Math.abs(value);
  if (n >= 1e9) return fmt.format(value / 1e9) + ' tỷ';
  if (n >= 1e6) return fmt.format(value / 1e6) + ' triệu';
  if (n >= 1e3) return fmt.format(value / 1e3) + ' nghìn';
  return fmt.format(value);
}
const fmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
export const display = (x: Cell) => (x == null ? '—' : typeof x === 'number' ? fmt.format(x) : x);
export function sheets(s: Summary, data: Report, from: string, to: string) {
  return {
    sku: {
      title: 'Hiệu quả theo mã phụ tùng',
      columns: ['Mã', 'Tên phụ tùng', 'SL bán', 'Doanh số', 'Giá vốn có chứng từ'],
      rows: s.best.map((i) => [i.sku, i.name, i.qty, i.gross, i.cost]),
    },
    inventory: {
      title: 'Tồn kho hiện tại',
      columns: [
        'Mã',
        'Tên phụ tùng',
        'Trạng thái',
        'Thực tế',
        'Đã giữ',
        'Khả dụng',
        'Tối thiểu',
        'Đơn vị',
        'Giá vốn',
        'Giá trị',
        'Vị trí',
        'Lần xuất cuối',
        'Thời gian tồn',
        'Kinh doanh',
      ],
      filter: 2,
      rows: s.stock.map((i) => [
        i.sku,
        i.name,
        i.state,
        i.stock,
        i.held,
        i.available,
        i.minimum,
        i.unit,
        i.cost,
        i.value,
        i.location,
        i.last_out ? dateVN(i.last_out) : null,
        i.ageBand,
        i.status === 'ACTIVE' ? 'Đang bán' : 'Ngừng bán',
      ]),
    },
    transactions: {
      title: 'Nhật ký giao dịch',
      columns: [
        'Ngày giờ',
        'Nghiệp vụ',
        'Tham chiếu',
        'Mã',
        'Tên phụ tùng',
        'Thay đổi',
        'Sau giao dịch',
        'Giá trị ±',
        'Vị trí',
        'Mã nhân viên',
      ],
      filter: 1,
      rows: data.movements.map((i) => [
        dateVN(i.stamp) + ' ' + i.stamp.slice(11, 16),
        labels[i.kind] ?? i.kind,
        i.ref,
        i.sku,
        i.name,
        i.qty,
        i.balance,
        i.cost == null ? null : i.qty * i.cost,
        i.location,
        i.actor,
      ]),
    },
    orders: {
      title: 'Đơn hãng tạo trong kỳ',
      columns: [
        'Mã PO',
        'Ngày đặt',
        'Trạng thái',
        'Đã đặt',
        'Đã nhận',
        'Tiến độ (%)',
        'Hẹn giao',
        'Hạn',
      ],
      filter: 2,
      rows: s.orders
        .filter((o) => o.day >= from && o.day <= to)
        .map((o) => [
          o.po,
          dateVN(o.day),
          o.status,
          o.qty,
          o.received,
          o.qty ? (100 * o.received) / o.qty : null,
          o.due ? dateVN(o.due) : null,
          o.late ? 'Quá hạn' : null,
        ]),
    },
    alerts: {
      title: 'Cảnh báo hiện tại',
      columns: ['Ưu tiên', 'Nhóm', 'Mã', 'Nội dung', 'SL', 'Chi tiết'],
      filter: 1,
      rows: s.alerts,
    },
    orderDetails: {
      title: 'Chi tiết đơn hãng trong kỳ và đơn còn mở',
      columns: [
        'Mã PO',
        'Trạng thái',
        'Mã',
        'Tên phụ tùng',
        'Đã đặt',
        'Đã nhận',
        'Hẹn giao',
        'Mã lệnh sửa chữa',
      ],
      filter: 1,
      rows: s.orders.flatMap((o) =>
        o.lines.map((l) => [
          o.po,
          o.status,
          l.sku,
          l.name,
          l.qty,
          l.received,
          l.due ? dateVN(l.due) : null,
          l.job,
        ]),
      ),
    },
    waiting: {
      title: 'Đơn khách và hàng giữ hiện tại',
      columns: ['Loại', 'Mã tham chiếu', 'Mã', 'Tên phụ tùng', 'SL', 'Từ ngày'],
      filter: 0,
      rows: data.waiting.map((i) => [
        labels[i.state] ?? i.state,
        i.ref,
        i.sku,
        i.name,
        i.qty,
        dateVN(i.day),
      ]),
    },
    sales: {
      title: 'Dòng bán trong kỳ',
      columns: [
        'Ngày',
        'Nguồn',
        'Mã giao dịch',
        'Mã',
        'Tên phụ tùng',
        'Số lượng',
        'Doanh số',
        'Giá vốn có chứng từ',
      ],
      filter: 1,
      rows: s.sales.map((i) => [
        dateVN(i.day),
        channels[i.channel],
        i.receipt,
        i.sku,
        i.name,
        i.qty,
        i.amount,
        i.cost,
      ]),
    },
    age: {
      title: 'Thời gian từ lần xuất gần nhất',
      columns: ['Thời gian', 'Số mã còn tồn', 'Giá trị (đồng)'],
      rows: group(
        s.stock.filter((i) => i.stock !== null && i.stock > 0),
        (i) => i.ageBand,
      ).map((items) => [items[0].ageBand, items.length, sum(items, (i) => i.value!)]),
    },
    channels: {
      title: 'Kết quả theo nguồn bán',
      columns: ['Nguồn', 'Giao dịch', 'Doanh số', 'Giá vốn có chứng từ', 'Tỷ trọng (%)'],
      rows: Object.entries(channels).map(([key, label]) => {
        const t = totals(s.sales.filter((i) => i.channel === key));
        return [
          label,
          t.count,
          t.gross,
          t.cost,
          s.revenue.gross ? (t.gross / s.revenue.gross) * 100 : null,
        ];
      }),
    },
  } satisfies Record<string, Sheet>;
}
