import { PageHeader } from '@mekong/ui';
import { BackordersTab } from '../../features/parts';

export function BackordersPage() {
  return (
    <div className="staff-parts flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Backorder & Auto-Hold"
        sub="Theo dõi hàng đặt bù theo lệnh sửa chữa và xử lý giữ hàng khi nhập kho."
      />
      <BackordersTab />
    </div>
  );
}
