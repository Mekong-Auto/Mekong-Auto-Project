import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CircleAlert,
  FileSearch,
  Info,
  Receipt,
  Scale,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import './sales-financial-pages.css';

const registrationMetrics = [
  { icon: Receipt, label: 'Phí dự kiến', detail: 'Tách khỏi phí đã thu' },
  { icon: ArrowDownToLine, label: 'Finance xác nhận đã thu', detail: 'Chưa có dữ liệu giao dịch' },
  { icon: ArrowUpFromLine, label: 'Chi phí đăng ký thực tế', detail: 'Chưa có API chi hộ' },
  { icon: Scale, label: 'Chênh lệch đối soát', detail: 'Chưa có dữ liệu đối soát' },
];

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
        <span className="sales-financial-api-status"><CircleAlert size={15} />BLOCKED · CHƯA CÓ API</span>
      </header>

      <section className="sales-financial-notice sales-registration-notice" role="status">
        <Info aria-hidden="true" size={18} />
        <div>
          <strong>Thu hộ – chi hộ không phải doanh thu bán xe</strong>
          <p>Phí dự kiến, tiền Finance xác nhận đã thu và chi phí đăng ký thực tế phải được theo dõi riêng. Trang chưa ghi nhận giao dịch hoặc xác nhận hoàn/thu bổ sung.</p>
        </div>
      </section>

      <section aria-label="Tổng quan thu chi đăng ký" className="sales-financial-metrics">
        {registrationMetrics.map(({ icon: Icon, label, detail }) => (
          <article className="sales-financial-metric" key={label}>
            <span className="sales-financial-metric__icon"><Icon aria-hidden="true" size={18} /></span>
            <div><small>{label}</small><strong>—</strong><span>{detail}</span></div>
          </article>
        ))}
      </section>

      <section className="sales-financial-panel">
        <header className="sales-financial-panel__heading">
          <div><h2>Sổ theo dõi khoản thu – chi</h2><p>Chưa có API Finance để đồng bộ giao dịch thu, chứng từ chi và trạng thái đối soát.</p></div>
          <Link className="sales-financial-link" to="/staff/sales/deposits">Đặt cọc & thanh toán <Receipt size={15} /></Link>
        </header>
        <div className="sales-registration-legend">
          <article><span className="sales-registration-legend__icon is-collection"><ArrowDownToLine size={17} /></span><div><strong>Thu hộ</strong><p>REGISTRATION_FEE / PLATE_FEE là payment purpose có trong Finance SQL; mapping API vẫn cần xác nhận.</p></div></article>
          <article><span className="sales-registration-legend__icon is-disbursement"><ArrowUpFromLine size={17} /></span><div><strong>Chi hộ</strong><p>Chưa thấy API hoặc cấu trúc dữ liệu chi hộ/chứng từ chi trong contract hiện có.</p></div></article>
          <article><span className="sales-registration-legend__icon is-reconciliation"><Scale size={17} /></span><div><strong>Đối soát</strong><p>Số dư hoàn lại hoặc thu bổ sung chỉ hiển thị khi Finance cung cấp dữ liệu xác nhận.</p></div></article>
        </div>
        <div className="sales-financial-table-wrap">
          <table className="sales-financial-table sales-registration-table">
            <thead><tr>{registrationColumns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
            <tbody><tr><td className="sales-financial-table__empty" colSpan={registrationColumns.length}>
              <div><FileSearch aria-hidden="true" size={24} /><strong>Chưa có hồ sơ thu hộ – chi hộ</strong><span>Không có dữ liệu demo hoặc giao dịch thật trên trang này.</span></div>
            </td></tr></tbody>
          </table>
        </div>
        <p className="sales-financial-privacy-note"><Info aria-hidden="true" size={15} />Không xác nhận khoản thu/chi, hoàn tiền hoặc tính chênh lệch cho đến khi có API và quyền phù hợp.</p>
      </section>
    </main>
  );
}
