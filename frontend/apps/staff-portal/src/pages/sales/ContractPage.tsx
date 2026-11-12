import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CarFront,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  History,
  Mail,
  Plus,
  Printer,
  Search,
  Save,
  Send,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import './contract-page.css';

type ContractTab = 'overview' | 'parties' | 'vehicle' | 'documents';

const contract = {
  code: 'HD-2026-001',
  quote: 'QT-2026-028',
  customer: 'Nguyễn Văn A',
  customerType: 'Cá nhân',
  idNumber: '079203001234',
  phone: '0903 123 456',
  email: 'nguyenvana@email.com',
  address: '12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
  vehicle: 'Mazda CX-5',
  version: '2.0 Premium',
  exterior: 'Đỏ Soul Red Crystal',
  interior: 'Đen',
  vin: 'Chưa xác định VIN',
  carPrice: '899.000.000 đ',
  accessories: '25.000.000 đ',
  discount: '-20.000.000 đ',
  total: '904.000.000 đ',
  deposit: '50.000.000 đ',
  remaining: '854.000.000 đ',
  owner: 'Nguyễn Thị Mai',
};

const activity = [
  ['Nguyễn Thị Mai', 'Tạo bản nháp hợp đồng', '12/11/2026 · 09:42'],
  ['Nguyễn Thị Mai', 'Đồng bộ thông tin từ báo giá QT-2026-028', '12/11/2026 · 09:43'],
  ['Hệ thống', 'Cập nhật trạng thái: Chờ duyệt', '12/11/2026 · 10:15'],
];

export function ContractPage() {
  const [tab, setTab] = useState<ContractTab>('overview');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isSendOpen, setIsSendOpen] = useState(false);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [notice, setNotice] = useState('');

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 2600);
  };

  if (!selectedCode) {
    return <ContractListScreen navigate={navigate} onSelect={setSelectedCode} />;
  }

  return (
    <main className="contract-page">
      {notice && <div className="contract-toast"><CheckCircle2 size={16} />{notice}</div>}
      <header className="contract-heading">
        <div>
          <button className="contract-back-link" onClick={() => setSelectedCode(null)} type="button">← Danh sách hợp đồng</button>
          <p>SALES / CONTRACTS / DETAIL</p>
          <h1><span><FileCheck2 size={22} /></span>Hợp đồng</h1>
          <small>Quản lý hợp đồng phát sinh từ báo giá <b>{contract.quote}</b></small>
        </div>
        <div className="contract-heading__actions">
          <button className="contract-button contract-button--secondary" onClick={() => setIsPreviewOpen(true)} type="button"><Eye size={15} />Xem bản hợp đồng</button>
          <button className="contract-button contract-button--secondary" onClick={() => setIsSendOpen(true)} type="button"><Send size={15} />Gửi khách hàng</button>
          <button className="contract-button contract-button--primary" onClick={() => navigate('/staff/sales/contracts/new')} type="button"><Plus size={16} />Tạo hợp đồng</button>
        </div>
      </header>

      <section className="contract-card contract-summary">
        <div><small>MÃ HỢP ĐỒNG</small><strong>{contract.code}</strong></div>
        <div><small>TRẠNG THÁI</small><b className="contract-badge contract-badge--warning">Chờ duyệt</b></div>
        <div><small>NGÀY TẠO</small><strong>12/11/2026</strong></div>
        <div><small>PHIÊN BẢN</small><strong>v1.0</strong></div>
        <button className="contract-icon-button" aria-label="Chỉnh sửa hợp đồng" onClick={() => setIsEditing((value) => !value)} type="button"><Edit3 size={16} /></button>
      </section>

      <nav className="contract-tabs" aria-label="Các nhóm thông tin hợp đồng">
        {([
          ['overview', 'Tổng quan'],
          ['parties', 'Thông tin các bên'],
          ['vehicle', 'Xe & giá trị'],
          ['documents', 'Tài liệu'],
        ] as Array<[ContractTab, string]>).map(([key, label]) => <button className={tab === key ? 'is-active' : ''} key={key} onClick={() => setTab(key)} type="button">{label}</button>)}
      </nav>

      <div className="contract-content contract-content--full">
        <section className="contract-main">
          {tab === 'overview' && <OverviewSection isEditing={isEditing} onNotice={showNotice} />}
          {tab === 'parties' && <PartiesSection isEditing={isEditing} />}
          {tab === 'vehicle' && <VehicleSection onNotice={showNotice} />}
          {tab === 'documents' && <DocumentsSection onNotice={showNotice} />}
          {tab === 'overview' && <ActivitySection />}
        </section>
      </div>
      {isPreviewOpen && <ContractPreview onClose={() => setIsPreviewOpen(false)} onNotice={showNotice} />}
      {isSendOpen && <SendContractModal onClose={() => setIsSendOpen(false)} onNotice={showNotice} />}
    </main>
  );
}

const contractRows = [
  { code: 'HD-2026-001', customer: 'Nguyễn Văn A', vehicle: 'Mazda CX-5 · 2.0 Premium', status: 'Chờ duyệt', date: '12/11/2026', value: '904.000.000 đ', quote: 'QT-2026-028', tone: 'warning' },
  { code: 'HD-2026-002', customer: 'Trần Thị B', vehicle: 'Mazda 3 · 1.5 Luxury', status: 'Đã ký', date: '10/11/2026', value: '735.000.000 đ', quote: 'QT-2026-026', tone: 'done' },
  { code: 'HD-2026-003', customer: 'Phạm Minh K', vehicle: 'Mazda CX-30 · Premium', status: 'Bản nháp', date: '08/11/2026', value: '849.000.000 đ', quote: 'QT-2026-024', tone: 'draft' },
];

function ContractListScreen({ navigate, onSelect }: { navigate: ReturnType<typeof useNavigate>; onSelect: (code: string) => void }) {
  const [query, setQuery] = useState('');
  const filtered = contractRows.filter((row) => `${row.code} ${row.customer} ${row.vehicle}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
  return <main className="contract-page contract-list-page">
    <header className="contract-heading"><div><p>SALES / CONTRACTS</p><h1><span><FileCheck2 size={22} /></span>Hợp đồng</h1><small>Danh sách hợp đồng được tạo từ các báo giá đã xác nhận.</small></div><button className="contract-button contract-button--primary" onClick={() => navigate('/staff/sales/contracts/new')} type="button"><Plus size={16} />Tạo hợp đồng</button></header>
    <section className="contract-list-metrics"><article><small>TỔNG HỢP ĐỒNG</small><strong>12</strong><span>+2 tháng này</span></article><article><small>ĐANG XỬ LÝ</small><strong>5</strong><span className="is-warning">Cần theo dõi</span></article><article><small>ĐÃ KÝ</small><strong>7</strong><span className="is-done">58% tổng số</span></article></section>
    <section className="contract-card contract-list-card"><header><div><h2>Danh sách hợp đồng</h2><small>{filtered.length} bản ghi hiển thị · Chọn một hợp đồng để xem chi tiết</small></div><label className="contract-list-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm mã, khách hàng, xe..." /></label></header><div className="contract-list-table-head"><span>Mã hợp đồng</span><span>Khách hàng</span><span>Xe</span><span>Trạng thái</span><span>Ngày tạo</span><span>Giá trị</span></div>{filtered.map((row) => <button className="contract-list-row" key={row.code} onClick={() => onSelect(row.code)} type="button"><strong>{row.code}<small>{row.quote}</small></strong><span><b>{row.customer}</b><small>Nguyễn Thị Mai</small></span><span>{row.vehicle}</span><b className={`contract-badge contract-badge--${row.tone}`}>{row.status}</b><time>{row.date}</time><strong>{row.value}</strong><i>›</i></button>)}</section>
  </main>;
}

function ContractPreview({ onClose, onNotice }: { onClose: () => void; onNotice: (message: string) => void }) {
  return <div className="contract-preview-backdrop"><section className="contract-preview-modal"><header className="contract-preview-toolbar"><div><p>XEM TRƯỚC VĂN BẢN</p><h2>Hợp đồng mua bán xe · {contract.code}</h2></div><div><button className="contract-button contract-button--secondary" onClick={() => window.print()} type="button"><Printer size={15} />In / Lưu PDF</button><button className="contract-icon-button" aria-label="Đóng bản xem trước" onClick={onClose} type="button"><X size={17} /></button></div></header><div className="contract-print-scroll"><article className="contract-print-sheet">
    <div className="contract-print-brand"><div className="contract-print-logo">M</div><div><strong>MEKONG AUTO</strong><small>ĐẠI LÝ Ô TÔ CHÍNH HÃNG</small></div><div className="contract-print-meta">Số: {contract.code}<br />Phiên bản: 1.0</div></div>
    <div className="contract-print-title"><h1>HỢP ĐỒNG MUA BÁN XE Ô TÔ</h1><p>Số: {contract.code} / HĐMB-MA</p></div>
    <p className="contract-print-centered">Căn cứ Bộ luật Dân sự và các quy định pháp luật hiện hành;<br />Căn cứ nhu cầu và sự thỏa thuận của các bên;</p>
    <p>Hôm nay, ngày <b>12</b> tháng <b>11</b> năm <b>2026</b>, tại <b>Công ty TNHH Mekong Auto</b>, chúng tôi gồm:</p>
    <h3>BÊN BÁN (BÊN A)</h3><div className="contract-print-grid"><span>Tên pháp nhân:</span><b>Công ty TNHH Mekong Auto</b><span>Mã số thuế:</span><b>0312345678</b><span>Đại diện:</span><b>Ông Trần Minh Đức · Tổng giám đốc</b><span>Địa chỉ:</span><b>268 Điện Biên Phủ, TP. Hồ Chí Minh</b></div>
    <h3>BÊN MUA (BÊN B)</h3><div className="contract-print-grid"><span>Họ và tên:</span><b>{contract.customer}</b><span>CCCD:</span><b>{contract.idNumber}</b><span>Điện thoại:</span><b>{contract.phone}</b><span>Email:</span><b>{contract.email}</b><span>Địa chỉ:</span><b>{contract.address}</b></div>
    <h3>ĐIỀU 1. ĐỐI TƯỢNG HỢP ĐỒNG</h3><p>Bên A đồng ý bán và Bên B đồng ý mua xe ô tô với thông tin như sau:</p><table><tbody><tr><td>Hãng / dòng xe</td><td><b>Mazda · {contract.vehicle}</b></td></tr><tr><td>Phiên bản</td><td>{contract.version}</td></tr><tr><td>Màu ngoại thất</td><td>{contract.exterior}</td></tr><tr><td>Số VIN</td><td>{contract.vin}</td></tr><tr><td>Phụ kiện đi kèm</td><td>Phim cách nhiệt, thảm sàn 3D</td></tr></tbody></table>
    <h3>ĐIỀU 2. GIÁ TRỊ VÀ THANH TOÁN</h3><table><tbody><tr><td>Giá xe</td><td>{contract.carPrice}</td></tr><tr><td>Phụ kiện và dịch vụ</td><td>{contract.accessories}</td></tr><tr><td>Khuyến mãi / chiết khấu</td><td>{contract.discount}</td></tr><tr className="contract-print-total"><td>TỔNG GIÁ TRỊ HỢP ĐỒNG</td><td>{contract.total}</td></tr><tr><td>Đã đặt cọc</td><td>{contract.deposit}</td></tr><tr><td>Còn phải thanh toán</td><td>{contract.remaining}</td></tr></tbody></table><p>Phương thức thanh toán: <b>Chuyển khoản ngân hàng</b>. Bên B thanh toán phần còn lại trước thời điểm nhận xe.</p>
    <h3>ĐIỀU 3. GIAO XE VÀ ĐĂNG KÝ</h3><p>Bên A thực hiện bàn giao xe sau khi Bên B hoàn tất nghĩa vụ thanh toán và cung cấp đầy đủ hồ sơ đăng ký theo quy định. Thời gian giao xe dự kiến được hai bên xác nhận bằng văn bản hoặc phụ lục.</p>
    <h3>ĐIỀU 4. CAM KẾT CHUNG</h3><p>Hai bên cam kết thông tin cung cấp là đúng sự thật, thực hiện đầy đủ nghĩa vụ và cùng phối hợp giải quyết các phát sinh theo quy định pháp luật. Hợp đồng có hiệu lực kể từ ngày được đại diện hợp pháp của hai bên ký.</p>
    <div className="contract-print-signatures"><div><b>ĐẠI DIỆN BÊN BÁN</b><small>(Ký, ghi rõ họ tên và đóng dấu)</small><span></span><strong>Trần Minh Đức</strong></div><div><b>ĐẠI DIỆN BÊN MUA</b><small>(Ký và ghi rõ họ tên)</small><span></span><strong>{contract.customer}</strong></div></div>
    <footer>Hợp đồng được lập thành 02 bản có giá trị pháp lý như nhau, mỗi bên giữ 01 bản.</footer>
  </article></div><footer className="contract-preview-footer"><span><FileCheck2 size={15} />Bản xem trước · Chưa phát hành để ký</span><button className="contract-button contract-button--primary" onClick={() => { onNotice('Đã mở hộp thoại in. Chọn Save as PDF để xuất file.'); window.print(); }} type="button"><Download size={15} />Xuất PDF</button></footer></section></div>;
}

function SendContractModal({ onClose, onNotice }: { onClose: () => void; onNotice: (message: string) => void }) {
  return <div className="contract-modal-backdrop"><section className="contract-send-modal"><header><div><p>GỬI HỢP ĐỒNG CHO KHÁCH HÀNG</p><h2>Gửi bản xem trước để xác nhận</h2></div><button aria-label="Đóng" onClick={onClose} type="button"><X size={18} /></button></header><div className="contract-send-body"><label>Người nhận<input defaultValue={contract.email} type="email" /></label><label>Tiêu đề<input defaultValue={`Hợp đồng mua bán xe ${contract.code} - Mekong Auto`} /></label><label>Lời nhắn<textarea defaultValue={`Kính gửi anh/chị ${contract.customer},\nMekong Auto gửi anh/chị bản hợp đồng mua bán xe để xem trước và xác nhận thông tin.\nTrân trọng.`} /></label><div className="contract-send-attachment"><FileText size={17} /><div><strong>{contract.code}.pdf</strong><small>Bản xem trước · Tự động đính kèm khi gửi</small></div></div><small className="contract-send-note"><AlertTriangle size={14} />Chỉ gửi bản xem trước. Hợp đồng chỉ có hiệu lực sau khi được duyệt và ký theo quy trình.</small></div><footer><button className="contract-button contract-button--secondary" onClick={onClose} type="button">Hủy</button><button className="contract-button contract-button--primary" onClick={() => { onNotice(`Đã gửi hợp đồng đến ${contract.email}`); onClose(); }} type="button"><Mail size={15} />Gửi email</button></footer></section></div>;
}

function OverviewSection({ isEditing, onNotice }: { isEditing: boolean; onNotice: (message: string) => void }) {
  return <div className="contract-sections">
    <InfoCard title="1. Thông tin chung" icon={<FileText size={17} />} action={isEditing ? 'Đang chỉnh sửa' : 'Chỉ xem'}>
      <Field label="Mã hợp đồng" value={contract.code} locked /><Field label="Loại hợp đồng" value="Hợp đồng mua bán xe" /><Field label="Ngày tạo" value="12/11/2026" locked /><Field label="Ngày ký dự kiến" value="15/11/2026" /><Field label="Nhân viên phụ trách" value={contract.owner} /><Field label="Báo giá liên kết" value={contract.quote} locked /><Field label="Ghi chú nội bộ" value="Khách hàng ưu tiên giao xe trong tháng." wide />
    </InfoCard>
    <InfoCard title="2. Điều khoản & lịch thanh toán" icon={<Save size={17} />} action="Liên kết đặt cọc">
      <Field label="Phương thức thanh toán" value="Chuyển khoản ngân hàng" /><Field label="Đã đặt cọc" value={contract.deposit} /><Field label="Còn phải thanh toán" value={contract.remaining} /><Field label="Hạn thanh toán" value="Trước ngày nhận xe" /><Field label="Điều kiện giao xe" value="Hoàn tất thanh toán và hồ sơ đăng ký" wide />
    </InfoCard>
    <div className="contract-warning"><AlertTriangle size={17} /><div><strong>Thông tin hợp đồng khác hồ sơ khách hàng?</strong><p>Thay đổi tại đây chỉ áp dụng cho hợp đồng và không ghi đè dữ liệu CRM.</p></div><button onClick={() => onNotice('Đã ghi nhận cập nhật riêng cho hợp đồng')} type="button">Xác nhận</button></div>
  </div>;
}

function PartiesSection({ isEditing }: { isEditing: boolean }) {
  return <div className="contract-sections">
    <InfoCard title="2. Bên mua" icon={<UserRound size={17} />} action="Lấy từ hồ sơ khách hàng">
      <Field label="Loại khách hàng" value={contract.customerType} /><Field label="Họ tên" value={contract.customer} /><Field label="CCCD" value={contract.idNumber} /><Field label="Điện thoại" value={contract.phone} /><Field label="Email" value={contract.email} /><Field label="Địa chỉ" value={contract.address} wide /><Field label="Trạng thái đối chiếu" value="Đã xác minh với CRM" status />
    </InfoCard>
    <InfoCard title="3. Bên bán" icon={<UserRound size={17} />} action="Cấu hình pháp nhân">
      <Field label="Tên pháp nhân" value="Công ty TNHH Mekong Auto" /><Field label="Mã số thuế" value="0312345678" /><Field label="Người đại diện" value="Trần Minh Đức" /><Field label="Chức vụ" value="Tổng giám đốc" /><Field label="Chi nhánh" value="Mekong Auto Quận 1" /><Field label="Địa chỉ" value="268 Điện Biên Phủ, TP. Hồ Chí Minh" wide />
    </InfoCard>
    {isEditing && <div className="contract-edit-note"><Edit3 size={15} />Bạn đang ở chế độ chỉnh sửa. Các trường từ pháp nhân vẫn được khóa theo quyền cấu hình.</div>}
  </div>;
}

function VehicleSection({ onNotice }: { onNotice: (message: string) => void }) {
  return <div className="contract-sections">
    <InfoCard title="4. Thông tin xe" icon={<CarFront size={17} />} action="Cập nhật từ báo giá">
      <Field label="Hãng xe" value="Mazda" /><Field label="Dòng xe" value={contract.vehicle} /><Field label="Phiên bản" value={contract.version} /><Field label="Màu ngoại thất" value={contract.exterior} /><Field label="Màu nội thất" value={contract.interior} /><Field label="Số VIN" value={contract.vin} warning /><Field label="Số động cơ" value="Chưa xác định" warning /><Field label="Phụ kiện đi kèm" value="Phim cách nhiệt, thảm sàn 3D" wide />
    </InfoCard>
    <InfoCard title="5. Giá trị hợp đồng" icon={<Save size={17} />} action="Lấy từ báo giá">
      <PriceRow label="Giá xe" value={contract.carPrice} /><PriceRow label="Phụ kiện và dịch vụ" value={contract.accessories} /><PriceRow label="Khuyến mãi / chiết khấu" value={contract.discount} /><PriceRow label="Thuế, phí và khoản thu khác" value="Chưa xác định" muted /><div className="contract-total"><span>Tổng giá trị hợp đồng</span><strong>{contract.total}</strong></div>
    </InfoCard>
    <div className="contract-warning"><AlertTriangle size={17} /><div><strong>Chưa phân bổ xe cụ thể</strong><p>VIN sẽ được cập nhật sau khi kho xe phân bổ. Không tự điền mã VIN giả.</p></div><button onClick={() => onNotice('Đã mở yêu cầu phân bổ VIN')} type="button">Yêu cầu phân bổ</button></div>
  </div>;
}

function DocumentsSection({ onNotice }: { onNotice: (message: string) => void }) {
  return <div className="contract-sections">
    <InfoCard title="6. Ký kết" icon={<FileCheck2 size={17} />} action="Cập nhật">
      <Field label="Hình thức ký" value="Ký trực tiếp" /><Field label="Người ký phía khách hàng" value={contract.customer} /><Field label="Người ký phía đại lý" value="Trần Minh Đức" /><Field label="Ngày gửi hợp đồng" value="Chưa gửi" /><Field label="Trạng thái chữ ký" value="Chưa phát hành" status />
    </InfoCard>
    <section className="contract-card contract-documents"><div className="contract-section-title"><div><h2>Tài liệu hợp đồng</h2><small>Lưu phiên bản, không ghi đè file đã phát hành</small></div><button className="contract-button contract-button--secondary" onClick={() => onNotice('Đã mở trình chọn tài liệu')} type="button"><Upload size={14} />Tải tài liệu</button></div><DocumentRow name="Mẫu hợp đồng mua bán xe.pdf" meta="Mẫu · v2.1 · 2.4 MB" /><DocumentRow name="CCCD_NguyenVanA.pdf" meta="Tài liệu pháp lý · 12/11/2026" /><div className="contract-empty-doc"><FileText size={22} /><span>Chưa có file hợp đồng đã ký</span><small>File sẽ xuất hiện sau khi hoàn tất quy trình ký.</small></div></section>
  </div>;
}

function ActivitySection() {
  return <section className="contract-card contract-activity"><div className="contract-section-title"><div><h2>7. Lịch sử hoạt động</h2><small>Dấu vết thay đổi của hợp đồng</small></div><History size={17} /></div>{activity.map(([person, action, date]) => <div className="contract-activity__row" key={`${person}-${date}`}><span><History size={14} /></span><div><strong>{action}</strong><small>{person} · {date}</small></div></div>)}</section>;
}

function InfoCard({ title, icon, action, children }: { title: string; icon: React.ReactNode; action: string; children: React.ReactNode }) {
  return <section className="contract-card contract-info-card"><div className="contract-section-title"><div><h2>{icon}{title}</h2><small>Thông tin được kiểm tra theo dữ liệu giao dịch</small></div><button type="button">{action}</button></div><div className="contract-fields">{children}</div></section>;
}

function Field({ label, value, locked, wide, warning, status }: { label: string; value: string; locked?: boolean; wide?: boolean; warning?: boolean; status?: boolean }) {
  return <div className={`contract-field${wide ? ' is-wide' : ''}`}><small>{label}</small><strong className={warning ? 'is-warning' : status ? 'is-status' : ''}>{value}</strong>{locked && <span className="contract-locked">Đồng bộ</span>}</div>;
}

function PriceRow({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return <div className="contract-price-row"><span>{label}</span><strong className={muted ? 'is-muted' : ''}>{value}</strong></div>;
}

function DocumentRow({ name, meta }: { name: string; meta: string }) {
  return <div className="contract-document-row"><span><FileText size={17} /></span><div><strong>{name}</strong><small>{meta}</small></div><button aria-label={`Xem ${name}`} type="button"><Eye size={15} /></button><button aria-label={`Tải ${name}`} type="button"><Download size={15} /></button></div>;
}
