import { normalizeRole, useAuth } from '@mekong/auth';
import { PageHeader } from '@mekong/ui';
import { Revenue3SDashboard } from '../../components/Revenue3SDashboard';
import { AdminContractReviewQueue } from './AdminContractReviewQueue';

export function ManagerOverviewPage() {
  const { user } = useAuth();
  const isSalesManager = user?.roles.some((role) => normalizeRole(role) === 'SALES_MANAGER');

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Kinh doanh" title="Quản lý Kinh doanh & Phê duyệt" />
      {isSalesManager ? (
        <AdminContractReviewQueue />
      ) : (
        <p className="text-sm text-muted">Hàng chờ hợp đồng dành cho Trưởng phòng kinh doanh.</p>
      )}
      <Revenue3SDashboard />
    </div>
  );
}
