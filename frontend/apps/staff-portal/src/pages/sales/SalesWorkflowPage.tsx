import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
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
  recipient?: string;
  notes?: string;
}

const deliveryRecords: DeliveryRecord[] = [
  { code: 'BG-2026-004', customer: 'Nguyễn Văn A', phone: '0903 123 456', vehicle: 'Mazda CX-5 · 2.0 Premium · Đỏ Soul Red Crystal', vin: 'JM3KFBDM0N0123456', contract: 'HD-2026-001', appointment: 'Chưa lên lịch', status: 'ready', payment: 'Đã thanh toán đủ', location: 'Showroom Mekong Auto 3S' },
  { code: 'BG-2026-003', customer: 'Trần Thị B', phone: '0912 345 678', vehicle: 'Mazda 3 · 1.5 Luxury · Trắng Snowflake', vin: 'JM1BP******8742', contract: 'HD-2026-002', appointment: '15/11/2026 · 09:00', status: 'scheduled', payment: 'Còn 535.000.000 đ', location: 'Showroom Mekong Auto 3S' },
  { code: 'BG-2026-002', customer: 'Phạm Minh K', phone: '0987 654 321', vehicle: 'Mazda CX-5 · 2.0 Premium · Trắng', vin: 'JM3KFBDM0N0456789', contract: 'HD-2026-003', appointment: 'Chưa thể lên lịch', status: 'blocked', payment: 'Chờ Finance xác nhận', location: 'Showroom Mekong Auto 3S' },
];

function DeliveryPage() {
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState(deliveryRecords);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | DeliveryStatus>('all');
  const [actionNotice, setActionNotice] = useState('');
  const filtered = records.filter((row) => (
    (activeFilter === 'all' || row.status === activeFilter)
    && `${row.code} ${row.customer} ${row.vehicle} ${row.contract}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))
  ));
  const selected = selectedCode ? records.find((row) => row.code === selectedCode) ?? null : null;
  const statusLabel = { ready: 'Sẵn sàng bàn giao', scheduled: 'Đã lên lịch', blocked: 'Chưa đủ điều kiện' };
  const eligibleCount = records.filter((row) => row.status === 'ready' && row.payment === 'Đã thanh toán đủ').length;
  const scheduledCount = records.filter((row) => row.status === 'scheduled').length;
  const blockedCount = records.filter((row) => row.status === 'blocked').length;

  const openSchedule = () => {
    if (!selected) {
      setActionNotice('Chọn một hồ sơ đủ điều kiện trước khi lên lịch bàn giao.');
      return;
    }
    if (selected.status !== 'ready' || selected.payment !== 'Đã thanh toán đủ') {
      setActionNotice('Hồ sơ chưa đủ điều kiện thanh toán hoặc đã có lịch bàn giao.');
      return;
    }
    setActionNotice('');
    setModalOpen(true);
  };

  const saveSchedule = (values: { date: string; time: string; recipient: string; location: string; notes: string }) => {
    if (!selected || selected.status !== 'ready' || selected.payment !== 'Đã thanh toán đủ') {
      setActionNotice('Hồ sơ đã thay đổi trạng thái; không thể lên lịch bàn giao.');
      setModalOpen(false);
      return;
    }

    const dateLabel = new Date(`${values.date}T00:00:00`).toLocaleDateString('vi-VN');
    setRecords((current) => current.map((record) => record.code === selected.code
      ? {
        ...record,
        status: 'scheduled',
        appointment: `${dateLabel} · ${values.time}`,
        location: values.location,
        recipient: values.recipient,
        notes: values.notes,
      }
      : record));
    setModalOpen(false);
    setActionNotice('Đã cập nhật lịch bàn giao DEMO trong phiên trình duyệt; chưa gửi Backend.');
  };

  return <main className="delivery-page">
    <header className="delivery-heading"><div><p>SALES / DELIVERY CENTER</p><h1><span><Truck size={23} /></span>Bàn giao xe</h1><small>Điều phối lịch hẹn, kiểm tra điều kiện và hoàn tất hồ sơ bàn giao cho khách hàng.</small></div><div className="delivery-heading-actions"><div className="delivery-date"><CalendarDays size={15} />Tháng 11, 2026</div><button className="delivery-primary" onClick={openSchedule} type="button"><Plus size={16} />Tạo lịch bàn giao demo</button></div></header>
    <div className="delivery-demo-notice" role="status">DEMO ONLY · Hồ sơ mẫu và lịch chỉ tồn tại trong phiên trình duyệt; không xác nhận thanh toán, PDI hoặc bàn giao thật.{actionNotice && <strong>{actionNotice}</strong>}</div>
    <section className="delivery-kpis"><DeliveryKpi icon={<CalendarDays />} label="Lịch bàn giao đã lên" value={String(scheduledCount)} hint="Trong bộ dữ liệu demo" tone="blue" /><DeliveryKpi icon={<Clock3 />} label="Chờ lên lịch" value={String(records.filter((row) => row.status === 'ready').length)} hint="Cần chọn hồ sơ" tone="orange" /><DeliveryKpi icon={<CheckCircle2 />} label="Đủ điều kiện đặt lịch" value={String(eligibleCount)} hint="Thanh toán đã xác nhận" tone="green" /><DeliveryKpi icon={<CircleAlert />} label="Đang bị chặn" value={String(blockedCount)} hint="Cần xử lý điều kiện" tone="red" /></section>
    <div className={`delivery-layout${selected ? ' delivery-layout--detail-open' : ''}`}><section className="delivery-list-card"><header><div><h2>Danh sách hồ sơ bàn giao</h2><small>{filtered.length} hồ sơ cần theo dõi</small></div><label><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm mã, khách hàng, hợp đồng..." /></label></header><div className="delivery-list-tabs"><button aria-pressed={activeFilter === 'all'} className={activeFilter === 'all' ? 'is-active' : ''} onClick={() => setActiveFilter('all')} type="button">Tất cả <b>{records.length}</b></button><button aria-pressed={activeFilter === 'ready'} className={activeFilter === 'ready' ? 'is-active' : ''} onClick={() => setActiveFilter('ready')} type="button">Sẵn sàng <b>{records.filter((row) => row.status === 'ready').length}</b></button><button aria-pressed={activeFilter === 'scheduled'} className={activeFilter === 'scheduled' ? 'is-active' : ''} onClick={() => setActiveFilter('scheduled')} type="button">Đã lên lịch <b>{scheduledCount}</b></button><button aria-pressed={activeFilter === 'blocked'} className={activeFilter === 'blocked' ? 'is-active' : ''} onClick={() => setActiveFilter('blocked')} type="button">Bị chặn <b>{blockedCount}</b></button></div><div className="delivery-table-head"><span>Hồ sơ</span><span>Khách hàng & xe</span><span>Thanh toán</span><span>VIN</span><span>Lịch hẹn</span></div>{filtered.length ? filtered.map((row) => <button className={`delivery-row${row.code === selectedCode ? ' is-selected' : ''}`} key={row.code} onClick={() => setSelectedCode((current) => current === row.code ? null : row.code)} type="button"><span><strong>{row.code}</strong><small>{row.contract}</small></span><span><b>{row.customer}</b><small>{row.vehicle}</small></span><em className={`delivery-payment is-${row.payment === 'Đã thanh toán đủ' ? 'ready' : 'blocked'}`}>{row.payment}</em><span className="delivery-vin-cell">{row.vin}</span><time>{row.appointment}</time></button>) : <p className="delivery-empty-state">Không có hồ sơ bàn giao phù hợp bộ lọc.</p>}</section>{selected && <DeliveryDetail record={selected} statusLabel={statusLabel[selected.status]} onSchedule={openSchedule} />}</div>
    {modalOpen && selected && <DeliveryModal record={selected} onClose={() => setModalOpen(false)} onSave={saveSchedule} />}
  </main>;
}

function DeliveryKpi({ icon, label, value, hint, tone }: { icon: React.ReactNode; label: string; value: string; hint: string; tone: string }) {
  return <article className={`delivery-kpi is-${tone}`}><span>{icon}</span><div><small>{label}</small><strong>{value}</strong><em>{hint}</em></div><i /></article>;
}

function DeliveryDetail({ record, statusLabel, onSchedule }: { record: DeliveryRecord; statusLabel: string; onSchedule: () => void }) {
  const isBlocked = record.status === 'blocked';
  const paymentUnconfirmed = record.payment !== 'Đã thanh toán đủ';
  const canSchedule = record.status === 'ready' && record.payment === 'Đã thanh toán đủ';
  return (
    <aside className="delivery-detail-card">
      <header>
        <div><Truck size={17} /><span>CHI TIẾT HỒ SƠ</span><h2>{record.code}</h2></div>
        <em className={`delivery-status is-${record.status}`}>{statusLabel}</em>
      </header>
      <div className="delivery-customer">
        <span><UserRound size={20} /></span>
        <div><strong>{record.customer}</strong><small>{record.phone}</small><small>{record.contract} · {record.vehicle}</small></div>
      </div>
      <div className="delivery-vin">
        <CarFront size={29} />
        <div><small>XE & SỐ KHUNG</small><strong>{record.vehicle.split(' · ')[0]}</strong><b>VIN: {record.vin}</b></div>
      </div>
      <div className="delivery-payment-summary">
        <WalletCards size={16} />
        <div>
          <small>ĐIỀU KIỆN THANH TOÁN</small>
          <strong>{record.payment}</strong>
          <span>{isBlocked ? 'Chưa thể lên lịch bàn giao' : canSchedule ? 'Đủ điều kiện tạo lịch demo' : 'Lịch đã lên hoặc chưa đủ điều kiện'}</span>
        </div>
      </div>
      <div className="delivery-checklist">
        <h3><CheckCircle2 size={14} />Kiểm tra trước bàn giao</h3>
        <div className="delivery-check-row"><span><Check size={11} /></span><div><b>Hợp đồng mua bán</b><small>Đã có hợp đồng {record.contract}</small></div><em>Đã đủ</em></div>
        <div className={`delivery-check-row${paymentUnconfirmed ? ' is-warning' : ''}`}><span>{paymentUnconfirmed ? <CircleAlert size={11} /> : <Check size={11} />}</span><div><b>Điều kiện thanh toán</b><small>{record.payment}</small></div><em>{paymentUnconfirmed ? 'Cần xác nhận' : 'Đã xác nhận'}</em></div>
        <div className="delivery-check-row"><span><Check size={11} /></span><div><b>Hồ sơ xe và phụ kiện</b><small>Đang chờ xác nhận kho</small></div><em>Đang kiểm tra</em></div>
      </div>
      <div className="delivery-appointment">
        <CalendarDays size={16} />
        <div>
          <small>LỊCH HẸN BÀN GIAO · DEMO</small>
          <strong>{record.appointment}</strong>
          <span>{record.location}</span>
          {record.recipient && <span>Người nhận: {record.recipient}</span>}
          {record.notes && <span>Ghi chú: {record.notes}</span>}
        </div>
      </div>
      <div className="delivery-detail-actions">
        <Link className="delivery-secondary-link" to="/staff/sales/contracts"><FileText size={14} />Xem hợp đồng</Link>
        <button className="is-primary" disabled={!canSchedule} onClick={onSchedule} type="button">
          <CalendarDays size={14} />{canSchedule ? 'Lên lịch bàn giao demo' : isBlocked ? 'Chưa đủ điều kiện' : 'Lịch đã được lên'}
        </button>
      </div>
    </aside>
  );
}

function DeliveryModal({ record, onClose, onSave }: {
  record: DeliveryRecord;
  onClose: () => void;
  onSave: (values: { date: string; time: string; recipient: string; location: string; notes: string }) => void;
}) {
  const [date, setDate] = useState('2026-11-15');
  const [time, setTime] = useState('09:00');
  const [recipient, setRecipient] = useState(record.customer);
  const [location, setLocation] = useState(record.location);
  const [notes, setNotes] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave({ date, time, recipient, location, notes });
  };

  return (
    <div className="delivery-modal-backdrop">
      <section aria-labelledby="delivery-modal-title" aria-modal="true" className="delivery-modal" role="dialog">
        <header>
          <div><small>TẠO LỊCH BÀN GIAO · DEMO</small><h2 id="delivery-modal-title">{record.customer} · {record.code}</h2><p>{record.vehicle}</p></div>
          <button aria-label="Đóng" onClick={onClose} type="button">×</button>
        </header>
        <p className="delivery-modal-notice">Lịch chỉ cập nhật trong phiên demo; không đồng nghĩa đã hoàn tất PDI hoặc bàn giao xe.</p>
        <form className="delivery-form" onSubmit={submit}>
          <label>Ngày bàn giao<input onChange={(event) => setDate(event.target.value)} required type="date" value={date} /></label>
          <label>Khung giờ<select onChange={(event) => setTime(event.target.value)} value={time}><option>09:00</option><option>10:30</option><option>14:00</option><option>15:30</option></select></label>
          <label>Người nhận xe<input onChange={(event) => setRecipient(event.target.value)} required value={recipient} /></label>
          <label>Địa điểm<input onChange={(event) => setLocation(event.target.value)} required value={location} /></label>
          <label>Ghi chú<textarea onChange={(event) => setNotes(event.target.value)} placeholder="Nhập yêu cầu đặc biệt của khách hàng..." value={notes} /></label>
          <footer><button onClick={onClose} type="button">Hủy</button><button className="is-primary" type="submit"><Check size={14} />Lưu lịch demo</button></footer>
        </form>
      </section>
    </div>
  );
}

function WorkflowForm({ config, onClose, selected }: { config: WorkflowConfig; onClose: () => void; selected: WorkflowConfig['rows'][number] }) {
  return <div className="sales-workflow-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="sales-workflow-modal"><header><div><h2>Cập nhật {config.title.toLocaleLowerCase('vi')}</h2><p>{selected.code} · Dữ liệu sẵn sàng kết nối API</p></div><button onClick={onClose} type="button">×</button></header><div className="sales-workflow-form"><label>Khách hàng<input defaultValue={selected.customer} /></label><label>Thông tin liên quan<input defaultValue={selected.vehicle} /></label><label>Trạng thái<select defaultValue={selected.status}><option>Chờ xử lý</option><option>Đang xử lý</option><option>Đã xác nhận</option><option>Hoàn tất</option></select></label><label>Ghi chú<textarea placeholder="Nhập ghi chú hoặc yêu cầu xử lý..." /></label></div><footer><button onClick={onClose} type="button">Hủy</button><button className="is-primary" onClick={onClose} type="button">Lưu thay đổi</button></footer></section></div>;
}
