import { Receipt } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  getRegistrationFeeDifference,
  registrationFeeDemoRecords,
} from '../../features/sales/mocks/financial-demo';
import './sales-financial-pages.css';

const money = (amount: number) => `${amount.toLocaleString('vi-VN')} đ`;

const registrationColumns = [
  'Khách hàng / hợp đồng',
  'VIN',
  'Phí dự kiến',
  'Finance xác nhận thu',
  'Chi thực tế',
  'Chênh lệch',
  'Đối soát',
];

const registrationStatusLabels = {
  reconciled: 'Đã đối soát',
  refund: 'Chờ hoàn khách',
  waiting: 'Chưa phát sinh',
};

export function RegistrationFeesPage() {
  return (
    <main className="sales-financial-page sales-registration-page">
      <header className="sales-financial-heading">
        <div>
          <p className="sales-financial-eyebrow">SALES / REGISTRATION SERVICE</p>
          <h1>Thu hộ – chi hộ đăng ký</h1>
          <p>Theo dõi phí đăng ký xe khách sử dụng dịch vụ đại lý thực hiện hộ.</p>
        </div>
        <small className="sales-data-source">Dữ liệu mẫu</small>
      </header>

      <section className="sales-financial-panel">
        <header className="sales-financial-panel__heading">
          <div>
            <h2>Sổ theo dõi khoản thu – chi</h2>
            <p>Khoản thu hộ và chi hộ được theo dõi riêng, không tính là doanh thu.</p>
          </div>
          <Link className="sales-financial-link" to="/staff/sales/deposits">Đặt cọc & thanh toán <Receipt size={15} /></Link>
        </header>
        <div className="sales-financial-table-wrap">
          <table className="sales-financial-table sales-registration-table">
            <thead><tr>{registrationColumns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
            <tbody>
              {registrationFeeDemoRecords.map((record) => {
                const difference = getRegistrationFeeDifference(record);
                return (
                  <tr key={record.id}>
                    <td><strong>{record.customer}</strong><small>{record.contract}</small></td>
                    <td>{record.vin}</td>
                    <td>{money(record.estimatedAmount)}</td>
                    <td>{money(record.financeConfirmedAmount)}</td>
                    <td>{money(record.actualExpenseAmount)}</td>
                    <td className={difference > 0 ? 'is-refund-due' : undefined}>{money(difference)}</td>
                    <td><span className={`sales-financial-status is-${record.status}`}>{registrationStatusLabels[record.status]}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
