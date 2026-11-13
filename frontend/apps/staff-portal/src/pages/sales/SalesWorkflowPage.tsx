import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CarFront,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock3,
  FileText,
  Plus,
  Search,
  Truck,
  UserRound,
  WalletCards,
} from 'lucide-react';
import './sales-workflow.css';

type WorkflowType = 'deposits' | 'delivery';

interface WorkflowConfig {
  title: string;
  eyebrow: string;
  description: string;
  icon: typeof FileText;
  primaryAction: string;
  columns: string[];
  rows: Array<{ code: string; customer: string; vehicle: string; status: string; date: string; owner: string }>;
}

const configs: Record<WorkflowType, WorkflowConfig> = {
  deposits: {
    title: 'Đặt cọc & Thanh toán',
    eyebrow: 'SALES / PAYMENTS',
    description: 'Ghi nhận tiền cọc, thanh toán và chứng từ của khách hàng.',
    icon: WalletCards,
    primaryAction: 'Ghi nhận thanh toán',
    columns: ['Mã giao dịch', 'Khách hàng', 'Hợp đồng', 'Số tiền', 'Trạng thái'],
    rows: [
      { code: 'DP-2026-018', customer: 'Nguyễn Văn A', vehicle: 'HD-2026-001 · 50.000.000 đ', status: 'Chờ xác nhận', date: '12/11/2026', owner: 'Nguyễn Thị Mai' },
      { code: 'DP-2026-017', customer: 'Trần Thị B', vehicle: 'HD-2026-002 · 100.000.000 đ', status: 'Đã thanh toán', date: '10/11/2026', owner: 'Nguyễn Thị Mai' },
    ],
  },
  delivery: {
    title: 'Bàn giao xe',
    eyebrow: 'SALES / DELIVERY',
    description: 'Lập lịch bàn giao, người nhận và biên bản giao xe.',
    icon: Truck,
    primaryAction: 'Tạo lịch bàn giao',
    columns: ['Mã lịch', 'Khách hàng', 'Xe', 'Lịch hẹn', 'Trạng thái'],
    rows: [
      { code: 'BG-2026-004', customer: 'Nguyễn Văn A', vehicle: 'Mazda CX-5', status: 'Chờ sắp lịch', date: 'Chưa lên lịch', owner: 'Nguyễn Thị Mai' },
      { code: 'BG-2026-003', customer: 'Trần Thị B', vehicle: 'Mazda 3', status: 'Đã xác nhận', date: '15/11/2026 · 09:00', owner: 'Nguyễn Thị Mai' },
    ],
  },
};

export function SalesWorkflowPage({ type }: { type: WorkflowType }) {
  return type === 'delivery' ? <DeliveryPage /> : <DepositWorkflowPage />;
}

function DepositWorkflowPage() {
  const type: WorkflowType = 'deposits';
  const config = configs[type];
  const Icon = config.icon;
  const [query, setQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const filteredRows = useMemo(() => config.rows.filter((row) => `${row.code} ${row.customer} ${row.vehicle}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))), [config.rows, query]);
  const selected = selectedCode ? config.rows.find((row) => row.code === selectedCode) ?? null : null;

  return <main className="sales-workflow-page">
    <header className="sales-workflow-heading"><div><p>{config.eyebrow}</p><h1><span><Icon size={22} /></span>{config.title}</h1><small>{config.description}</small></div><button className="sales-workflow-primary" onClick={() => setIsFormOpen(true)} type="button"><Plus size={16} />{config.primaryAction}</button></header>
    <section className="sales-workflow-metrics"><article><span><Icon size={18} /></span><div><small>Tổng số</small><strong>{config.rows.length}</strong></div></article><article><span><CheckCircle2 size={18} /></span><div><small>Đang xử lý</small><strong>{config.rows.filter((row) => !['Đã ký', 'Đã thanh toán', 'Đã duyệt', 'Đạt', 'Đã xác nhận'].includes(row.status)).length}</strong></div></article><article><span><CalendarDays size={18} /></span><div><small>Cập nhật hôm nay</small><strong>{config.rows.filter((row) => row.date.includes('12/11/2026')).length}</strong></div></article></section>
    <div className={`sales-workflow-layout${selected ? ' sales-workflow-layout--detail-open' : ''}`}><section className="sales-workflow-list"><header><div><h2>Danh sách {config.title.toLocaleLowerCase('vi')}</h2><small>{filteredRows.length} bản ghi đang hiển thị</small></div><label><Search size={16} /><input onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo mã hoặc khách hàng..." value={query} /></label></header><div className="sales-workflow-table__head"><span>{config.columns[0]}</span><span>{config.columns[1]}</span><span>{config.columns[2]}</span><span>{config.columns[3]}</span><span>{config.columns[4]}</span></div>{filteredRows.map((row) => <button className={`sales-workflow-row${row.code === selectedCode ? ' is-selected' : ''}`} key={row.code} onClick={() => setSelectedCode((current) => current === row.code ? null : row.code)} type="button"><strong>{row.code}</strong><span>{row.customer}<small>{row.owner}</small></span><span><CarFront size={13} />{row.vehicle}</span><b className={`sales-workflow-status ${row.status === 'Đã ký' || row.status === 'Đã thanh toán' || row.status === 'Đã duyệt' || row.status === 'Đạt' || row.status === 'Đã xác nhận' ? 'is-done' : ''}`}>{row.status}</b><time>{row.date}</time></button>)}</section>
      {selected && <aside className="sales-workflow-detail"><header><div><Icon size={18} /><h2>Chi tiết {config.title.toLocaleLowerCase('vi')}</h2></div><span className="sales-workflow-detail__tag">Đang xử lý</span></header><div className="sales-workflow-detail__hero"><div><strong>{selected.code}</strong><h3>{selected.customer}</h3><p><CarFront size={14} />{selected.vehicle}</p></div><span>{selected.status}</span></div><dl>{[['Người phụ trách', selected.owner], ['Ngày cập nhật', selected.date], ['Trạng thái', selected.status], ['Liên kết khách hàng', selected.customer]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><div className="sales-workflow-detail__actions"><button onClick={() => setIsFormOpen(true)} type="button">Cập nhật thông tin</button><button className="is-primary" onClick={() => setIsFormOpen(true)} type="button">Cập nhật trạng thái</button></div></aside>}</div>
    {isFormOpen && selected && <WorkflowForm config={config} onClose={() => setIsFormOpen(false)} selected={selected} />}
  </main>;
}

type DeliveryStatus = 'ready' | 'scheduled' | 'blocked';

interface DeliveryRecord {
  code: string;
  customer: string;
  phone: string;
  vehicle: string;
  vin: string;
  contract: string;
  appointment: string;
  status: DeliveryStatus;
  payment: string;
  location: string;
}

const deliveryRecords: DeliveryRecord[] = [
  { code: 'BG-2026-004', customer: 'Nguyễn Văn A', phone: '0903 123 456', vehicle: 'Mazda CX-5 · 2.0 Premium · Đỏ Soul Red Crystal', vin: 'JM3KFBDM0N0123456', contract: 'HD-2026-001', appointment: 'Chưa lên lịch', status: 'ready', payment: 'Đã thanh toán đủ', location: 'Showroom Mekong Auto 3S' },
  { code: 'BG-2026-003', customer: 'Trần Thị B', phone: '0912 345 678', vehicle: 'Mazda 3 · 1.5 Luxury · Trắng Snowflake', vin: 'JM1BP******8742', contract: 'HD-2026-002', appointment: '15/11/2026 · 09:00', status: 'scheduled', payment: 'Còn 535.000.000 đ', location: 'Showroom Mekong Auto 3S' },
  { code: 'BG-2026-002', customer: 'Phạm Minh K', phone: '0987 654 321', vehicle: 'Mazda CX-5 · 2.0 Premium · Trắng', vin: 'JM3KFBDM0N0456789', contract: 'HD-2026-003', appointment: 'Chưa thể lên lịch', status: 'blocked', payment: 'Chờ Finance xác nhận', location: 'Showroom Mekong Auto 3S' },
];

function DeliveryPage() {
  const [query, setQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const filtered = deliveryRecords.filter((row) => `${row.code} ${row.customer} ${row.vehicle} ${row.contract}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
  const selected = selectedCode ? deliveryRecords.find((row) => row.code === selectedCode) ?? null : null;
  const statusLabel = { ready: 'Sẵn sàng bàn giao', scheduled: 'Đã lên lịch', blocked: 'Chưa đủ điều kiện' };

  return <main className="delivery-page">
    <header className="delivery-heading"><div><p>SALES / DELIVERY CENTER</p><h1><span><Truck size={23} /></span>Bàn giao xe</h1><small>Điều phối lịch hẹn, kiểm tra điều kiện và hoàn tất hồ sơ bàn giao cho khách hàng.</small></div><div className="delivery-heading-actions"><div className="delivery-date"><CalendarDays size={15} />Tháng 11, 2026</div><button className="delivery-primary" onClick={() => setModalOpen(true)} type="button"><Plus size={16} />Tạo lịch bàn giao</button></div></header>
    <section className="delivery-kpis"><DeliveryKpi icon={<CalendarDays />} label="Lịch bàn giao tuần này" value="4" hint="2 lịch hôm nay" tone="blue" /><DeliveryKpi icon={<Clock3 />} label="Chờ xác nhận lịch" value="2" hint="Cần liên hệ khách hàng" tone="orange" /><DeliveryKpi icon={<CheckCircle2 />} label="Đủ điều kiện bàn giao" value="1" hint="Có thể lên lịch ngay" tone="green" /><DeliveryKpi icon={<CircleAlert />} label="Đang bị chặn" value="1" hint="Thiếu điều kiện thanh toán" tone="red" /></section>
    <div className={`delivery-layout${selected ? ' delivery-layout--detail-open' : ''}`}><section className="delivery-list-card"><header><div><h2>Danh sách hồ sơ bàn giao</h2><small>{filtered.length} hồ sơ cần theo dõi</small></div><label><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm mã, khách hàng, hợp đồng..." /></label></header><div className="delivery-list-tabs"><button className="is-active" type="button">Tất cả <b>{deliveryRecords.length}</b></button><button type="button">Sẵn sàng <b>1</b></button><button type="button">Đã lên lịch <b>1</b></button><button type="button">Bị chặn <b>1</b></button></div><div className="delivery-table-head"><span>Hồ sơ</span><span>Khách hàng & xe</span><span>Thanh toán</span><span>VIN</span><span>Lịch hẹn</span></div>{filtered.map((row) => <button className={`delivery-row${row.code === selectedCode ? ' is-selected' : ''}`} key={row.code} onClick={() => setSelectedCode((current) => current === row.code ? null : row.code)} type="button"><span><strong>{row.code}</strong><small>{row.contract}</small></span><span><b>{row.customer}</b><small>{row.vehicle}</small></span><em className={`delivery-payment is-${row.status}`}>{row.payment}</em><span className="delivery-vin-cell">{row.vin}</span><time>{row.appointment}</time></button>)}</section>{selected && <DeliveryDetail record={selected} statusLabel={statusLabel[selected.status]} onSchedule={() => setModalOpen(true)} />}</div>
    {modalOpen && selected && <DeliveryModal record={selected} onClose={() => setModalOpen(false)} />}
  </main>;
}

function DeliveryKpi({ icon, label, value, hint, tone }: { icon: React.ReactNode; label: string; value: string; hint: string; tone: string }) {
  return <article className={`delivery-kpi is-${tone}`}><span>{icon}</span><div><small>{label}</small><strong>{value}</strong><em>{hint}</em></div><i /></article>;
}

function DeliveryDetail({ record, statusLabel, onSchedule }: { record: DeliveryRecord; statusLabel: string; onSchedule: () => void }) {
  const isBlocked = record.status === 'blocked';
  return <aside className="delivery-detail-card"><header><div><Truck size={17} /><span>CHI TIẾT HỒ SƠ</span><h2>{record.code}</h2></div><em className={`delivery-status is-${record.status}`}>{statusLabel}</em></header><div className="delivery-customer"><span><UserRound size={20} /></span><div><strong>{record.customer}</strong><small>{record.phone}</small><small>{record.contract} · {record.vehicle}</small></div></div><div className="delivery-vin"><CarFront size={29} /><div><small>XE & SỐ KHUNG</small><strong>{record.vehicle.split(' · ')[0]}</strong><b>VIN: {record.vin}</b></div></div><div className="delivery-payment-summary"><WalletCards size={16} /><div><small>ĐIỀU KIỆN THANH TOÁN</small><strong>{record.payment}</strong><span>{isBlocked ? 'Chưa thể lên lịch bàn giao' : 'Đủ điều kiện tiếp tục lịch bàn giao'}</span></div></div><div className="delivery-checklist"><h3><CheckCircle2 size={14} />Kiểm tra trước bàn giao</h3><div className="delivery-check-row"><span><Check size={11} /></span><div><b>Hợp đồng mua bán</b><small>Đã có hợp đồng {record.contract}</small></div><em>Đã đủ</em></div><div className={`delivery-check-row${isBlocked ? ' is-warning' : ''}`}><span>{isBlocked ? <CircleAlert size={11} /> : <Check size={11} />}</span><div><b>Điều kiện thanh toán</b><small>{record.payment}</small></div><em>{isBlocked ? 'Cần xử lý' : 'Đã đủ'}</em></div><div className="delivery-check-row"><span><Check size={11} /></span><div><b>Hồ sơ xe và phụ kiện</b><small>Đang chờ xác nhận kho</small></div><em>Đang kiểm tra</em></div></div><div className="delivery-appointment"><CalendarDays size={16} /><div><small>LỊCH HẸN BÀN GIAO</small><strong>{record.appointment}</strong><span>{record.location}</span></div></div><div className="delivery-detail-actions"><button type="button"><FileText size={14} />Xem hợp đồng</button><button className="is-primary" disabled={isBlocked} onClick={onSchedule} type="button"><CalendarDays size={14} />{isBlocked ? 'Chưa đủ điều kiện' : 'Lên lịch bàn giao'}</button></div></aside>;
}

function DeliveryModal({ record, onClose }: { record: DeliveryRecord; onClose: () => void }) {
  return <div className="delivery-modal-backdrop"><section className="delivery-modal"><header><div><small>TẠO LỊCH BÀN GIAO</small><h2>{record.customer} · {record.code}</h2><p>{record.vehicle}</p></div><button onClick={onClose} type="button">×</button></header><div className="delivery-form"><label>Ngày bàn giao<input type="date" defaultValue="2026-11-15" /></label><label>Khung giờ<select defaultValue="09:00"><option>09:00</option><option>10:30</option><option>14:00</option><option>15:30</option></select></label><label>Người nhận xe<input defaultValue={record.customer} /></label><label>Địa điểm<input defaultValue={record.location} /></label><label>Ghi chú<textarea placeholder="Nhập yêu cầu đặc biệt của khách hàng..." /></label></div><footer><button onClick={onClose} type="button">Hủy</button><button className="is-primary" onClick={onClose} type="button"><Check size={14} />Lưu lịch hẹn</button></footer></section></div>;
}

function WorkflowForm({ config, onClose, selected }: { config: WorkflowConfig; onClose: () => void; selected: WorkflowConfig['rows'][number] }) {
  return <div className="sales-workflow-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="sales-workflow-modal"><header><div><h2>Cập nhật {config.title.toLocaleLowerCase('vi')}</h2><p>{selected.code} · Dữ liệu sẵn sàng kết nối API</p></div><button onClick={onClose} type="button">×</button></header><div className="sales-workflow-form"><label>Khách hàng<input defaultValue={selected.customer} /></label><label>Thông tin liên quan<input defaultValue={selected.vehicle} /></label><label>Trạng thái<select defaultValue={selected.status}><option>Chờ xử lý</option><option>Đang xử lý</option><option>Đã xác nhận</option><option>Hoàn tất</option></select></label><label>Ghi chú<textarea placeholder="Nhập ghi chú hoặc yêu cầu xử lý..." /></label></div><footer><button onClick={onClose} type="button">Hủy</button><button className="is-primary" onClick={onClose} type="button">Lưu thay đổi</button></footer></section></div>;
}
