import { PageHeader } from '@mekong/ui';
import { PartSubstitutesTab } from '../../features/parts';

export function SubstitutesPage() {
  return (
    <div className="staff-parts flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Mã phụ tùng thay thế"
        sub="Tra cứu tồn kho và quản lý mã thay thế một chiều hoặc hai chiều."
      />
      <PartSubstitutesTab />
    </div>
  );
}
