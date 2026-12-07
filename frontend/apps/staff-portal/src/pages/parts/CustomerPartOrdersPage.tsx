import { PageHeader } from '@mekong/ui';
import { CustomerPartOrdersTab } from '../../features/parts';

export function CustomerPartOrdersPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Lịch hẹn lắp đặt phụ tùng"
        sub="Theo dõi, xác nhận và cập nhật trạng thái các đơn đặt & lịch hẹn lắp đặt phụ tùng từ khách hàng."
      />
      <CustomerPartOrdersTab />
    </div>
  );
}
