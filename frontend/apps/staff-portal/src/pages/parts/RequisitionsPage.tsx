import { PageHeader } from '@mekong/ui';
import { JobCardOutboundTab } from '../../features/parts';

export function RequisitionsPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Giữ hàng & xuất kho"
        sub="Tra cứu lệnh sửa chữa (Job Card), xem trước phân bổ kho, giữ hàng (Reserve), giải phóng (Release) và xuất kho thực tế."
      />
      <JobCardOutboundTab />
    </div>
  );
}
