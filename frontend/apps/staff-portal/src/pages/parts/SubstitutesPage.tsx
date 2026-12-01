import { PageHeader } from '@mekong/ui';
import { PartSubstitutesTab } from '../../features/parts';

export function SubstitutesPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Mã phụ tùng thay thế"
        sub="Quản lý quan hệ phụ tùng thay thế tương thích 1 chiều hoặc 2 chiều, tra cứu tồn khả dụng thực tế từ Backend."
      />
      <PartSubstitutesTab />
    </div>
  );
}
