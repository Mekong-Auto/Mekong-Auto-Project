import {
  ArrowUpRight,
  ClipboardList,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import './sales-financial-pages.css';

export function FinancingPage() {
  return (
    <main className="sales-financial-page sales-financing-page">
      <header className="sales-financial-heading">
        <div>
          <p className="sales-financial-eyebrow">SALES / FINANCING</p>
          <h1>Hồ sơ trả góp</h1>
          <p>Theo dõi hồ sơ vay gắn với khách hàng và hợp đồng mua xe.</p>
        </div>
        <small className="sales-data-source">Chưa tích hợp</small>
      </header>

      <section className="sales-financial-panel">
        <header className="sales-financial-panel__heading">
          <div><h2>Danh sách hồ sơ vay</h2></div>
          <Link className="sales-financial-link" to="/staff/sales/contracts">Xem hợp đồng <ArrowUpRight size={15} /></Link>
        </header>
        <div className="sales-financial-table-wrap">
          <table className="sales-financial-table">
            <thead>
              <tr><th>Khách hàng</th><th>Hợp đồng</th><th>Ngân hàng</th><th>Khoản vay</th><th>Hồ sơ</th><th>Trạng thái</th></tr>
            </thead>
            <tbody><tr><td className="sales-financial-table__empty" colSpan={6}>
              <div><ClipboardList aria-hidden="true" size={24} /><strong>Chưa có dữ liệu hồ sơ vay</strong></div>
            </td></tr></tbody>
          </table>
        </div>
      </section>

    </main>
  );
}
