import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  Mail,
  Plus,
  Printer,
  Search,
  Send,
  X,
} from 'lucide-react';
import './contract-page.css';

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


export function ContractPage() {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isSendOpen, setIsSendOpen] = useState(false);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const navigate = useNavigate();
  const [notice, setNotice] = useState('');

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 2600);
  };
  const selectContract = (code: string) => {
    setSelectedCode(code);
    setIsPreviewOpen(true);
  };

  if (!selectedCode) return <ContractListScreen navigate={navigate} onSelect={selectContract} />;

  return (
    <>
      <ContractListScreen navigate={navigate} onSelect={selectContract} />
      {notice && <div className="contract-toast"><CheckCircle2 size={16} />{notice}</div>}
      {isPreviewOpen && <ContractPreview code={selectedCode} onClose={() => { setIsPreviewOpen(false); setSelectedCode(null); }} onNotice={showNotice} onSend={() => { setIsPreviewOpen(false); setIsSendOpen(true); }} />}
      {isSendOpen && <SendContractModal onClose={() => setIsSendOpen(false)} />}
    </>
  );
}

const contractRows = [
  { code: 'HD-2026-001', customer: 'Nguyễn Văn A', vehicle: 'Mazda CX-5 · 2.0 Premium', status: 'Chờ duyệt', date: '12/11/2026', value: '904.000.000 đ', quote: 'QT-2026-028', tone: 'warning' },
  { code: 'HD-2026-002', customer: 'Trần Thị B', vehicle: 'Mazda 3 · 1.5 Luxury', status: 'Đã ký', date: '10/11/2026', value: '735.000.000 đ', quote: 'QT-2026-026', tone: 'done' },
  { code: 'HD-2026-003', customer: 'Phạm Minh K', vehicle: 'Mazda CX-30 · Premium', status: 'Bản nháp', date: '08/11/2026', value: '849.000.000 đ', quote: 'QT-2026-024', tone: 'draft' },
  { code: 'HD-2026-004', customer: 'Hoàng Văn E', vehicle: 'Mazda BT-50 · 3.0 Premium', status: 'Đã ký', date: '06/11/2026', value: '849.000.000 đ', quote: 'QT-2025-024', tone: 'done' },
  { code: 'HD-2026-005', customer: 'Đỗ Minh K', vehicle: 'Mazda CX-30 · 2.0 Premium', status: 'Chờ duyệt', date: '05/11/2026', value: '789.000.000 đ', quote: 'QT-2025-023', tone: 'warning' },
  { code: 'HD-2026-006', customer: 'Nguyễn Thu H', vehicle: 'Mazda CX-5 · 2.0 Luxury', status: 'Đã ký', date: '04/11/2026', value: '949.000.000 đ', quote: 'QT-2025-022', tone: 'done' },
  { code: 'HD-2026-007', customer: 'Võ Quốc T', vehicle: 'Mazda 6 · 2.0 Premium', status: 'Bản nháp', date: '03/11/2026', value: '899.000.000 đ', quote: 'QT-2025-021', tone: 'draft' },
  { code: 'HD-2026-008', customer: 'Phan Ngọc L', vehicle: 'Mazda CX-8 · 2.5 Signature', status: 'Đã ký', date: '02/11/2026', value: '1.149.000.000 đ', quote: 'QT-2025-020', tone: 'done' },
];

function ContractListScreen({ navigate, onSelect }: { navigate: ReturnType<typeof useNavigate>; onSelect: (code: string) => void }) {
  const [query, setQuery] = useState('');
  const filtered = contractRows.filter((row) => `${row.code} ${row.customer} ${row.vehicle}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
  return <main className="contract-page contract-list-page">
    <header className="contract-heading"><div><p>SALES / CONTRACTS</p><h1><span><FileCheck2 size={22} /></span>Hợp đồng</h1><small role="note">DEMO ONLY · Hồ sơ và số liệu mẫu; chưa kết nối API hợp đồng.</small></div><button className="contract-button contract-button--primary" onClick={() => navigate('/staff/sales/contracts/new')} type="button"><Plus size={16} />Tạo hợp đồng DEMO</button></header>
    <section className="contract-list-metrics"><article><small>TỔNG HỢP ĐỒNG</small><strong>12</strong><span>+2 tháng này</span></article><article><small>ĐANG XỬ LÝ</small><strong>5</strong><span className="is-warning">Cần theo dõi</span></article><article><small>ĐÃ KÝ</small><strong>7</strong><span className="is-done">58% tổng số</span></article></section>
    <section className="contract-card contract-list-card"><header><div><h2>Danh sách hợp đồng</h2><small>{filtered.length} bản ghi hiển thị · Chọn một hợp đồng để xem chi tiết</small></div><label className="contract-list-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm mã, khách hàng, xe..." /></label></header><div className="contract-list-table-head"><span>Mã hợp đồng</span><span>Khách hàng</span><span>Xe</span><span>Trạng thái</span><span>Ngày tạo</span><span>Giá trị</span></div>{filtered.map((row) => <button className="contract-list-row" key={row.code} onClick={() => onSelect(row.code)} type="button"><strong>{row.code}<small>{row.quote}</small></strong><span><b>{row.customer}</b><small>Nguyễn Thị Mai</small></span><span>{row.vehicle}</span><b className={`contract-badge contract-badge--${row.tone}`}>{row.status}</b><time>{row.date}</time><strong>{row.value}</strong><i>›</i></button>)}</section>
  </main>;
}

function ContractPreview({ code, onClose, onNotice, onSend }: { code: string; onClose: () => void; onNotice: (message: string) => void; onSend: () => void }) {
  if (code !== contract.code) {
    return (
      <div className="contract-preview-backdrop">
        <section aria-labelledby="contract-preview-title" aria-modal="true" className="contract-preview-modal" role="dialog">
          <header className="contract-preview-toolbar">
            <div><p>DEMO ONLY</p><h2 id="contract-preview-title">Chưa có nội dung mẫu cho {code}</h2></div>
            <button aria-label="Đóng bản xem trước" className="contract-icon-button" onClick={onClose} type="button"><X size={17} /></button>
          </header>
          <p>Không hiển thị chi tiết của hợp đồng mẫu khác để tránh nhầm thông tin khách hàng, xe hoặc giá trị.</p>
        </section>
      </div>
    );
  }

  return <div className="contract-preview-backdrop"><section className="contract-preview-modal"><header className="contract-preview-toolbar"><div><p>CHI TIẾT HỢP ĐỒNG · KHỔ A4</p><h2>Hợp đồng mua bán xe · {code}</h2></div><div><button className="contract-button contract-button--secondary" onClick={() => window.print()} type="button"><Printer size={15} />In hợp đồng</button><button className="contract-button contract-button--secondary" onClick={() => { onNotice('Đã mở hộp thoại tải PDF. Chọn Save as PDF để lưu file.'); window.print(); }} type="button"><Download size={15} />Tải PDF</button><button className="contract-button contract-button--primary" onClick={onSend} type="button"><Send size={15} />Gửi khách hàng</button><button className="contract-icon-button" aria-label="Đóng bản xem trước" onClick={onClose} type="button"><X size={17} /></button></div></header><div className="contract-print-scroll"><article className="contract-print-sheet">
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

function SendContractModal({ onClose }: { onClose: () => void }) {
  return <div className="contract-modal-backdrop"><section className="contract-send-modal"><header><div><p>DEMO ONLY · CHƯA TÍCH HỢP API GỬI EMAIL</p><h2>Gửi bản xem trước để xác nhận</h2></div><button aria-label="Đóng" onClick={onClose} type="button"><X size={18} /></button></header><div className="contract-send-body"><label>Người nhận<input defaultValue={contract.email} type="email" /></label><label>Tiêu đề<input defaultValue={`Hợp đồng mua bán xe ${contract.code} - Mekong Auto`} /></label><label>Lời nhắn<textarea defaultValue={`Kính gửi anh/chị ${contract.customer},\nMekong Auto gửi anh/chị bản hợp đồng mua bán xe để xem trước và xác nhận thông tin.\nTrân trọng.`} /></label><div className="contract-send-attachment"><FileText size={17} /><div><strong>{contract.code}.pdf</strong><small>Bản xem trước · Không được gửi đi</small></div></div><small className="contract-send-note"><AlertTriangle size={14} />Không có API gửi email; thao tác gửi thật bị khóa. Nội dung bên trên chỉ là dữ liệu mẫu.</small></div><footer><button className="contract-button contract-button--secondary" onClick={onClose} type="button">Đóng</button><button className="contract-button contract-button--primary" disabled type="button"><Mail size={15} />Chưa khả dụng</button></footer></section></div>;
}
