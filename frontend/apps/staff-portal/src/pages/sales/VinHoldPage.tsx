import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  CarFront,
  CheckCircle2,
  Clock3,
  FileText,
  Plus,
  Search,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSalesDemoCrmStore } from '../../features/sales/mocks/sales-demo-store';
import type { LeadPipelineDemoRecord } from '../../features/sales/types';
import './vin-hold-page.css';

type HoldStatus = 'PENDING_DEPOSIT' | 'LOCKED' | 'EXPIRED' | 'CANCELLED' | 'CONVERTED_CONTRACT';
type HoldType = 'STOCK_HOLD' | 'PRE_ORDER_INCOMING';
type StatusFilter = 'ALL' | HoldStatus;

interface VinHoldRecord {
  id: string;
  vin: string;
  vehicle: string;
  customerName: string;
  leadId: string;
  requestedAt: string;
  expiresAt: string;
  holdType: HoldType;
  status: HoldStatus;
  requestedBy: string;
}

const holdStatuses: Array<{ value: HoldStatus; label: string }> = [
  { value: 'PENDING_DEPOSIT', label: 'Chờ đặt cọc' },
  { value: 'LOCKED', label: 'Đã khóa' },
  { value: 'EXPIRED', label: 'Hết hạn' },
  { value: 'CANCELLED', label: 'Đã hủy' },
  { value: 'CONVERTED_CONTRACT', label: 'Đã chuyển hợp đồng' },
];

const holdTypes: Array<{ value: HoldType; label: string }> = [
  { value: 'STOCK_HOLD', label: 'Giữ xe có sẵn' },
  { value: 'PRE_ORDER_INCOMING', label: 'Giữ xe đang về' },
];

const vinPattern = /^[A-HJ-NPR-Z0-9]{17}$/;
const seedStatuses: HoldStatus[] = [
  'PENDING_DEPOSIT',
  'LOCKED',
  'EXPIRED',
  'CANCELLED',
  'CONVERTED_CONTRACT',
];

function createSampleHolds(leads: LeadPipelineDemoRecord[]): VinHoldRecord[] {
  return leads.slice(0, 5).map((lead, index) => ({
    id: `VH-MOCK-${String(index + 1).padStart(3, '0')}`,
    vin: `MCKHLD${String(index + 1).padStart(11, '0')}`,
    vehicle: lead.interestedVehicle,
    customerName: lead.customerName,
    leadId: lead.id,
    requestedAt: lead.receivedOn,
    expiresAt: 'Chưa xác định',
    holdType: index % 2 === 0 ? 'STOCK_HOLD' : 'PRE_ORDER_INCOMING',
    status: seedStatuses[index],
    requestedBy: lead.assignedTo,
  }));
}

function getStatusLabel(status: HoldStatus) {
  return holdStatuses.find((item) => item.value === status)?.label ?? status;
}

function getHoldTypeLabel(type: HoldType) {
  return holdTypes.find((item) => item.value === type)?.label ?? type;
}

function getStatusTone(status: HoldStatus) {
  switch (status) {
    case 'PENDING_DEPOSIT': return 'pending';
    case 'LOCKED': return 'locked';
    case 'EXPIRED': return 'expired';
    case 'CANCELLED': return 'cancelled';
    case 'CONVERTED_CONTRACT': return 'converted';
  }
}

function formatToday() {
  return new Intl.DateTimeFormat('vi-VN').format(new Date());
}

export function VinHoldPage() {
  const { leads } = useSalesDemoCrmStore();
  const [records, setRecords] = useState(() => createSampleHolds(leads));
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [selectedId, setSelectedId] = useState(records[0]?.id ?? '');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [vin, setVin] = useState('');
  const [leadId, setLeadId] = useState('');
  const [holdType, setHoldType] = useState<HoldType>('STOCK_HOLD');
  const [formError, setFormError] = useState('');

  const filteredRecords = useMemo(() => records.filter((record) => {
    const searchText = `${record.id} ${record.vin} ${record.vehicle} ${record.customerName} ${record.leadId}`.toLocaleLowerCase('vi');
    return searchText.includes(query.trim().toLocaleLowerCase('vi'))
      && (statusFilter === 'ALL' || record.status === statusFilter);
  }), [query, records, statusFilter]);

  const selectedRecord = filteredRecords.find((record) => record.id === selectedId)
    ?? filteredRecords[0]
    ?? null;

  const countByStatus = (status: HoldStatus) => records.filter((record) => record.status === status).length;

  const resetForm = () => {
    setVin('');
    setLeadId('');
    setHoldType('STOCK_HOLD');
    setFormError('');
  };

  const closeCreate = () => {
    setIsCreateOpen(false);
    resetForm();
  };

  const createHold = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedVin = vin.trim().toUpperCase();
    if (!vinPattern.test(normalizedVin)) {
      setFormError('VIN cần đủ 17 ký tự chữ/số và không gồm I, O hoặc Q.');
      return;
    }
    if (records.some((record) => record.vin === normalizedVin)) {
      setFormError('VIN này đã có trong danh sách dữ liệu mẫu.');
      return;
    }

    const selectedLead = leads.find((lead) => lead.id === leadId);
    if (!selectedLead) {
      setFormError('Vui lòng chọn Lead từ danh sách.');
      return;
    }

    const nextRecord: VinHoldRecord = {
      id: `VH-MOCK-${String(records.length + 1).padStart(3, '0')}`,
      vin: normalizedVin,
      vehicle: selectedLead.interestedVehicle,
      customerName: selectedLead.customerName,
      leadId: selectedLead.id,
      requestedAt: formatToday(),
      expiresAt: 'Chưa xác định',
      holdType,
      status: 'PENDING_DEPOSIT',
      requestedBy: selectedLead.assignedTo,
    };

    setRecords((current) => [nextRecord, ...current]);
    setSelectedId(nextRecord.id);
    setQuery('');
    setStatusFilter('ALL');
    closeCreate();
  };

  return (
    <main className="vin-hold-page">
      <header className="vin-hold-heading">
        <div className="vin-hold-heading__title">
          <span><CarFront aria-hidden="true" size={21} /></span>
          <div>
            <p>SALES / VIN HOLD</p>
            <h1>Giữ xe theo VIN</h1>
          </div>
        </div>
        <div className="vin-hold-heading__actions">
          <small className="sales-data-source">Dữ liệu mẫu · phiên hiện tại</small>
          <button className="vin-hold-primary" onClick={() => setIsCreateOpen(true)} type="button">
            <Plus aria-hidden="true" size={15} />Tạo yêu cầu
          </button>
        </div>
      </header>

      <section aria-label="Tổng quan VIN Hold" className="vin-hold-metrics">
        <Metric icon={FileText} label="Tổng yêu cầu" value={records.length} />
        <Metric icon={Clock3} label="Chờ đặt cọc" value={countByStatus('PENDING_DEPOSIT')} tone="pending" />
        <Metric icon={BadgeCheck} label="Đã khóa" value={countByStatus('LOCKED')} tone="locked" />
        <Metric icon={XCircle} label="Hết hạn / Đã hủy" value={countByStatus('EXPIRED') + countByStatus('CANCELLED')} tone="expired" />
      </section>

      <div className="vin-hold-workspace">
        <section aria-label="Danh sách VIN Hold" className="vin-hold-card vin-hold-list">
          <header className="vin-hold-card__heading">
            <div>
              <span className="vin-hold-card__icon"><CarFront aria-hidden="true" size={18} /></span>
              <div>
                <h2>Danh sách yêu cầu</h2>
                <p>{filteredRecords.length} / {records.length} bản ghi mẫu</p>
              </div>
            </div>
          </header>

          <div className="vin-hold-toolbar">
            <label className="vin-hold-search">
              <Search aria-hidden="true" size={15} />
              <input
                aria-label="Tìm VIN Hold"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Tìm VIN, Lead hoặc khách hàng..."
                value={query}
              />
            </label>
            <select
              aria-label="Lọc trạng thái VIN Hold"
              className="vin-hold-filter"
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              value={statusFilter}
            >
              <option value="ALL">Tất cả trạng thái</option>
              {holdStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
            </select>
          </div>

          {filteredRecords.length ? (
            <div className="vin-hold-table-wrap">
              <table className="vin-hold-table">
                <thead>
                  <tr><th>Mã yêu cầu</th><th>VIN</th><th>Xe / khách hàng</th><th>Loại giữ</th><th>Trạng thái</th></tr>
                </thead>
                <tbody>
                  {filteredRecords.map((record) => (
                    <tr
                      aria-selected={record.id === selectedRecord?.id}
                      className={record.id === selectedRecord?.id ? 'is-selected' : ''}
                      key={record.id}
                      onClick={() => setSelectedId(record.id)}
                    >
                      <td><button className="vin-hold-record-link" onClick={() => setSelectedId(record.id)} type="button">{record.id}</button></td>
                      <td className="vin-hold-vin">{record.vin}</td>
                      <td><strong>{record.vehicle}</strong><small>{record.customerName}</small></td>
                      <td>{getHoldTypeLabel(record.holdType)}</td>
                      <td><span className={`vin-hold-status is-${getStatusTone(record.status)}`}>{getStatusLabel(record.status)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="vin-hold-empty">
              <Search aria-hidden="true" size={22} />
              <strong>Không tìm thấy yêu cầu</strong>
              <p>Thử thay đổi từ khóa hoặc bộ lọc trạng thái.</p>
            </div>
          )}
        </section>

        <aside aria-label="Chi tiết VIN Hold" className="vin-hold-card vin-hold-detail">
          {selectedRecord ? (
            <>
              <header className="vin-hold-card__heading">
                <div>
                  <span className="vin-hold-card__icon is-muted"><FileText aria-hidden="true" size={17} /></span>
                  <div><h2>Chi tiết yêu cầu</h2><p>{selectedRecord.id}</p></div>
                </div>
                <span className={`vin-hold-status is-${getStatusTone(selectedRecord.status)}`}>{getStatusLabel(selectedRecord.status)}</span>
              </header>
              <dl className="vin-hold-detail-list">
                <div><dt>VIN</dt><dd>{selectedRecord.vin}</dd></div>
                <div><dt>Dòng xe</dt><dd>{selectedRecord.vehicle}</dd></div>
                <div><dt>Khách hàng</dt><dd>{selectedRecord.customerName}</dd></div>
                <div><dt>Lead ID</dt><dd>{selectedRecord.leadId}</dd></div>
                <div><dt>Loại giữ</dt><dd>{getHoldTypeLabel(selectedRecord.holdType)}</dd></div>
                <div><dt>Người yêu cầu</dt><dd>{selectedRecord.requestedBy}</dd></div>
                <div><dt>Ngày tạo</dt><dd><CalendarDays aria-hidden="true" size={13} />{selectedRecord.requestedAt}</dd></div>
                <div><dt>Thời hạn</dt><dd>{selectedRecord.expiresAt}</dd></div>
              </dl>
              <p className="vin-hold-detail-note">
                <ShieldAlert aria-hidden="true" size={15} />
                Bản ghi mẫu trên giao diện; không kiểm tra tồn kho hoặc khóa VIN thật.
              </p>
            </>
          ) : (
            <div className="vin-hold-empty">
              <CarFront aria-hidden="true" size={22} />
              <strong>Chọn yêu cầu để xem chi tiết</strong>
            </div>
          )}
        </aside>
      </div>

      <p className="vin-hold-next-step">
        Quản lý khách hàng và Lead tại <Link to="/staff/sales/leads">Leads<ArrowRight aria-hidden="true" size={13} /></Link>
      </p>

      {isCreateOpen && (
        <div className="vin-hold-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeCreate(); }}>
          <section aria-labelledby="vin-hold-create-title" aria-modal="true" className="vin-hold-modal" role="dialog">
            <header>
              <div><p>VIN HOLD · DỮ LIỆU MẪU</p><h2 id="vin-hold-create-title">Tạo yêu cầu giữ xe</h2></div>
              <button aria-label="Đóng" className="vin-hold-icon-button" onClick={closeCreate} type="button"><X size={18} /></button>
            </header>
            <form noValidate onSubmit={createHold}>
              <label>
                VIN
                <input
                  autoComplete="off"
                  maxLength={17}
                  onChange={(event) => { setVin(event.target.value.toUpperCase()); setFormError(''); }}
                  pattern="[A-HJ-NPR-Z0-9]{17}"
                  placeholder="Nhập VIN gồm 17 ký tự"
                  required
                  value={vin}
                />
              </label>
              <label>
                Lead / khách hàng
                <select onChange={(event) => { setLeadId(event.target.value); setFormError(''); }} required value={leadId}>
                  <option disabled value="">Chọn Lead</option>
                  {leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.customerName} · {lead.id}</option>)}
                </select>
              </label>
              <label>
                Loại giữ xe
                <select onChange={(event) => setHoldType(event.target.value as HoldType)} value={holdType}>
                  {holdTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                </select>
              </label>
              {formError && <p className="vin-hold-form-error" role="alert">{formError}</p>}
              <p className="vin-hold-form-note">Chỉ tạo bản ghi mẫu trong phiên hiện tại; không gửi yêu cầu đến Backend.</p>
              <footer>
                <button className="vin-hold-secondary" onClick={closeCreate} type="button">Hủy</button>
                <button className="vin-hold-primary" type="submit"><CheckCircle2 aria-hidden="true" size={15} />Tạo dữ liệu mẫu</button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  tone = 'default',
}: {
  icon: typeof CarFront;
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <article className={`vin-hold-metric is-${tone}`}>
      <span><Icon aria-hidden="true" size={18} /></span>
      <div><small>{label}</small><strong>{value}</strong></div>
    </article>
  );
}
