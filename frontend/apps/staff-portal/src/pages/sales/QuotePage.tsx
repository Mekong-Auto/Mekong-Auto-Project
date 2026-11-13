import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CarFront,
  CheckCircle2,
  ChevronRight,
  Clock3,
  ChevronDown,
  FileText,
  FileCheck2,
  Filter,
  MapPin,
  Mail,
  MoreHorizontal,
  Plus,
  Search,
  Sparkles,
  WalletCards,
} from 'lucide-react';
import './quote-page.css';

type QuoteStatus = 'Đã chấp nhận' | 'Đang xem xét' | 'Bản nháp' | 'Đã hết hạn' | 'Đã từ chối';
type QuoteTab = 'Quote' | 'Contract' | 'Deposit' | 'Financing' | 'PDI' | 'Delivery';
type QuoteUpdateTarget = QuoteTab | 'Status';

interface QuoteRecord {
  id: string;
  customer: string;
  phone: string;
  email: string;
  vehicle: string;
  version: string;
  color: string;
  total: string;
  created: string;
  expires: string;
  status: QuoteStatus;
  salesperson: string;
}

const quotes: QuoteRecord[] = [
  { id: 'QT-2025-028', customer: 'Nguyễn Văn A', phone: '0903 123 456', email: 'nguyenvana@gmail.com', vehicle: 'Mazda CX-5', version: '2.0 Premium', color: 'Đỏ Soul Red Crystal', total: '1.089.000.000 đ', created: '10/11/2025', expires: '7 ngày', status: 'Đang xem xét', salesperson: 'Nguyễn Thị Mai' },
  { id: 'QT-2025-027', customer: 'Trần Thị B', phone: '0912 345 678', email: 'tranthib@gmail.com', vehicle: 'Mazda 3', version: '1.5 Luxury', color: 'Trắng Snowflake', total: '669.000.000 đ', created: '09/11/2025', expires: '6 ngày', status: 'Đã chấp nhận', salesperson: 'Nguyễn Thị Mai' },
  { id: 'QT-2025-026', customer: 'Lê Văn C', phone: '0933 222 111', email: 'levanc@gmail.com', vehicle: 'Mazda CX-8', version: '2.5 Premium', color: 'Đen Jet Black', total: '949.000.000 đ', created: '08/11/2025', expires: '5 ngày', status: 'Đang xem xét', salesperson: 'Nguyễn Thị Mai' },
  { id: 'QT-2025-025', customer: 'Phạm Thị D', phone: '0987 654 321', email: 'phamthid@gmail.com', vehicle: 'Mazda 2', version: '1.5 Luxury', color: 'Xám Machine Grey', total: '589.000.000 đ', created: '07/11/2025', expires: 'Đã hết hạn', status: 'Đã hết hạn', salesperson: 'Nguyễn Thị Mai' },
  { id: 'QT-2025-024', customer: 'Hoàng Văn E', phone: '0908 456 789', email: 'hoangvane@gmail.com', vehicle: 'Mazda BT-50', version: '3.0 Premium', color: 'Trắng', total: '849.000.000 đ', created: '06/11/2025', expires: '4 ngày', status: 'Đã chấp nhận', salesperson: 'Nguyễn Thị Mai' },
  { id: 'QT-2025-023', customer: 'Đỗ Minh K', phone: '0918 456 222', email: 'dominhk@gmail.com', vehicle: 'Mazda CX-30', version: '2.0 Premium', color: 'Đỏ pha lê', total: '789.000.000 đ', created: '05/11/2025', expires: '3 ngày', status: 'Đang xem xét', salesperson: 'Lê Hoàng Nam' },
  { id: 'QT-2025-022', customer: 'Nguyễn Thu H', phone: '0945 789 123', email: 'nguyenthuh@gmail.com', vehicle: 'Mazda CX-5', version: '2.0 Luxury', color: 'Xanh Deep Crystal', total: '949.000.000 đ', created: '04/11/2025', expires: '2 ngày', status: 'Bản nháp', salesperson: 'Lê Hoàng Nam' },
  { id: 'QT-2025-021', customer: 'Võ Quốc T', phone: '0901 778 899', email: 'voquoct@gmail.com', vehicle: 'Mazda 6', version: '2.0 Premium', color: 'Trắng Snowflake', total: '899.000.000 đ', created: '03/11/2025', expires: 'Đã hết hạn', status: 'Đã từ chối', salesperson: 'Nguyễn Thị Mai' },
  { id: 'QT-2025-020', customer: 'Phan Ngọc L', phone: '0977 456 332', email: 'phanngocl@gmail.com', vehicle: 'Mazda CX-8', version: '2.5 Signature', color: 'Nâu Titanium', total: '1.149.000.000 đ', created: '02/11/2025', expires: 'Đã hết hạn', status: 'Đã chấp nhận', salesperson: 'Nguyễn Thị Mai' },
];

export function QuotePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [period, setPeriod] = useState('ALL');
  const [selectedId, setSelectedId] = useState(quotes[0].id);
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [updateTarget, setUpdateTarget] = useState<QuoteUpdateTarget | null>(null);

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
          {viewMode === 'list' ? <><div className="quote-table__head"><span>Mã báo giá</span><span>Khách hàng</span><span>Xe quan tâm</span><span>Tổng tiền</span><span>Trạng thái</span><span>Ngày tạo</span><span>Thao tác</span></div><div className="quote-table">{filteredQuotes.map((quote) => <div className={`quote-row${quote.id === selectedId ? ' is-selected' : ''}`} key={quote.id} onClick={() => setSelectedId(quote.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedId(quote.id); }} role="button" tabIndex={0}><span className="quote-id">{quote.id}</span><span className="quote-customer"><strong>{quote.customer}</strong><small>{quote.phone} · {quote.salesperson}</small></span><span className="quote-vehicle"><CarFront size={13} /><span>{quote.vehicle}<small>{quote.version} · {quote.color}</small></span></span><strong className="quote-total">{quote.total}</strong><span className={`quote-status quote-status--${quote.status === 'Đã chấp nhận' ? 'accepted' : quote.status === 'Đang xem xét' ? 'review' : quote.status === 'Đã hết hạn' ? 'expired' : quote.status === 'Đã từ chối' ? 'rejected' : 'draft'}`}><i />{quote.status}</span><span className="quote-created">{quote.created}<small>{quote.expires}</small></span><span className="quote-row-actions"><button className="quote-row-contract" onClick={(event) => { event.stopPropagation(); navigate(`/staff/sales/contracts/new?quote=${encodeURIComponent(quote.id)}&customer=${encodeURIComponent(quote.customer)}&vehicle=${encodeURIComponent(quote.vehicle)}&total=${encodeURIComponent(quote.total)}`); }} type="button"><FileCheck2 size={12} />Tạo hợp đồng</button></span></div>)}</div></> : <div className="quote-kanban">{(['Bản nháp', 'Đang xem xét', 'Đã chấp nhận'] as QuoteStatus[]).map((stage) => <section key={stage}><header><strong>{stage}</strong><b>{filteredQuotes.filter((quote) => quote.status === stage).length}</b></header>{filteredQuotes.filter((quote) => quote.status === stage).map((quote) => <button key={quote.id} onClick={() => setSelectedId(quote.id)} type="button"><span className="quote-id">{quote.id}</span><strong>{quote.customer}</strong><small>{quote.vehicle}</small><em>{quote.total}</em></button>)}</section>)}</div>}
          {!filteredQuotes.length && <div className="quote-empty"><Search size={24} /><strong>Không tìm thấy báo giá</strong><span>Thử đổi từ khóa hoặc bộ lọc.</span></div>}
          <footer className="quote-pagination"><span><button aria-label="Trang trước" type="button">←</button><button aria-label="Trang sau" type="button">→</button></span></footer>
        </section>

        <aside className="quote-detail-panel" aria-label="Chi tiết báo giá">
          <header className="quote-detail-heading"><div><FileText size={18} /><h2>Chi tiết báo giá</h2></div><div className="quote-detail-heading__actions"><span className="quote-valid"><CheckCircle2 size={13} />Còn hiệu lực</span><button aria-label="Thêm thao tác" type="button"><MoreHorizontal size={17} /></button></div></header>
          <div className="quote-detail-customer"><div className="quote-detail-vehicle"><CarFront size={37} /></div><div><h3>{selectedQuote.vehicle} · {selectedQuote.version}</h3><p><UserRoundInline />Khách hàng: <b>{selectedQuote.customer}</b></p><p><PhoneInline />{selectedQuote.phone} · {selectedQuote.email}</p><p><CalendarDays size={13} />Tạo: <b>{selectedQuote.created}</b> · Hạn: <b>{selectedQuote.expires}</b></p><p><CarFront size={13} />Màu: <b>{selectedQuote.color}</b> · Sale: <b>{selectedQuote.salesperson}</b></p></div><div className="quote-detail-price"><small>Tổng giá trị</small><strong>{selectedQuote.total}</strong><span>đ</span></div></div>
          <QuoteTabContent quote={selectedQuote} onEdit={() => setUpdateTarget('Quote')} />
          <div className="quote-detail-actions"><button type="button"><Mail size={15} />Gửi khách hàng</button><button type="button"><FileText size={15} />In báo giá</button><button className="quote-contract-action" onClick={() => navigate(`/staff/sales/contracts/new?quote=${encodeURIComponent(selectedQuote.id)}&customer=${encodeURIComponent(selectedQuote.customer)}&vehicle=${encodeURIComponent(selectedQuote.vehicle)}&total=${encodeURIComponent(selectedQuote.total)}`)} type="button"><FileCheck2 size={15} />Tạo hợp đồng</button><button className="quote-primary-action" onClick={() => setUpdateTarget('Status')} type="button">Cập nhật trạng thái</button></div>
        </aside>
      </div>

      {updateTarget === 'Quote' && <QuoteEditModal quote={selectedQuote} onClose={() => setUpdateTarget(null)} />}
      {updateTarget && updateTarget !== 'Quote' && <QuoteUpdateModal target={updateTarget} onClose={() => setUpdateTarget(null)} />}

      {isCreateOpen && (
        <div
          className="quote-create-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsCreateOpen(false);
          }}
        >
          <CreateQuoteView onBack={() => setIsCreateOpen(false)} />
        </div>
      )}
    </main>
  );
}

function Metric({ label, value, hint, icon: Icon, tone }: { label: string; value: string; hint: string; icon: typeof FileText; tone: string }) {
  return <article className={`quote-metric quote-metric--${tone}`}><span><Icon size={20} /></span><div><small>{label}</small><strong>{value}</strong><em>{hint}</em></div></article>;
}

function QuoteTabContent({ quote, onEdit }: { quote: QuoteRecord; onEdit: () => void }) {
  return <div className="quote-content"><div className="quote-section-title">Chi tiết giá</div><div className="quote-detail-columns"><div><div className="quote-line-items"><Line label="Giá xe (niêm yết)" value="1.480.000.000 đ" /><Line label="Phụ kiện" value="32.000.000 đ" /><Line label="Bảo hiểm" value="9.000.000 đ" /><Line label="Phí trước bạ (ước tính)" value="30.000.000 đ" /><Line label="Đăng ký & khác" value="—" /></div><div className="quote-total-line"><span>Tổng cộng</span><strong>{quote.total}</strong></div></div></div><div className="quote-info-grid quote-detail-meta"><div className="quote-info-item"><span>Người phụ trách</span><strong>{quote.salesperson}</strong></div><div className="quote-info-item"><span>Hiệu lực đến</span><strong>{quote.expires}</strong></div><div className="quote-info-item"><span>Bước tiếp theo</span><strong>{quote.status === 'Đã chấp nhận' ? 'Tạo hợp đồng' : 'Chờ khách xác nhận'}</strong></div></div><div className="quote-detail-actions quote-detail-actions--inline"><button className="quote-primary-action" onClick={onEdit} type="button">Chỉnh sửa báo giá</button></div></div>;
}

function Line({ label, value }: { label: string; value: string }) { return <div><span>{label}</span><strong>{value}</strong></div>; }
function UserRoundInline() { return <span className="quote-inline-user">♙</span>; }

function QuoteEditModal({ quote, onClose }: { quote: QuoteRecord; onClose: () => void }) {
  return <div className="quote-update-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <form aria-label="Chỉnh sửa báo giá" className="quote-update-modal quote-edit-modal" onSubmit={(event) => { event.preventDefault(); onClose(); }}>
      <header><div><h2>Chỉnh sửa báo giá</h2><p>Cập nhật thông tin trước khi gửi lại cho khách hàng.</p></div><button aria-label="Đóng" onClick={onClose} type="button">×</button></header>
      <div className="quote-edit-form">
        <section><h3>Thông tin khách hàng</h3><div className="quote-edit-grid"><label>Khách hàng<input defaultValue={quote.customer} required /></label><label>Hạn báo giá<input defaultValue="20/11/2026" type="date" required /></label></div></section>
        <section><h3>Xe và cấu hình tư vấn</h3><div className="quote-edit-grid"><label>Dòng xe<input defaultValue={quote.vehicle} required /></label><label>Phiên bản<select defaultValue="Premium"><option>Premium</option><option>Luxury</option><option>Deluxe</option></select></label><label>Màu ngoại thất<select defaultValue="Soul Red Crystal"><option>Soul Red Crystal</option><option>Snowflake White</option><option>Jet Black</option></select></label><label>VIN dự kiến<input placeholder="Chưa phân bổ VIN" /></label></div></section>
        <section><h3>Chi tiết giá</h3><div className="quote-edit-grid"><label>Giá xe<input defaultValue="1.480.000.000 đ" /></label><label>Phụ kiện<input defaultValue="32.000.000 đ" /></label><label>Bảo hiểm<input defaultValue="9.000.000 đ" /></label><label>Phí trước bạ ước tính<input defaultValue="30.000.000 đ" /></label><label>Khuyến mại/chiết khấu<input defaultValue="-20.000.000 đ" /></label><label>Tổng giá trị<input className="quote-edit-total-input" defaultValue={quote.total} readOnly /></label></div></section>
        <label className="quote-edit-note">Ghi chú tư vấn<textarea defaultValue="Giá và ưu đãi có thể thay đổi theo chính sách đại lý và hãng xe." /></label>
      </div>
      <footer><button onClick={onClose} type="button">Hủy</button><button className="quote-primary-action" type="submit">Lưu thay đổi</button></footer>
    </form>
  </div>;
}

function QuoteUpdateModal({ target, onClose }: { target: QuoteUpdateTarget; onClose: () => void }) {
  type QuoteUpdateField = { label: string; value: string; options?: string[] };
  const isStatus = target === 'Status';
  const title = isStatus ? 'Cập nhật trạng thái báo giá' : `Cập nhật ${target === 'Quote' ? 'thông tin báo giá' : target === 'Contract' ? 'hợp đồng' : target === 'Deposit' ? 'đặt cọc' : target === 'Financing' ? 'hồ sơ vay' : target === 'PDI' ? 'kết quả PDI' : 'lịch bàn giao'}`;
  const fields: QuoteUpdateField[] = isStatus
    ? [{ label: 'Trạng thái', value: 'Đang xem xét', options: ['Bản nháp', 'Đang xem xét', 'Đã chấp nhận', 'Đã từ chối'] }]
    : target === 'Deposit'
      ? [{ label: 'Số tiền đặt cọc', value: '50.000.000 đ' }, { label: 'Ngày thanh toán', value: '' }, { label: 'Phương thức', value: 'Chuyển khoản' }]
      : target === 'Financing'
        ? [{ label: 'Ngân hàng', value: '' }, { label: 'Số tiền vay dự kiến', value: '580.000.000 đ' }, { label: 'Trạng thái duyệt', value: 'Chưa nộp' }]
        : target === 'PDI'
          ? [{ label: 'Ngoại thất & sơn xe', value: 'Chưa kiểm tra' }, { label: 'Nội thất & tiện nghi', value: 'Chưa kiểm tra' }, { label: 'Kết quả', value: 'Chưa thực hiện' }]
          : target === 'Delivery'
            ? [{ label: 'Ngày bàn giao', value: '' }, { label: 'Khung giờ', value: '' }, { label: 'Người nhận xe', value: 'Nguyễn Văn A' }]
            : target === 'Contract'
              ? [{ label: 'Số hợp đồng', value: '' }, { label: 'Ngày dự kiến ký', value: '' }, { label: 'Trạng thái ký', value: 'Chờ tạo hợp đồng' }]
              : [{ label: 'Khách hàng', value: 'Nguyễn Văn A' }, { label: 'Hạn báo giá', value: '20/11/2026' }, { label: 'Ghi chú', value: '' }];
  return <div className="quote-update-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section aria-label={title} className="quote-update-modal">
      <header><div><h2>{title}</h2><p>Dữ liệu sẽ sẵn sàng để kết nối API backend.</p></div><button aria-label="Đóng" onClick={onClose} type="button">×</button></header>
      <div className="quote-update-form">{fields.map(({ label, value, options }) => <label key={label}>{label}{options ? <select defaultValue={value}>{options.map((option) => <option key={option}>{option}</option>)}</select> : <input defaultValue={value} placeholder={`Nhập ${label.toLocaleLowerCase('vi')}`} type={label.includes('Ngày') ? 'date' : 'text'} />}</label>)}</div>
      <footer><button onClick={onClose} type="button">Hủy</button><button className="quote-primary-action" onClick={onClose} type="button">Lưu thay đổi</button></footer>
    </section>
  </div>;
}

function CreateQuoteView({ onBack }: { onBack: () => void }) {
  const [showDetail, setShowDetail] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState('Mazda CX-5');
  const [selectedAccessory, setSelectedAccessory] = useState<string[]>([]);
  const vehicles = [
    { name: 'Mazda CX-5', price: '749.000.000 đ', tone: 'red' },
    { name: 'Mazda CX-8', price: '949.000.000 đ', tone: 'silver' },
    { name: 'Mazda 6', price: '769.000.000 đ', tone: 'gray' },
    { name: 'Mazda 3', price: '669.000.000 đ', tone: 'red' },
  ];
  const accessories = [
    ['Phim cách nhiệt', '8.000.000 đ'],
    ['Camera hành trình', '4.500.000 đ'],
    ['Thảm sàn cao cấp', '2.000.000 đ'],
    ['Bảo hiểm thân vỏ', '12.000.000 đ'],
  ];
  const accessoryTotal = selectedAccessory.reduce((total, item) => total + Number(item.replace(/\./g, '').replace(/\D/g, '')), 0);
  const total = 749000000 + accessoryTotal + 12000000 + 74900000 + 15000000;

  if (showDetail) {
    return <CreatedQuoteDetail
      accessoryTotal={accessoryTotal}
      selectedVehicle={selectedVehicle}
      total={total}
    />;
  }

  return <main className="quote-create-page">
    <header className="quote-create-page__top"><div><p>Quotations <ChevronRight size={13} /> Tạo báo giá mới</p><div className="quote-create-title"><span><FileText size={22} /></span><div><h1>Tạo báo giá mới</h1><small>Tư vấn và cấu hình báo giá cho khách hàng</small></div></div></div><button onClick={onBack} type="button"><ChevronRight size={15} />Quay lại</button></header>
    <div className="quote-create-layout">
      <section className="quote-create-main">
        <section className="quote-create-card"><header><b>1</b><h2>Thông tin khách hàng</h2><button type="button">Chọn khách hàng khác <ChevronRight size={14} /></button></header><div className="quote-customer-selected"><div className="quote-create-avatar">TN</div><div><strong>Trần Thị Bích Ngọc</strong><span><PhoneInline /> 0909 123 456</span><span><Mail size={12} /> ngoc.tran@email.com</span><span><MapPin size={12} /> 123 Nguyễn Văn Cừ, P. An Bình, TP. Biên Hòa</span></div><em>Khách hàng thân thiết</em></div></section>
        <section className="quote-create-card"><header><b>2</b><h2>Chọn xe &amp; cấu hình</h2></header><div className="quote-create-tabs"><button className="is-active" type="button">Dòng xe</button><button type="button">Phiên bản</button><button type="button">Màu sắc</button></div><div className="quote-vehicle-options">{vehicles.map((vehicle) => <button className={selectedVehicle === vehicle.name ? 'is-selected' : ''} key={vehicle.name} onClick={() => setSelectedVehicle(vehicle.name)} type="button"><span className={`quote-vehicle-art quote-vehicle-art--${vehicle.tone}`}><CarFront size={35} /></span><strong>{vehicle.name}</strong><small>Từ {vehicle.price}</small>{selectedVehicle === vehicle.name && <CheckCircle2 size={16} />}</button>)}</div><div className="quote-config-row"><label>Phiên bản<select><option>Premium</option><option>Standard</option></select><ChevronDown size={14} /></label><label>Màu sắc<select><option>🔴 Soul Red Crystal</option><option>⚪ Snowflake White</option></select><ChevronDown size={14} /></label><span><CheckCircle2 size={14} />Còn xe trong kho</span></div></section>
        <section className="quote-create-card"><header><b>3</b><h2>Phụ kiện &amp; dịch vụ <small>(Tùy chọn)</small></h2><button type="button">Xem tất cả <ChevronRight size={14} /></button></header><div className="quote-accessories">{accessories.map(([name, price]) => <button className={selectedAccessory.includes(price) ? 'is-selected' : ''} key={name} onClick={() => setSelectedAccessory((current) => current.includes(price) ? current.filter((value) => value !== price) : [...current, price])} type="button"><span className="quote-accessory-check">{selectedAccessory.includes(price) ? '✓' : ''}</span><CarFront size={27} /><strong>{name}</strong><small>{price}</small></button>)}<button className="quote-accessory-more" type="button"><Plus size={24} /><span>Khác ...</span></button></div></section>
        <footer className="quote-create-footer"><button onClick={onBack} type="button"><FileText size={15} />Lưu nháp</button><button className="quote-create-button" onClick={() => setShowDetail(true)} type="button"><SendIcon />Tạo báo giá &amp; xem chi tiết <ChevronRight size={15} /></button></footer>
      </section>
      <aside className="quote-create-summary"><header><div><Sparkles size={16} />Tổng quan báo giá</div><span>✦ Dự thảo</span></header><div className="quote-summary-vehicle"><div className="quote-summary-car"><CarFront size={74} /></div><h2>{selectedVehicle}</h2><p>🔴 Soul Red Crystal</p></div><div className="quote-summary-lines"><Line label="Giá xe (niêm yết)" value="749.000.000 đ" /><Line label="Phụ kiện & dịch vụ" value={`${(12500000 + accessoryTotal).toLocaleString('vi-VN')} đ`} /><Line label="Khuyến mãi" value="- 20.000.000 đ" /><Line label="Bảo hiểm" value="12.000.000 đ" /><Line label="Phí trước bạ (ước tính)" value="74.900.000 đ" /><Line label="Đăng ký & khác" value="15.000.000 đ" /></div><div className="quote-summary-total"><span>Tổng giá trị</span><strong>{total.toLocaleString('vi-VN')} đ</strong></div><div className="quote-summary-deposit"><small>🪙 Khách cần thanh toán (dự kiến)</small><strong>323.400.000 đ</strong><span>Đặt cọc tối thiểu: 50.000.000 đ</span></div><div className="quote-summary-note"><strong>💡 Lưu ý</strong><span>Giá và ưu đãi có thể thay đổi theo chính sách của đại lý và hãng xe.</span></div></aside>
    </div>
  </main>;
}

function CreatedQuoteDetail({ accessoryTotal, selectedVehicle, total }: { accessoryTotal: number; selectedVehicle: string; total: number }) {
  return <main className="quote-created-detail">
    <section className="quote-created-detail__status"><div><span className="quote-created-detail__badge">● Chờ duyệt</span><h2>QT-2025-029</h2><p>Tạo ngày: 13/11/2026 <i /> Hạn báo giá: 20/11/2026</p></div></section>
    <div className="quote-created-detail__main">
        <section className="quote-created-detail__card"><header><b>1</b><h3>Thông tin khách hàng</h3></header><div className="quote-created-detail__customer"><div className="quote-create-avatar">TN</div><div><strong>Trần Thị Bích Ngọc</strong><span>☎ 0909 123 456</span><span>✉ ngoc.tran@email.com</span><span>⌖ 123 Nguyễn Văn Cừ, P. An Bình, TP. Biên Hòa</span></div><em>Khách hàng thân thiết</em></div></section>
        <section className="quote-created-detail__card"><header><b>2</b><h3>Thông tin xe và cấu hình</h3></header><div className="quote-created-detail__vehicle"><div className="quote-created-detail__car"><CarFront size={62} /></div><div><strong>{selectedVehicle} Premium</strong><span>🔴 Soul Red Crystal</span><span>▣ Phiên bản: Premium</span><span>▣ Năm sản xuất: 2025</span></div><div><strong>Phụ kiện &amp; Dịch vụ</strong><span>● Phim cách nhiệt <b>8.000.000 đ</b></span><span>● Camera hành trình <b>4.500.000 đ</b></span><span>● Thảm sàn cao cấp <b>2.000.000 đ</b></span></div></div></section>
        <section className="quote-created-detail__card"><header><b>3</b><h3>Tổng kết giá</h3></header><div className="quote-created-detail__lines"><Line label="Giá xe (theo chính sách đại lý)" value="749.000.000 đ" /><Line label="Phụ kiện & dịch vụ" value={`${(12500000 + accessoryTotal).toLocaleString('vi-VN')} đ`} /><Line label="Khuyến mại" value="- 20.000.000 đ" /><Line label="Phí trước bạ (ước tính)" value="74.900.000 đ" /></div><div className="quote-created-detail__total"><strong>Tổng giá trị báo giá</strong><b>{total.toLocaleString('vi-VN')} đ</b></div></section>
    </div>
  </main>;
}

function PhoneInline() { return <span className="quote-inline-phone">☎</span>; }
function SendIcon() { return <span className="quote-send-icon">➤</span>; }
