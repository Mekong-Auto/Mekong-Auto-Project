import { PageHeader } from '@mekong/ui';
import { JobCardOutboundTab } from '../../features/parts';

export function RequisitionsPage() {
  return (
    <div className="staff-parts flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Giữ hàng & xuất kho"
        sub="Tra cứu lệnh sửa chữa để phân bổ, giữ, giải phóng và xuất phụ tùng."
      />
      <JobCardOutboundTab />
    </div>
  );
}
