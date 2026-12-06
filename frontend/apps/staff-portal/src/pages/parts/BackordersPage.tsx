import { PageHeader } from '@mekong/ui';
import { BackordersTab } from '../../features/parts';

export function BackordersPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Backorder & Auto-Hold"
        sub="Đặt hàng bù theo lệnh sửa chữa (Job Card), nhận hàng về kho, theo dõi giữ hàng tự động (Auto-Hold) và giải phóng Hold."
      />
      <BackordersTab />
    </div>
  );
}
