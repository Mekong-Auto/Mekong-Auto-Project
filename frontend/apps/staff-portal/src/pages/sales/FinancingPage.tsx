import {
  ArrowUpRight,
  Banknote,
  CircleAlert,
  ClipboardList,
  FileCheck2,
  Landmark,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import './sales-financial-pages.css';

const financingMetrics = [
  { icon: ClipboardList, label: 'Hồ sơ theo dõi', detail: 'Chờ dữ liệu từ API' },
  { icon: Landmark, label: 'Đơn vị tài trợ', detail: 'Chờ dữ liệu từ API' },
  { icon: Banknote, label: 'Giá trị đề nghị vay', detail: 'Chờ dữ liệu từ API' },
  { icon: FileCheck2, label: 'Tình trạng giải ngân', detail: 'Chỉ hiển thị từ API' },
];

const expectedProfileSections = [
  {
    icon: ClipboardList,
    title: 'Khách hàng & hợp đồng',
    description: 'Thông tin sẽ liên kết từ hồ sơ khách hàng và hợp đồng đã được xác nhận.',
  },
  {
    icon: Landmark,
    title: 'Ngân hàng & khoản vay',
    description: 'Đơn vị tài trợ, số tiền khách tự thanh toán, số tiền đề nghị vay và thời hạn.',
  },
  {
    icon: FileCheck2,
    title: 'Danh mục hồ sơ',
    description: 'Danh mục giấy tờ cần nộp sẽ hiển thị theo hướng dẫn từ Finance hoặc ngân hàng.',
  },
  {
    icon: ShieldCheck,
    title: 'Thẩm định & giải ngân',
    description: 'Chỉ cập nhật theo trạng thái do Backend/Finance cung cấp; Sales không tự xác nhận.',
  },
];

export function FinancingPage() {
  return (
    <main className="sales-financial-page sales-financing-page">
      <header className="sales-financial-heading">
        <div>
          <p className="sales-financial-eyebrow">SALES / FINANCING</p>
          <h1>Hồ sơ trả góp</h1>
          <p>Theo dõi hồ sơ vay gắn với khách hàng và hợp đồng mua xe.</p>
        </div>
        <span className="sales-financial-api-status"><CircleAlert size={15} />BLOCKED · CHƯA CÓ API</span>
      </header>

      <section className="sales-financial-notice" role="status">
        <CircleAlert aria-hidden="true" size={18} />
        <div>
          <strong>Chưa có API hồ sơ vay được xác nhận</strong>
          <p>Trang hiện là giao diện khung, không có hồ sơ demo, thao tác lưu hoặc kết quả phê duyệt/giải ngân giả.</p>
        </div>
      </section>

      <section aria-label="Tổng quan hồ sơ trả góp" className="sales-financial-metrics">
        {financingMetrics.map(({ icon: Icon, label, detail }) => (
          <article className="sales-financial-metric" key={label}>
            <span className="sales-financial-metric__icon"><Icon aria-hidden="true" size={18} /></span>
            <div><small>{label}</small><strong>—</strong><span>{detail}</span></div>
          </article>
        ))}
      </section>

      <section className="sales-financial-panel">
        <header className="sales-financial-panel__heading">
          <div><h2>Danh sách hồ sơ vay</h2><p>Thông tin khách hàng và trạng thái chỉ hiển thị khi có API.</p></div>
          <Link className="sales-financial-link" to="/staff/sales/contracts">Xem hợp đồng <ArrowUpRight size={15} /></Link>
        </header>
        <div className="sales-financial-table-wrap">
          <table className="sales-financial-table">
            <thead>
              <tr><th>Khách hàng</th><th>Hợp đồng</th><th>Ngân hàng</th><th>Khoản vay</th><th>Hồ sơ</th><th>Trạng thái</th></tr>
            </thead>
            <tbody><tr><td className="sales-financial-table__empty" colSpan={6}>
              <div><ClipboardList aria-hidden="true" size={24} /><strong>Chưa có dữ liệu hồ sơ vay</strong><span>Backend/Finance chưa cung cấp API; đây không phải trạng thái hồ sơ thực tế.</span></div>
            </td></tr></tbody>
          </table>
        </div>
      </section>

      <section className="sales-financial-panel">
        <header className="sales-financial-panel__heading">
          <div><h2>Thông tin dự kiến trên hồ sơ</h2><p>Chỉ là cấu trúc giao diện, chưa thu thập hoặc lưu dữ liệu khách hàng.</p></div>
        </header>
        <div className="sales-financing-sections">
          {expectedProfileSections.map(({ icon: Icon, title, description }) => (
            <article className="sales-financing-section" key={title}>
              <span><Icon aria-hidden="true" size={17} /></span>
              <div><h3>{title}</h3><p>{description}</p></div>
            </article>
          ))}
        </div>
        <p className="sales-financial-privacy-note"><ShieldCheck aria-hidden="true" size={15} />Chưa hỗ trợ tải/lưu giấy tờ cá nhân. Không lưu hồ sơ nhạy cảm trong trình duyệt.</p>
      </section>
    </main>
  );
}
