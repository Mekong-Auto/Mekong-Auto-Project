import { useEffect, useMemo, useState } from 'react';
import { PARTS_API_BASE } from '@mekong/api-client';
import { useAuth } from '@mekong/auth';
import {
  ChartNoAxesCombined,
  Store,
  ShoppingBag,
  ReceiptText,
  Warehouse,
  TriangleAlert,
  PackageX,
  Truck,
  Package,
  ClipboardList,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Wallet,
  CalendarDays,
  Clock3,
  ChevronRight,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import {
  calculate,
  validateReport,
  totals,
  dateVN,
  daysBetween,
  group,
  presetStart,
  sum,
  type Report,
  type Sheet,
} from './report';
import { Table } from './tables';
import { compact, display, sheets } from './sheets';
import { Sources, Top, Trend } from './Charts';
import { excel, printReport } from './export';
import './dashboard.css';

const tabs = [
  'Tổng quan',
  'Doanh thu & giá vốn',
  'Tồn kho',
  'Nhập – xuất',
  'Đặt hàng hãng',
  'Hàng chờ & cảnh báo',
];
const presets = ['Hôm nay', '7 ngày qua', 'Tháng này', 'Quý này', 'Năm nay', 'Tùy chọn'];
const todayVN = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
type Metric = [string, number | null, string?, (number | null)?];
const salesIcons = [ChartNoAxesCombined, Store, ShoppingBag, ReceiptText];
const metricIcons = [
  [...salesIcons, Warehouse, TriangleAlert, PackageX, Truck],
  [...salesIcons, Wallet, Package, ClipboardList, ReceiptText],
  [Warehouse, Package, TriangleAlert, PackageX, Warehouse, ClipboardList, Package, Clock3],
  [ReceiptText, ArrowDownLeft, ArrowUpRight, ArrowLeftRight],
  [ClipboardList, Package, Warehouse, PackageX, Truck, ReceiptText, Truck, Clock3],
  [Clock3, Package, Warehouse, ShoppingBag],
];

function Metrics({ items, compare, tab }: { items: Metric[]; compare: boolean; tab: number }) {
  return (
    <div className="pd-metrics">
      {items.map(([label, value, unit = '', old], index) => {
        const Icon = metricIcons[tab][index] ?? Package;
        const warning = value && (Icon === TriangleAlert || Icon === PackageX || Icon === Clock3);
        const formatted = value == null ? '—' : unit === 'đồng' ? compact(value) : display(value);
        const [amount, scale] = String(formatted).split(' ');
        const delta = old != null && value != null ? value - old : null;
        const change =
          delta == null
            ? null
            : unit === '%'
              ? display(delta) + ' điểm %'
              : old
                ? display((delta / Math.abs(old)) * 100) + '%'
                : null;
        return (
          <article key={label}>
            <span className="pd-metric-label">
              {label}
              <Icon size={30} aria-hidden="true" className={warning ? 'pd-icon-warn' : ''} />
            </span>
            <strong title={value == null ? '—' : display(value) + ' ' + unit}>
              {amount}{' '}
              {value != null && unit && <span>{[scale, unit].filter(Boolean).join(' ')}</span>}
            </strong>
            {compare && old !== undefined && (
              <small className={delta && change ? (delta > 0 ? 'pd-green' : 'pd-red') : ''}>
                {change && delta !== null
                  ? (delta > 0 ? '+' : '') + change + ' so với kỳ trước'
                  : 'Kỳ trước ' + display(old) + ' ' + unit}
              </small>
            )}
          </article>
        );
      })}
    </div>
  );
}
export function PartsDashboard() {
  const { session } = useAuth();
  const token = session?.accessToken;
  const today = todayVN();
  const [preset, setPreset] = useState('Tháng này');
  const [from, setFrom] = useState(() => presetStart('Tháng này', today)),
    [to, setTo] = useState(today);
  const [compare, setCompare] = useState(true),
    [refresh, setRefresh] = useState(0);
  const [tab, setTab] = useState(0),
    [filter, setFilter] = useState('');
  const [data, setData] = useState<Report | null>(null),
    [error, setError] = useState('');
  const valid = from >= '1970-01-01' && from <= to && to <= today && daysBetween(from, to) < 366;
  useEffect(() => {
    setData(null);
  }, [token, from, to]);
  useEffect(() => {
    setError('');
    if (!valid || !token) return;
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 30000);
    fetch(PARTS_API_BASE + '/analytics/director/dashboard?' + new URLSearchParams({ from, to }), {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const { data } = await res.json();
        if (active) setData(validateReport(data));
      })
      .catch((err) => {
        if (active) {
          setData(null);
          setError(
            err.message === '403'
              ? 'Tài khoản chưa có quyền xem báo cáo phụ tùng.'
              : err.message === '401'
                ? 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.'
                : 'Không tải được báo cáo. Hãy kiểm tra kết nối và phiên bản dịch vụ Parts.',
          );
        }
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [token, from, to, refresh, valid]);
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === 'visible') setRefresh((n) => n + 1);
    };
    document.addEventListener('visibilitychange', sync);
    const timer = setInterval(sync, 60000);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  function navigate(i: number, category = '') {
    setTab(i);
    setFilter(category);
  }
  return (
    <div className="pd">
      <header className="pd-head">
        <div>
          <p className="pd-eyebrow">Giám đốc đại lý · Chỉ xem</p>
          <h1>Quản lý phụ tùng</h1>
        </div>
        <div className="pd-tools">
          <select
            aria-label="Kỳ báo cáo"
            value={preset}
            onChange={(e) => {
              const p = e.target.value;
              setPreset(p);
              if (p !== 'Tùy chọn') {
                setFrom(presetStart(p, today));
                setTo(today);
              }
            }}
          >
            {presets.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          {preset === 'Tùy chọn' ? (
            <>
              <input
                type="date"
                aria-label="Từ ngày"
                value={from}
                max={today}
                onChange={(e) => setFrom(e.target.value)}
              />
              <input
                type="date"
                aria-label="Đến ngày"
                value={to}
                max={today}
                onChange={(e) => setTo(e.target.value)}
              />
            </>
          ) : (
            <span className="pd-date">
              <CalendarDays size={15} aria-hidden="true" /> {dateVN(from)} – {dateVN(to)}
            </span>
          )}
          <button aria-label="Tải lại" title="Tải lại" onClick={() => setRefresh((r) => r + 1)}>
            <RefreshCw size={16} />
          </button>
        </div>
      </header>
      <nav aria-label="Báo cáo phụ tùng">
        {tabs.map((name, i) => (
          <button
            key={name}
            aria-current={i === tab ? 'page' : undefined}
            onClick={() => navigate(i)}
          >
            {name}
          </button>
        ))}
      </nav>
      {!valid || !token || error ? (
        <div className="pd-panel" role="alert">
          <AlertCircle size={20} />
          {!valid
            ? 'Chọn khoảng thời gian hợp lệ, tối đa 366 ngày đến hôm nay.'
            : !token
              ? 'Vui lòng đăng nhập lại.'
              : error}{' '}
          <button onClick={() => setRefresh((r) => r + 1)}>Thử lại</button>
        </div>
      ) : !data ? (
        <section className="pd-panel pd-empty" role="status">
          Đang tải dữ liệu phụ tùng…
        </section>
      ) : (
        <Content
          data={data}
          from={from}
          to={to}
          tab={tab}
          compare={compare}
          setCompare={setCompare}
          navigate={navigate}
          filter={filter}
        />
      )}
    </div>
  );
}
type Props = {
  data: Report;
  from: string;
  to: string;
  tab: number;
  compare: boolean;
  setCompare: (on: boolean) => void;
  navigate: (i: number, category?: string) => void;
  filter: string;
};
function Content({ data, from, to, tab, compare, setCompare, navigate, filter }: Props) {
  const s = useMemo(() => calculate(data, from, to), [data, from, to]);
  const tables = useMemo(() => sheets(s, data, from, to), [s, data, from, to]);
  const r = s.revenue,
    b = s.before;
  const inPeriod = s.orders.filter((o) => o.day >= from && o.day <= to);
  const pos = totals(s.sales.filter((i) => i.channel === 'POS'));
  const sales: Metric[] = [
    ['Tổng doanh số', r.gross, 'đồng', b.gross],
    ['Bán tại quầy', pos.gross, 'đồng'],
    [
      'Đơn khách hoàn tất',
      sum(
        s.sales.filter((i) => i.channel !== 'POS'),
        (i) => i.amount,
      ),
      'đồng',
    ],
    ['Giao dịch', r.count, '', b.count],
  ];
  const stock: Metric[] = [
    ['Giá trị tồn hiện tại', s.value, 'đồng'],
    ['Đến ngưỡng an toàn', s.low.length, 'mã'],
    ['Hết khả dụng', s.empty.length, 'mã'],
    ['Đơn hãng còn mở', s.active.length],
  ];
  const inventory: Metric[] = [
    stock[0],
    ['Mã phụ tùng', s.stock.length],
    stock[1],
    stock[2],
    ['Tồn thực tế', s.value === null ? null : sum(s.stock, (i) => i.stock ?? 0)],
    ['Đã giữ', s.value === null ? null : sum(s.stock, (i) => i.held ?? 0)],
    ['Khả dụng', s.value === null ? null : sum(s.stock, (i) => i.available ?? 0)],
    ['Chậm từ 90 ngày', s.value === null ? null : sum(s.stale, (i) => i.value ?? 0), 'đồng'],
  ];
  const revenue: Metric[] = [
    ...sales,
    ['Vốn xuất tại quầy', pos.cost, 'đồng'],
    ['Số lượng bán', r.qty, '', b.qty],
    ['Mã đã bán', s.best.length],
    ['Trung bình / giao dịch', r.average, 'đồng', b.average],
  ];
  const move: Metric[] = [
    ['Dòng giao dịch', data.movements.length],
    ['Nhập và tăng kho', s.incoming],
    ['Xuất và giảm kho', s.outgoing],
    ['Thay đổi số lượng', s.incoming - s.outgoing],
  ];
  const po: Metric[] = [
    ['Đơn tạo trong kỳ', inPeriod.length],
    ['Nhận một phần trong nhóm', inPeriod.filter((o) => o.status === 'Nhận một phần').length],
    ['Đã nhận đủ trong nhóm', inPeriod.filter((o) => o.state === 'RECEIVED').length],
    ['Đã hủy trong nhóm', inPeriod.filter((o) => o.state === 'CANCELLED').length],
    stock[3],
    ['Đơn nháp hiện tại', s.active.filter((o) => o.state === 'DRAFT').length],
    ['Đang vận chuyển', s.active.filter((o) => o.state === 'IN_TRANSIT').length],
    ['Đơn quá hạn', s.overdue.length],
  ];
  const alerts: Metric[] = [
    ['PO quá hạn', s.overdue.length],
    ['Mã chậm từ 90 ngày', s.stale.length],
    [
      'Lệnh xưởng chờ hàng',
      new Set(s.alerts.filter((a) => a[1] === 'Xưởng chờ hàng').map((a) => a[5])).size,
    ],
    ['Đơn khách chờ', data.waiting.filter((i) => i.state !== 'HELD').length],
  ];
  const metrics = [sales.concat(stock), revenue, inventory, move, po, alerts][tab];
  const stamp = new Date(data.asOf).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const note =
    'Doanh số theo phiếu bán tại quầy và đơn khách đã hoàn tất. Không cộng xuất xưởng. Giá vốn chỉ hiện khi có giao dịch xuất khớp mã phiếu, phụ tùng và số lượng. Chưa đủ dữ liệu thuế và giá vốn để tính lãi gộp.';
  const overview: Sheet = {
    title: tabs[tab],
    columns: ['Chỉ tiêu', 'Giá trị', 'Đơn vị', 'Kỳ trước'],
    rows: [
      ['Kỳ báo cáo', dateVN(from) + ' – ' + dateVN(to), '', ''],
      ['Cập nhật', stamp, '', ''],
      ...metrics.map(([k, v, u, prev]) => [k, v, u ?? '', compare ? (prev ?? null) : null]),
      ['Cơ sở tính', note, '', ''],
    ],
  };
  const detail: Sheet[] = [
    [tables.channels, tables.sku, tables.alerts],
    [tables.channels, tables.sku, tables.sales],
    [tables.age, tables.inventory],
    [tables.transactions],
    [tables.orders, tables.orderDetails],
    [tables.alerts, tables.waiting],
  ][tab];
  const chart = { s, data, from, to };
  return (
    <>
      <div className="pd-head">
        <div className="pd-tools">
          <span className="pd-date">
            <Clock3 size={14} aria-hidden="true" /> Cập nhật {stamp}
          </span>
          {tab < 2 && (
            <label>
              <input
                type="checkbox"
                checked={compare}
                onChange={(e) => setCompare(e.target.checked)}
              />{' '}
              So với kỳ trước từ {dateVN(data.previousFrom)}
            </label>
          )}
        </div>
        <div className="pd-tools">
          <button
            title="In toàn bộ dữ liệu của tab hoặc lưu PDF"
            onClick={() => printReport([overview, ...detail])}
          >
            <Printer size={15} /> In / PDF
          </button>
          <button
            className="pd-primary"
            title="Xuất toàn bộ dữ liệu của tab, gồm mọi trang"
            onClick={() => excel([overview, ...detail], from + '_' + to)}
          >
            <FileSpreadsheet size={15} /> Excel
          </button>
        </div>
      </div>
      <Metrics tab={tab} items={metrics} compare={compare} />
      {tab < 2 && (
        <>
          <div className="pd-grid">
            <Trend {...chart} />
            <Sources s={s} />
          </div>
          <p className="pd-small">{note}</p>
        </>
      )}
      {tab === 0 && (
        <>
          <div className="pd-grid">
            <Trend {...chart} warehouse />
            <section className="pd-panel">
              <h2>Cần chú ý</h2>
              <p className="pd-small">Theo trạng thái mới nhất</p>
              {group(s.alerts, (a) => String(a[1])).map((rows) => (
                <button
                  key={String(rows[0][1])}
                  className="pd-alert"
                  onClick={() => navigate(5, String(rows[0][1]))}
                >
                  <span>{rows[0][1]}</span>
                  <b>{rows.length}</b>
                  <ChevronRight size={15} />
                </button>
              ))}
              {!s.alerts.length && <p className="pd-empty">Chưa có cảnh báo.</p>}
            </section>
          </div>
          <Top s={s} />
        </>
      )}
      {tab === 1 && (
        <>
          <Top s={s} />
          <p className="pd-small">
            Chưa có số liệu đối soát chiết khấu, trả hàng, Claim và phụ kiện bàn giao riêng. Số liệu
            không thay thế báo cáo quyết toán.
          </p>
        </>
      )}
      {tab === 2 && (
        <>
          <p className="pd-small">
            Tồn kho tại lần cập nhật gần nhất, độc lập với kỳ báo cáo.{' '}
            {s.stock.filter((i) => i.stock === null).length} mã thiếu bản ghi kho được loại khỏi
            tổng. Có {s.stock.filter((i) => i.status === 'ACTIVE').length} mã đang bán trên danh mục
            khách hàng.
          </p>
        </>
      )}
      {tab === 3 && (
        <>
          <Trend {...chart} warehouse />
          <p className="pd-small">
            Số lượng theo nhật ký kho. Giá trị xuất xưởng để trống vì đơn giá lưu ở nguồn chưa xác
            nhận là giá vốn.
          </p>
        </>
      )}
      {tab === 4 && (
        <p className="pd-small">
          Theo ngày tạo, kèm các đơn còn mở ngoài kỳ ở bảng chi tiết. Chưa có đơn giá đặt mua và
          ngày nhận đủ để tính tổng tiền PO hoặc tỷ lệ đúng hạn.
        </p>
      )}
      {tab === 5 && (
        <p className="pd-small">
          Trạng thái hiện tại, gồm đơn chờ, hàng giữ từ 7 ngày và mã có tồn nhưng chưa xuất từ 90
          ngày. Mã lệnh xưởng dùng để đối chiếu, chưa có lịch bàn giao xe.
        </p>
      )}
      {tab !== 0 &&
        detail.map((sheet, i) => (
          <Table
            key={tab + '-' + i + filter}
            sheet={sheet}
            initial={tab === 5 && i === 0 ? filter : ''}
          />
        ))}
      <p className="pd-small">
        Đơn vị tiền tệ là đồng Việt Nam. In và xuất Excel gồm toàn bộ dữ liệu của tab trước khi tìm
        kiếm hoặc lọc bảng.
      </p>
    </>
  );
}
