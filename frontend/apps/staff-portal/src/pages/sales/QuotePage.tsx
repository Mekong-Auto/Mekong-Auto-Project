import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CarFront,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  Mail,
  MoreHorizontal,
  Plus,
  Search,
  ShieldCheck,
  WalletCards,
  X,
} from 'lucide-react';
import './quote-page.css';

type QuoteStatus = 'Đã chấp nhận' | 'Đang xem xét' | 'Bản nháp' | 'Đã hết hạn' | 'Đã từ chối';
type QuoteTab = 'Quote' | 'Contract' | 'Deposit' | 'Financing' | 'PDI' | 'Delivery';

interface QuoteRecord {
  id: string;
  customer: string;
  vehicle: string;
  total: string;
  created: string;
  expires: string;
  status: QuoteStatus;
  salesperson: string;
}

const quotes: QuoteRecord[] = [
  { id: 'Q-2026-0014', customer: 'Nguyễn Minh Anh', vehicle: 'Toyota Camry 2.5HV', total: '1.542.000.000 đ', created: '10/11/2026', expires: '10 ngày', status: 'Đang xem xét', salesperson: 'Trần Quốc Bảo' },
  { id: 'Q-2026-0013', customer: 'Trần Hoàng Nam', vehicle: 'Toyota Corolla Cross 1.8V', total: '868.000.000 đ', created: '09/11/2026', expires: '9 ngày', status: 'Đã chấp nhận', salesperson: 'Nguyễn Hải Yến' },
  { id: 'Q-2026-0012', customer: 'Lê Thu Hà', vehicle: 'Toyota Yaris Cross', total: '738.000.000 đ', created: '09/11/2026', expires: '8 ngày', status: 'Đang xem xét', salesperson: 'Trần Quốc Bảo' },
  { id: 'Q-2026-0011', customer: 'Phạm Đức Long', vehicle: 'Toyota Hilux 2.8 4x4', total: '1.105.000.000 đ', created: '08/11/2026', expires: '7 ngày', status: 'Bản nháp', salesperson: 'Nguyễn Hải Yến' },
  { id: 'Q-2026-0010', customer: 'Võ Ngọc Mai', vehicle: 'Toyota Camry 2.0Q', total: '1.280.000.000 đ', created: '08/11/2026', expires: 'Đã hết hạn', status: 'Đã hết hạn', salesperson: 'Trần Quốc Bảo' },
  { id: 'Q-2026-0009', customer: 'Đặng Quốc Huy', vehicle: 'Toyota Fortuner Legender', total: '1.459.000.000 đ', created: '07/11/2026', expires: '5 ngày', status: 'Đã chấp nhận', salesperson: 'Nguyễn Hải Yến' },
];

const tabs: Array<{ key: QuoteTab; label: string; icon: typeof FileText }> = [
  { key: 'Quote', label: 'Báo giá', icon: FileText },
  { key: 'Contract', label: 'Hợp đồng', icon: FileCheck2 },
  { key: 'Deposit', label: 'Đặt cọc', icon: WalletCards },
  { key: 'Financing', label: 'Vay', icon: ShieldCheck },
  { key: 'PDI', label: 'PDI', icon: CheckCircle2 },
  { key: 'Delivery', label: 'Giao xe', icon: CarFront },
];

export function QuotePage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [period, setPeriod] = useState('ALL');
  const [selectedId, setSelectedId] = useState(quotes[0].id);
  const [activeTab, setActiveTab] = useState<QuoteTab>('Quote');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const filteredQuotes = useMemo(() => quotes.filter((quote) => {
    const query = search.trim().toLocaleLowerCase('vi');
    const matchesSearch = !query || `${quote.id} ${quote.customer} ${quote.vehicle}`.toLocaleLowerCase('vi').includes(query);
    const matchesStatus = status === 'ALL' || quote.status === status;
    const matchesPeriod = period === 'ALL' || (period === 'THIS_MONTH' && quote.created.endsWith('/11/2026'));
    return matchesSearch && matchesStatus && matchesPeriod;
  }), [period, search, status]);
  const selectedQuote = quotes.find((quote) => quote.id === selectedId) ?? quotes[0];

  return (
    <main className={`quote-page${selectedQuote ? ' quote-page--detail-open' : ''}`}>
      <header className="quote-page__heading">
        <div className="quote-page__heading-copy"><span className="quote-page__heading-icon"><FileText size={23} /></span><div><p className="quote-page__eyebrow">SALES &gt; QUOTATIONS</p><h1>Báo giá</h1><p>Quản lý báo giá, sản phẩm và tiến trình giao dịch khách hàng.</p></div></div>
        <div className="quote-page__heading-actions"><button className="quote-date-button" type="button"><CalendarDays size={15} />Tháng 11, 2026<ChevronRight size={14} /></button><button className="quote-create-button" onClick={() => setIsCreateOpen(true)} type="button"><Plus size={17} />Tạo báo giá mới</button></div>
      </header>

      <section className="quote-metrics" aria-label="Thống kê báo giá">
        <Metric label="Tổng báo giá" value="25" hint="↑ 12% so với tháng trước" icon={FileText} tone="blue" />
        <Metric label="Tổng giá trị" value="18,6 tỷ" hint="↑ 8,5% so với tháng trước" icon={WalletCards} tone="purple" />
        <Metric label="Tỷ lệ chấp nhận" value="68%" hint="↑ 4% so với tháng trước" icon={CheckCircle2} tone="green" />
        <Metric label="Sắp hết hạn" value="3" hint="Cần được theo dõi" icon={Clock3} tone="orange" />
      </section>

      <div className="quote-workspace">
        <section className="quote-list-panel" aria-label="Danh sách báo giá">
          <header className="quote-list-heading"><div><h2>Danh sách báo giá</h2><span>Hiển thị {filteredQuotes.length} / 25 báo giá</span></div><div className="quote-list-heading__actions"><div className="quote-view-toggle"><button className={viewMode === 'list' ? 'is-active' : ''} onClick={() => setViewMode('list')} type="button"><FileText size={13} />Danh sách</button><button className={viewMode === 'kanban' ? 'is-active' : ''} onClick={() => setViewMode('kanban')} type="button"><CarFront size={13} />Kanban</button></div><button className="quote-export-button" type="button">Xuất Excel</button></div></header>
          <div className="quote-toolbar"><label className="quote-search"><Search size={16} /><input aria-label="Tìm báo giá" onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo mã báo giá hoặc khách hàng..." type="search" value={search} /></label><label className="quote-select"><select aria-label="Lọc trạng thái" onChange={(event) => setStatus(event.target.value)} value={status}><option value="ALL">Tất cả trạng thái</option>{(['Đã chấp nhận', 'Đang xem xét', 'Bản nháp', 'Đã hết hạn', 'Đã từ chối'] as QuoteStatus[]).map((value) => <option key={value}>{value}</option>)}</select></label><label className="quote-select"><select aria-label="Lọc thời gian" onChange={(event) => setPeriod(event.target.value)} value={period}><option value="ALL">Tất cả thời gian</option><option value="THIS_MONTH">Tháng 11, 2026</option></select></label><button className="quote-filter-button" type="button"><Filter size={15} />Bộ lọc</button></div>
          {viewMode === 'list' ? <><div className="quote-table__head"><span>Mã báo giá</span><span>Khách hàng</span><span>Xe quan tâm</span><span>Tổng tiền</span><span>Trạng thái</span><span>Ngày tạo</span><span /></div><div className="quote-table">{filteredQuotes.map((quote) => <button className={`quote-row${quote.id === selectedId ? ' is-selected' : ''}`} key={quote.id} onClick={() => setSelectedId(quote.id)} type="button"><span className="quote-id">{quote.id}</span><span className="quote-customer"><strong>{quote.customer}</strong><small>{quote.salesperson}</small></span><span className="quote-vehicle"><CarFront size={13} />{quote.vehicle}</span><strong className="quote-total">{quote.total}</strong><span className={`quote-status quote-status--${quote.status === 'Đã chấp nhận' ? 'accepted' : quote.status === 'Đang xem xét' ? 'review' : quote.status === 'Đã hết hạn' ? 'expired' : quote.status === 'Đã từ chối' ? 'rejected' : 'draft'}`}><i />{quote.status}</span><span className="quote-created">{quote.created}<small>{quote.expires}</small></span><MoreHorizontal size={17} /></button>)}</div></> : <div className="quote-kanban">{(['Bản nháp', 'Đang xem xét', 'Đã chấp nhận'] as QuoteStatus[]).map((stage) => <section key={stage}><header><strong>{stage}</strong><b>{filteredQuotes.filter((quote) => quote.status === stage).length}</b></header>{filteredQuotes.filter((quote) => quote.status === stage).map((quote) => <button key={quote.id} onClick={() => setSelectedId(quote.id)} type="button"><span className="quote-id">{quote.id}</span><strong>{quote.customer}</strong><small>{quote.vehicle}</small><em>{quote.total}</em></button>)}</section>)}</div>}
          {!filteredQuotes.length && <div className="quote-empty"><Search size={24} /><strong>Không tìm thấy báo giá</strong><span>Thử đổi từ khóa hoặc bộ lọc.</span></div>}
          <footer className="quote-pagination">Hiển thị {filteredQuotes.length ? `1–${filteredQuotes.length}` : '0'} / 25 báo giá <span><button type="button">←</button><b>1</b><button type="button">2</button><button type="button">3</button><span>…</span><button type="button">→</button></span></footer>
        </section>

        <aside className="quote-detail-panel" aria-label="Chi tiết báo giá">
          <header className="quote-detail-heading"><div><FileText size={18} /><h2>Chi tiết báo giá</h2></div><div className="quote-detail-heading__actions"><span className="quote-valid"><CheckCircle2 size={13} />Còn hiệu lực</span><button aria-label="Thêm thao tác" type="button"><MoreHorizontal size={17} /></button></div></header>
          <div className="quote-detail-customer"><div className="quote-detail-vehicle"><CarFront size={37} /></div><div><h3>{selectedQuote.vehicle}</h3><p><UserRoundInline />Khách hàng: <b>{selectedQuote.customer}</b></p><p><CalendarDays size={13} />Ngày tạo: <b>{selectedQuote.created}</b></p></div><div className="quote-detail-price"><small>Đơn giá</small><strong>{selectedQuote.total}</strong><span>đ</span></div></div>
          <nav className="quote-tabs" aria-label="Thông tin giao dịch">{tabs.map(({ key, label, icon: Icon }) => <button className={activeTab === key ? 'is-active' : ''} key={key} onClick={() => setActiveTab(key)} type="button"><Icon size={14} />{label}</button>)}</nav>
          <QuoteTabContent activeTab={activeTab} quote={selectedQuote} />
          <div className="quote-detail-actions"><button type="button"><Mail size={15} />Gửi khách hàng</button><button type="button"><FileText size={15} />In báo giá</button><button className="quote-primary-action" type="button">Cập nhật trạng thái</button></div>
        </aside>
      </div>

      {isCreateOpen && <div className="quote-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsCreateOpen(false); }}><section className="quote-modal" role="dialog" aria-modal="true" aria-labelledby="create-quote-title"><header><div><Plus size={18} /><h2 id="create-quote-title">Tạo báo giá mới</h2></div><button aria-label="Đóng" onClick={() => setIsCreateOpen(false)} type="button"><X size={17} /></button></header><p>Chọn khách hàng và mẫu xe để bắt đầu báo giá.</p><label>Khách hàng<input placeholder="Tìm khách hàng..." /></label><label>Mẫu xe<select><option>Toyota Camry 2.5HV</option><option>Toyota Corolla Cross 1.8V</option><option>Toyota Fortuner Legender</option></select></label><div className="quote-modal__actions"><button onClick={() => setIsCreateOpen(false)} type="button">Hủy</button><button className="quote-create-button" onClick={() => setIsCreateOpen(false)} type="button"><Plus size={15} />Tạo báo giá</button></div></section></div>}
    </main>
  );
}

function Metric({ label, value, hint, icon: Icon, tone }: { label: string; value: string; hint: string; icon: typeof FileText; tone: string }) {
  return <article className={`quote-metric quote-metric--${tone}`}><span><Icon size={20} /></span><div><small>{label}</small><strong>{value}</strong><em>{hint}</em></div></article>;
}

function QuoteTabContent({ activeTab, quote }: { activeTab: QuoteTab; quote: QuoteRecord }) {
  if (activeTab === 'Quote') return <div className="quote-content"><div className="quote-section-title">Chi tiết giá <span>Trạng thái &amp; thời hạn</span></div><div className="quote-detail-columns"><div><div className="quote-line-items"><Line label="Giá xe (niêm yết)" value="1.480.000.000 đ" /><Line label="Phụ kiện" value="32.000.000 đ" /><Line label="Bảo hiểm" value="9.000.000 đ" /><Line label="Phí trước bạ (ước tính)" value="30.000.000 đ" /><Line label="Đăng ký & khác" value="—" /></div><div className="quote-total-line"><span>Tổng cộng</span><strong>{quote.total}</strong></div></div><div className="quote-timeline"><TimelineItem label="Tạo báo giá" date={`${quote.created} · 14:30`} done /><TimelineItem label="Gửi khách hàng" date={`${quote.created} · 15:00`} done /><TimelineItem label="Chờ phản hồi" date="Hạn phản hồi: 17/11/2026" current /><TimelineItem label="Hết hạn" date="20/11/2026" /></div></div><div className="quote-detail-actions quote-detail-actions--inline"><button type="button"><Eye size={15} />Xem trước</button><button type="button"><FileText size={15} />In báo giá</button><button className="quote-primary-action" type="button">Chỉnh sửa</button></div></div>;
  const content: Record<Exclude<QuoteTab, 'Quote'>, { title: string; rows: Array<[string, string]> }> = { Contract: { title: 'Thông tin hợp đồng', rows: [['Số hợp đồng', 'Chưa phát hành'], ['Tài liệu', 'Chưa có tài liệu'], ['Trạng thái ký', 'Chờ tạo hợp đồng']] }, Deposit: { title: 'Thông tin đặt cọc', rows: [['Số tiền đặt cọc', 'Chưa ghi nhận'], ['Ngày thanh toán', '—'], ['Phương thức', '—'], ['Trạng thái', 'Chưa thanh toán']] }, Financing: { title: 'Hồ sơ vay', rows: [['Ngân hàng', 'Chưa chọn ngân hàng'], ['Hồ sơ vay', 'Chưa tải hồ sơ'], ['Trạng thái duyệt', 'Chưa nộp'], ['Tiến độ', '0%']] }, PDI: { title: 'Kiểm tra trước bàn giao', rows: [['Checklist ngoại thất', 'Chưa kiểm tra'], ['Nội thất & tiện nghi', 'Chưa kiểm tra'], ['Mức nhiên liệu', 'Chưa ghi nhận'], ['Kết quả', 'Chưa thực hiện']] }, Delivery: { title: 'Lịch bàn giao', rows: [['Ngày bàn giao', 'Chưa đặt lịch'], ['Người nhận xe', quote.customer], ['Biên bản bàn giao', 'Chưa tạo'], ['Trạng thái', 'Chờ sắp lịch']] } };
  return <div className="quote-tab-placeholder"><span><ShieldCheck size={25} /></span><h3>{content[activeTab].title}</h3>{content[activeTab].rows.map(([label, value]) => <InfoItem key={label} label={label} value={value} />)}<button type="button"><Plus size={14} />Cập nhật thông tin</button></div>;
}

function Line({ label, value }: { label: string; value: string }) { return <div><span>{label}</span><strong>{value}</strong></div>; }
function InfoItem({ label, value }: { label: string; value: string }) { return <div className="quote-info-item"><span>{label}</span><strong>{value}</strong></div>; }
function TimelineItem({ label, date, done, current }: { label: string; date: string; done?: boolean; current?: boolean }) { return <div className={`quote-timeline__item${done ? ' is-done' : ''}${current ? ' is-current' : ''}`}><i /><div><strong>{label}</strong><small>{date}</small></div></div>; }
function UserRoundInline() { return <span className="quote-inline-user">♙</span>; }
