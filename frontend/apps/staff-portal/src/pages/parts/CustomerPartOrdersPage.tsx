import { PageHeader } from '@mekong/ui';
import { CustomerPartOrdersTab } from '../../features/parts';

export function CustomerPartOrdersPage() {
  return (
    <div className="staff-parts flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Lịch hẹn lắp đặt phụ tùng"
        sub="Xác nhận đơn phụ tùng và theo dõi lịch hẹn lắp đặt của khách hàng."
      />
      <CustomerPartOrdersTab />
    </div>
  );
}
