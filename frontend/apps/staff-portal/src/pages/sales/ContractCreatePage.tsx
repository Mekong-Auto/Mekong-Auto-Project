import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CalendarDays, Check, CheckCircle2, FileCheck2, Save, UserRound } from 'lucide-react';
import './contract-create-page.css';

export function ContractCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const quote = searchParams.get('quote') ?? 'QT-2026-028';
  const customer = searchParams.get('customer') ?? 'Nguyễn Văn A';
  const vehicle = searchParams.get('vehicle') ?? 'Mazda CX-5';
  const total = searchParams.get('total') ?? '904.000.000 đ';
  const [notice, setNotice] = useState('');
  const [saved, setSaved] = useState(false);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 2600);
  };

  const saveDraft = () => {
    setSaved(true);
    showNotice('Chỉ đổi trạng thái demo trong giao diện; chưa lưu dữ liệu hoặc gửi Backend.');
  };

  return <main className="contract-create-page">
    {notice && <div className="contract-toast"><CheckCircle2 size={16} />{notice}</div>}
    <header className="contract-create-heading">
      <button className="contract-back-link" onClick={() => navigate('/staff/sales/contracts')} type="button"><ArrowLeft size={16} />Quay lại Hợp đồng</button>
      <div className="contract-create-title"><div><p>SALES / CONTRACTS / NEW · DEMO ONLY</p><h1><span><FileCheck2 size={22} /></span>Tạo hợp đồng mới</h1><small>Dữ liệu mẫu từ báo giá <b>{quote}</b> · Chưa tích hợp API tạo hợp đồng</small></div><b className="contract-draft-badge">{saved ? 'Bản nháp demo · Chưa lưu Backend' : 'Bản nháp mới · DEMO'}</b></div>
    </header>
    <div className="contract-create-layout">
      <section className="contract-create-main">
        <div className="contract-create-card">
          <div className="contract-create-card-heading"><div><h2>Thông tin hợp đồng</h2><small>Nhập và kiểm tra toàn bộ thông tin trước khi lưu bản nháp hoặc gửi duyệt.</small></div><span><FileCheck2 size={20} /></span></div>
          <GeneralForm quote={quote} />
          <PartiesForm customer={customer} />
          <VehicleForm total={total} vehicle={vehicle} />
          <PaymentTermsForm />
        </div>
        <div className="contract-create-warning"><AlertTriangle size={17} /><div><strong>Chưa có API tạo/lưu/gửi duyệt hợp đồng</strong><p>Thao tác lưu chỉ đổi nhãn demo trong giao diện. Không có dữ liệu nào được ghi hoặc gửi đến Backend.</p></div></div>
        <footer className="contract-create-actions"><button className="contract-button contract-button--secondary" onClick={() => navigate('/staff/sales/contracts')} type="button"><ArrowLeft size={15} />Hủy tạo</button><button className="contract-button contract-button--secondary" onClick={saveDraft} type="button"><Save size={15} />Lưu demo trong giao diện</button><button className="contract-button contract-button--primary" disabled type="button"><Check size={15} />Gửi duyệt chưa khả dụng</button></footer>
      </section>
    </div>
  </main>;
}

function GeneralForm({ quote }: { quote: string }) {
  return <div className="contract-create-fields"><Field label="Loại hợp đồng" value="Hợp đồng mua bán xe" /><Field label="Mã hợp đồng" value="Tự động sinh khi lưu" locked /><Field label="Báo giá liên kết" value={quote} locked /><Field label="Ngày tạo" value="13/11/2026" locked /><Field label="Ngày ký dự kiến" value="15/11/2026" type="date" /><Field label="Ngày hiệu lực" value="Chưa xác định" /><Field label="Nhân viên phụ trách" value="Nguyễn Thị Mai" /><Field label="Ghi chú nội bộ" value="Khách hàng ưu tiên giao xe trong tháng." wide /></div>;
}

function PartiesForm({ customer }: { customer: string }) {
  const [customerType, setCustomerType] = useState<'personal' | 'business'>('personal');
  return <div className="contract-create-form-sections"><section className="contract-create-section"><header><h3><UserRound size={17} />Bên mua</h3><button disabled title="Chưa có API CRM" type="button">CRM chưa kết nối</button></header><div className="contract-buyer-type"><button className={customerType === 'personal' ? 'is-selected' : ''} onClick={() => setCustomerType('personal')} type="button"><UserRound size={14} />Cá nhân</button><button className={customerType === 'business' ? 'is-selected' : ''} onClick={() => setCustomerType('business')} type="button"><FileCheck2 size={14} />Doanh nghiệp</button></div><div className="contract-create-fields"><Field label={customerType === 'personal' ? 'Họ và tên khách hàng' : 'Tên pháp nhân'} value={customerType === 'personal' ? customer : 'Công ty TNHH ABC'} /><Field label={customerType === 'personal' ? 'Số CCCD / CMND' : 'Mã số thuế'} value={customerType === 'personal' ? '079203001234' : '0312345678'} /><Field label="Ngày cấp" value="08/05/2021" type="date" /><Field label="Nơi cấp" value="Cục Cảnh sát QLHC về trật tự xã hội" /><Field label="Số điện thoại liên hệ" value="0903 123 456" /><Field label="Email nhận bản điện tử" value="nguyenvana@email.com" type="email" /><Field label="Địa chỉ hộ khẩu thường trú" value="12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh" wide />{customerType === 'business' && <><Field label="Người đại diện pháp luật" value="Nguyễn Văn A" /><Field label="Chức vụ" value="Giám đốc" /></>}</div></section><FormSection title="Bên bán" icon={<UserRound size={17} />} action="Đã cấu hình"><Field label="Tên pháp nhân" value="Công ty TNHH Mekong Auto" locked /><Field label="Mã số thuế" value="0312345678" locked /><Field label="Người đại diện" value="Trần Minh Đức" locked /><Field label="Chức vụ" value="Tổng giám đốc" locked /></FormSection><div className="contract-create-warning"><AlertTriangle size={16} />Dữ liệu bên mua chưa được xác minh với CRM; chỉ là dữ liệu mẫu.</div></div>;
}

function VehicleForm({ total, vehicle }: { total: string; vehicle: string }) {
  const [model, setModel] = useState(vehicle);
  const [version, setVersion] = useState('2.0 Premium');
  const [color, setColor] = useState('Đỏ Soul Red Crystal');
  return <div className="contract-create-form-sections"><FormSection title="Thông tin xe" icon={<FileCheck2 size={17} />} action="Đồng bộ báo giá"><SelectField label="Dòng xe" value={model} onChange={setModel} options={['Mazda CX-5', 'Mazda CX-30', 'Mazda 3', 'Mazda 6']} /><SelectField label="Phiên bản" value={version} onChange={setVersion} options={model === 'Mazda CX-5' ? ['2.0 Premium', '2.0 Luxury', '2.0 Deluxe'] : ['Premium', 'Luxury', 'Deluxe']} /><SelectField label="Màu ngoại thất" value={color} onChange={setColor} options={['Đỏ Soul Red Crystal', 'Trắng Snowflake White', 'Đen Jet Black', 'Xám Machine Grey']} /><SelectField label="Màu nội thất" value="Đen" onChange={() => undefined} options={['Đen', 'Nâu']}/><Field label="Số khung / VIN" value="Chưa xác định VIN" warning /><Field label="Số động cơ" value="Chưa xác định" warning /></FormSection><FormSection title="Giá trị hợp đồng" icon={<Save size={17} />} action="Lấy từ báo giá"><Price label="Giá xe" value="899.000.000 đ" /><Price label="Phụ kiện và dịch vụ" value="25.000.000 đ" /><Price label="Khuyến mãi / chiết khấu" value="-20.000.000 đ" /><Price label="Tổng giá trị hợp đồng" value={total} total /></FormSection><DeliverySection /><div className="contract-create-warning"><AlertTriangle size={17} /><div><strong>Chưa có số khung / VIN</strong><p>Có thể lưu bản nháp và bổ sung số khung sau khi kho xe phân bổ. Không thể phát hành để ký khi chưa hoàn tất kiểm tra.</p></div></div></div>;
}

function PaymentTermsForm() {
  return <FormSection title="Đặt cọc & lịch thanh toán" icon={<Save size={17} />} action="Theo chính sách đại lý">
    <Field label="Số tiền đặt cọc tối thiểu" value="50.000.000 đ" />
    <Field label="Phương thức thanh toán" value="Chuyển khoản ngân hàng" />
    <Field label="Đợt thanh toán còn lại" value="Thanh toán phần còn lại trước khi nhận xe" wide />
    <Field label="Hạn hoàn tất thanh toán" value="Trước ngày bàn giao xe" />
    <Field label="Điều kiện xác nhận" value="Finance/Kế toán xác nhận đủ tiền" wide />
  </FormSection>;
}

function DeliverySection() {
  return <FormSection title="Thời gian giao & quà tặng kèm" icon={<CalendarDays size={17} />} action="Cấu hình giao xe"><Field label="Ngày dự kiến bàn giao" value="25/11/2026" type="date" /><Field label="Địa điểm bàn giao" value="Showroom Mekong Auto - Quận 1" /><Field label="Ghi chú giao xe" value="Tặng phim cách nhiệt, thảm sàn 3D và bảo hiểm thân vỏ 12 tháng." wide /></FormSection>;
}


function FormSection({ title, icon, action, children }: { title: string; icon: React.ReactNode; action: string; children: React.ReactNode }) {
  return <section className="contract-create-section"><header><h3>{icon}{title}</h3><button disabled title="Chưa tích hợp API" type="button">{action}</button></header><div className="contract-create-fields">{children}</div></section>;
}

function Field({ label, value, locked, wide, warning, type = 'text' }: { label: string; value: string; locked?: boolean; wide?: boolean; warning?: boolean; type?: string }) {
  return <label className={`contract-create-field${wide ? ' is-wide' : ''}`}><span>{label}{warning && <AlertTriangle size={12} />}</span><input defaultValue={value} type={type} readOnly={locked} className={warning ? 'is-warning' : ''} />{locked && <small>Đồng bộ</small>}</label>;
}

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return <label className="contract-create-field"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select></label>;
}

function Price({ label, value, total }: { label: string; value: string; total?: boolean }) {
  return <div className={`contract-create-price${total ? ' is-total' : ''}`}><span>{label}</span><strong>{value}</strong></div>;
}
