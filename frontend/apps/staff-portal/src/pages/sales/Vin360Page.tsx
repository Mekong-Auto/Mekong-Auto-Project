import { useState } from 'react';
import { Activity, CarFront, Copy, Gauge, Printer, QrCode, Search, ShieldCheck } from 'lucide-react';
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

  const searchVin = () => setSearched(vin.trim().toUpperCase());
  const selectRecentVin = (recentVin: string) => {
    setVin(recentVin);
    setSearched(recentVin);
  };
  const hasDemoVehicle = searched === vehicle.vin;

  return <main className="vin-page vin360-page">
    <header className="vin360-header">
      <div className="vin360-header__title">
        <span className="vin360-header__icon"><CarFront size={20} /></span>
        <div><h1>VIN 360</h1><p>Tra cứu toàn diện lịch sử và thông tin vòng đời xe trong hệ thống</p><small className="sales-data-source">Dữ liệu mẫu</small></div>
        <span className="vin-readonly-badge"><ShieldCheck size={12} />Chỉ xem dữ liệu</span>
      </div>
      <div className="vin360-header__actions"><button type="button" onClick={searchVin}><Search size={13} />Tra cứu VIN</button><button type="button" onClick={() => window.print()}><Printer size={13} />In báo cáo VIN</button></div>
    </header>

    <section className="vin360-search-panel">
      <div className="vin360-search-row"><label><strong>MÃ VIN:</strong><input aria-label="Nhập mã VIN" onChange={(event) => setVin(event.target.value)} value={vin} /><Copy size={13} /></label><button className="vin360-search-button" onClick={searchVin} type="button"><Search size={14} />Tra cứu ngay</button><button className="vin360-scan-button" onClick={() => selectRecentVin(vehicle.vin)} type="button"><QrCode size={13} />Điền VIN</button></div>
      <div className="vin360-recent"><span>Gần đây:</span><button onClick={() => selectRecentVin(vehicle.vin)} type="button">JMZKF1234567 · Camry 2.5HV</button></div>
    </section>

    {hasDemoVehicle ? <>
      <section className="vin360-vehicle-overview">
        <div className="vin360-vehicle-image"><img alt={vehicle.model} src={vehicle.image} /></div>
        <div className="vin360-vehicle-summary"><div className="vin360-vehicle-title"><div><h2>{vehicle.model}</h2><p>Số khung VIN: <b>{searched}</b> <Copy size={11} /></p></div><div className="vin360-health"><strong>97%</strong><span><b>Sức khỏe xe: Tốt</b><small>Bảo hành chính hãng còn hiệu lực</small></span></div></div><div className="vin360-facts"><Fact label="NĂM SẢN XUẤT" value={vehicle.year} /><Fact label="NGOẠI THẤT" value={vehicle.color} /><Fact label="CHỦ SỞ HỮU" value={vehicle.owner} /><Fact label="SỐ ODO HIỆN TẠI" value="12.450 km" /></div></div>
      </section>
      <section className="vin360-details">
        <div className="vin360-tabs"><span className="is-active"><Activity size={12} />Thông tin xe</span></div>
        <div className="vin360-info-grid"><InfoBlock title="Thông số kỹ thuật" items={['Động cơ: 2.5L Hybrid (Xăng + Điện)', 'Công suất tối đa: 215 HP / 5.700 rpm', 'Hộp số: Tự động vô cấp e-CVT', 'Hệ dẫn động: Cầu trước (FWD)', 'Mức tiêu thụ nhiên liệu: 4.4L / 100km (Hỗn hợp)']} /><InfoBlock title="Tình trạng quản lý hiện tại" items={['Trạng thái xe: Đang hoạt động bình thường', 'Đại lý phụ trách: Mekong Auto Quận 7 (TP.HCM)', 'Hạn đăng kiểm: 15/03/2027', 'Bảo hiểm vật chất: Bảo Việt', 'Nhân viên quản lý: Nguyễn Văn Minh']} icon={<Activity size={14} />} /></div>
      </section>
    </> : <section aria-live="polite" className="vin360-details vin360-empty-state">
      <h2>{searched ? 'Không tìm thấy VIN' : 'Nhập VIN để tra cứu'}</h2>
      <p>{searched ? 'Không có thông tin phù hợp.' : 'Nhập mã VIN hợp lệ rồi chọn “Tra cứu ngay”.'}</p>
    </section>}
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
