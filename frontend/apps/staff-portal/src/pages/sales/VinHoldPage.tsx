import { ArrowRight, CarFront } from 'lucide-react';
import { Link } from 'react-router-dom';
import './vin-hold-page.css';

export function VinHoldPage() {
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
        <small className="sales-data-source">Chưa tích hợp</small>
      </header>

      <section aria-label="Danh sách VIN Hold" className="vin-hold-card vin-hold-status-card">
        <header className="vin-hold-card__heading">
          <div>
            <span className="vin-hold-card__icon is-muted"><CarFront aria-hidden="true" size={18} /></span>
            <div><h2>Danh sách VIN Hold</h2></div>
          </div>
        </header>
        <div className="vin-hold-empty">
          <span><CarFront aria-hidden="true" size={22} /></span>
          <strong>Chưa có dữ liệu</strong>
        </div>
      </section>

      <p className="vin-hold-next-step">
        Quản lý khách hàng và Lead tại <Link to="/staff/sales/leads">Leads<ArrowRight aria-hidden="true" size={13} /></Link>
      </p>
    </main>
  );
}
