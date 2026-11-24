import { ArrowLeft, ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';

interface SectionPlaceholderProps {
  title: string;
  status?: string;
  description?: string;
}

export function SectionPlaceholder({
  title,
  status = 'Trang đang được chuẩn bị',
  description = 'Mục này hiện chỉ có điều hướng. Chức năng nghiệp vụ và dữ liệu sẽ được bổ sung sau khi có phân công và API contract chính thức.',
}: SectionPlaceholderProps) {
  return (
    <main className="sales-section-placeholder">
      <div className="sales-section-placeholder__card">
        <span className="sales-section-placeholder__icon"><ClipboardList size={25} /></span>
        <p className="sales-section-placeholder__eyebrow">SALES &amp; CRM</p>
        <h1>{title}</h1>
        <p className="sales-section-placeholder__status">{status}</p>
        <p className="sales-section-placeholder__description">{description}</p>
        <Link className="sales-section-placeholder__back" to="/staff/sales/dashboard">
          <ArrowLeft size={16} />
          Quay lại Dashboard
        </Link>
      </div>
    </main>
  );
}
