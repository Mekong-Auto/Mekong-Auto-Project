import {
  FileSearch,
  Receipt,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import './sales-financial-pages.css';

const registrationColumns = [
  'Khách hàng / hợp đồng',
  'VIN',
  'Phí dự kiến',
  'Finance xác nhận thu',
  'Chi thực tế',
  'Chênh lệch',
  'Đối soát',
];

export function RegistrationFeesPage() {
  return (
    <main className="sales-financial-page sales-registration-page">
      <header className="sales-financial-heading">
        <div>
          <p className="sales-financial-eyebrow">SALES / REGISTRATION SERVICE</p>
          <h1>Thu hộ – chi hộ đăng ký</h1>
          <p>Theo dõi phí đăng ký xe khách sử dụng dịch vụ đại lý thực hiện hộ.</p>
        </div>
        <small className="sales-data-source">Chưa tích hợp</small>
      </header>

      <section className="sales-financial-panel">
        <header className="sales-financial-panel__heading">
          <div><h2>Sổ theo dõi khoản thu – chi</h2></div>
          <Link className="sales-financial-link" to="/staff/sales/deposits">Đặt cọc & thanh toán <Receipt size={15} /></Link>
        </header>
        <div className="sales-financial-table-wrap">
          <table className="sales-financial-table sales-registration-table">
            <thead><tr>{registrationColumns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
            <tbody><tr><td className="sales-financial-table__empty" colSpan={registrationColumns.length}>
              <div><FileSearch aria-hidden="true" size={24} /><strong>Chưa có hồ sơ thu hộ – chi hộ</strong></div>
            </td></tr></tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
