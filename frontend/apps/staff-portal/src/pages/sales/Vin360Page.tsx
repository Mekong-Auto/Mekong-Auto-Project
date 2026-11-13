import { useState } from 'react';
import { Activity, CarFront, CheckCircle2, Copy, Gauge, History, Printer, QrCode, RotateCw, Search, Settings, ShieldCheck, Wrench } from 'lucide-react';
import './vin-pages.css';

const vehicle = {
  vin: 'JMZKF1234567',
  model: 'Toyota Camry 2.5HV',
  year: '2025',
  color: 'Trắng ngọc trai',
  owner: 'Nguyễn Minh Anh',
  status: 'Đang hoạt động',
  image: '/images/Toyota_Camry/Camry_25HV_2024/exterior/camry-2.jpg',
};

export function Vin360Page() {
  const [vin, setVin] = useState(vehicle.vin);
  const [searched, setSearched] = useState(vehicle.vin);

  const searchVin = () => setSearched(vin.trim() || vehicle.vin);
  const selectRecentVin = (recentVin: string) => {
    setVin(recentVin);
    setSearched(recentVin);
  };

  return <main className="vin-page vin360-page">
    <header className="vin360-header">
      <div className="vin360-header__title">
        <span className="vin360-header__icon"><CarFront size={20} /></span>
        <div><h1>VIN 360</h1><p>Tra cứu toàn diện lịch sử và thông tin vòng đời xe trong hệ thống</p></div>
        <span className="vin-readonly-badge"><ShieldCheck size={12} />Chỉ xem dữ liệu</span>
      </div>
      <div className="vin360-header__actions"><button type="button" onClick={searchVin}><RotateCw size={13} />Đồng bộ dữ liệu</button><button type="button" onClick={() => window.print()}><Printer size={13} />In báo cáo VIN</button></div>
    </header>

    <section className="vin360-search-panel">
      <div className="vin360-search-row"><label><strong>MÃ VIN:</strong><input aria-label="Nhập mã VIN" onChange={(event) => setVin(event.target.value)} value={vin} /><Copy size={13} /></label><button className="vin360-search-button" onClick={searchVin} type="button"><Search size={14} />Tra cứu ngay</button><button className="vin360-scan-button" onClick={() => selectRecentVin(vehicle.vin)} type="button"><QrCode size={13} />Quét mã</button></div>
      <div className="vin360-recent"><span>↻ Gần đây:</span><button onClick={() => selectRecentVin(vehicle.vin)} type="button">● JMZKF1234567 (Camry 2.5HV)</button><button onClick={() => selectRecentVin('RLM123987654')} type="button">RLM123987654 (CX-5 Premium)</button><button onClick={() => selectRecentVin('5YJ3E1EA8KF')} type="button">5YJ3E1EA8KF (VinFast VF8)</button></div>
    </section>

    <section className="vin360-vehicle-overview">
      <div className="vin360-vehicle-image"><span className="vin-status vin-status--approved"><i />Đang sở hữu</span><button type="button" onClick={() => selectRecentVin(vehicle.vin)}><RotateCw size={11} />Xoay 360°</button><img alt={vehicle.model} src={vehicle.image} /><small>Hình ảnh mô phỏng 3D chính xác theo cấu hình xe</small></div>
      <div className="vin360-vehicle-summary"><div className="vin360-vehicle-title"><div><h2>{vehicle.model}</h2><p>Số khung VIN: <b>{searched || vehicle.vin}</b> <Copy size={11} /></p></div><div className="vin360-health"><strong>97%</strong><span><b>Sức khỏe xe: Tốt</b><small>Bảo hành chính hãng còn hiệu lực</small></span></div></div><div className="vin360-facts"><Fact label="NĂM SẢN XUẤT" value={vehicle.year} /><Fact label="NGOẠI THẤT" value={vehicle.color} /><Fact label="CHỦ SỞ HỮU" value={vehicle.owner} /><Fact label="SỐ ODO HIỆN TẠI" value="12.450 km" /></div></div>
    </section>

    <section className="vin360-details">
      <nav className="vin360-tabs"><button className="is-active" type="button"><Activity size={12} />Thông tin xe</button><button type="button"><History size={12} />Lịch sử bán</button><button type="button"><ShieldCheck size={12} />Bảo hành</button><button type="button"><Wrench size={12} />Dịch vụ &amp; Bảo dưỡng</button><button type="button"><Settings size={12} />Phụ tùng &amp; Phụ kiện</button><button type="button"><Copy size={12} />Lịch sử sở hữu</button></nav>
      <div className="vin360-info-grid"><InfoBlock title="Thông số kỹ thuật động cơ & Vận hành" items={['Động cơ: 2.5L Hybrid (Xăng + Điện)', 'Công suất tối đa: 215 HP / 5.700 rpm', 'Hộp số: Tự động vô cấp e-CVT', 'Hệ dẫn động: Cầu trước (FWD)', 'Mức tiêu thụ nhiên liệu: 4.4L / 100km (Hỗn hợp)']} /><InfoBlock title="Tình trạng quản lý hiện tại" items={['Trạng thái xe: Đang hoạt động bình thường', 'Đại lý phụ trách hiện tại: Mekong Auto Quận 7 (TP.HCM)', 'Hạn đăng kiểm tiếp theo: 15/03/2027 (Còn 12 tháng)', 'Bảo hiểm vật chất: Bảo Việt (Hơn 20/01/2026)', 'Nhân viên quản lý hồ sơ: Nguyễn Văn Minh (Sales Exec)']} icon={<Activity size={14} />} /></div>
    </section>
  </main>;
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div><small>{label}</small><strong>{value}</strong></div>;
}

function InfoBlock({ title, items, icon }: { title: string; items: string[]; icon?: React.ReactNode }) {
  return <article className="vin360-info-block"><h3>{icon ?? <Gauge size={14} />}{title}</h3>{items.map((item, index) => {
    const [label, ...rest] = item.split(': ');
    return <p key={item}><span>{label}{rest.length ? ':' : ''}</span><b className={index === items.length - 1 ? 'is-highlight' : ''}>{rest.join(': ')}</b></p>;
  })}</article>;
}
