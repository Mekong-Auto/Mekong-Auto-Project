import {
  ArrowUpRight,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { financingDemoRecords } from '../../features/sales/mocks/financial-demo';
import './sales-financial-pages.css';

const money = (amount: number) => `${amount.toLocaleString('vi-VN')} đ`;

const financingStatusLabels = {
  approved: 'Đã duyệt',
  review: 'Đang thẩm định',
  supplement: 'Cần bổ sung',
};

export function FinancingPage() {
  return (
    <main className="sales-financial-page sales-financing-page">
      <header className="sales-financial-heading">
        <div>
          <p className="sales-financial-eyebrow">SALES / FINANCING</p>
          <h1>Hồ sơ trả góp</h1>
          <p>Theo dõi hồ sơ vay gắn với khách hàng và hợp đồng mua xe.</p>
        </div>
        <small className="sales-data-source">Dữ liệu mẫu</small>
      </header>

      <section className="sales-financial-panel">
        <header className="sales-financial-panel__heading">
          <div>
            <h2>Danh sách hồ sơ vay</h2>
            <p>Dữ liệu minh họa, chưa đồng bộ với ngân hàng hoặc Backend.</p>
          </div>
          <Link className="sales-financial-link" to="/staff/sales/contracts">Xem hợp đồng <ArrowUpRight size={15} /></Link>
        </header>
        <div className="sales-financial-table-wrap">
          <table className="sales-financial-table">
            <thead>
              <tr><th>Khách hàng</th><th>Hợp đồng</th><th>Ngân hàng</th><th>Khoản vay</th><th>Hồ sơ</th><th>Trạng thái</th></tr>
            </thead>
            <tbody>
              {financingDemoRecords.map((record) => (
                <tr key={record.id}>
                  <td><strong>{record.customer}</strong><small>{record.vehicle}</small></td>
                  <td>{record.contract}</td>
                  <td>{record.bank}</td>
                  <td><strong>{money(record.loanAmount)}</strong><small>{record.termMonths} tháng</small></td>
                  <td>{record.documentsReceived}/{record.documentsRequired} giấy tờ</td>
                  <td><span className={`sales-financial-status is-${record.status}`}>{financingStatusLabels[record.status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

    </main>
  );
}
