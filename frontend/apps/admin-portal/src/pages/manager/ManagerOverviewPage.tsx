import { normalizeRole, useAuth } from '@mekong/auth';
import { useSalesApprovalCount } from '@mekong/sales/features/hooks/use-sales-approval-count';
import { Card, PageHeader, buttonClass } from '@mekong/ui';
import { Link } from 'react-router-dom';
import { Revenue3SDashboard } from '../../components/Revenue3SDashboard';
import { MANAGER_BASE_PATH } from './manager-navigation';

export function ManagerOverviewPage() {
  const { user } = useAuth();
  const isSalesManager = user?.roles.some((role) => normalizeRole(role) === 'SALES_MANAGER') ?? false;
  const approvalCount = useSalesApprovalCount(isSalesManager);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Kinh doanh" title="Tổng quan kinh doanh" />
      {isSalesManager && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <h2 className="font-bold text-ink">Hồ sơ chờ duyệt</h2>
            <p className="mt-1 text-sm text-muted">
              {approvalCount === undefined
                ? 'Xem báo giá và hợp đồng đang chờ xử lý.'
                : `${approvalCount} hồ sơ chờ xử lý`}
            </p>
          </div>
          <Link to={`${MANAGER_BASE_PATH}/approvals`} className={buttonClass('outline', 'sm')}>
            Mở hàng chờ duyệt
          </Link>
        </Card>
      )}
      <Revenue3SDashboard />
    </div>
  );
}
