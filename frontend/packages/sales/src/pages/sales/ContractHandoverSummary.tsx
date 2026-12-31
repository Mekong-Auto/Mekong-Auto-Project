import { Link } from 'react-router-dom';
import { Badge, Button, Card, buttonClass } from '@mekong/ui';
import { useVehicleHandoverByContract } from '../../features/sales/hooks/use-vehicle-handovers';
import type { ContractWorkflowStatus, SalesContract } from '../../features/sales/services/contracts';
import { describeHandoverError, isHandoverContractEligible } from '../../features/sales/services/vehicle-handovers';
import { useSalesBasePath } from './sales-navigation';

export function ContractHandoverSummary({
  contract, canOpen, workflowStatus,
}: {
  contract: SalesContract;
  canOpen: boolean;
  workflowStatus?: ContractWorkflowStatus;
}) {
  const basePath = `${useSalesBasePath()}/vehicle-handovers`;
  const query = useVehicleHandoverByContract(contract.id);
  const handover = query.data;
  const canCreate = canOpen && query.isSuccess && !handover
    && workflowStatus === 'VERIFIED' && isHandoverContractEligible(contract);

  return (
    <Card className="space-y-3 p-4 print:hidden">
      <h2 className="text-sm font-extrabold text-ink">Bàn giao xe</h2>
      {query.isPending ? (
        <p role="status" className="text-xs text-muted">Đang tải trạng thái bàn giao…</p>
      ) : query.isError ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-xs text-ink">{describeHandoverError(query.error, 'Không tải được trạng thái bàn giao.')}</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>Thử lại</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone={handover?.status === 'COMPLETED' ? 'success' : handover ? 'warn' : 'neutral'}>
            {handover?.status === 'COMPLETED' ? 'Đã hoàn tất bàn giao' : handover ? 'Biên bản nháp' : 'Chưa có biên bản'}
          </Badge>
          {handover && canOpen ? (
            <Link to={`${basePath}/${encodeURIComponent(handover.id)}`} className={buttonClass('outline', 'sm')}>
              Mở biên bản bàn giao
            </Link>
          ) : canCreate ? (
            <Link to={`${basePath}/new?${new URLSearchParams({ contractId: contract.id })}`} className={buttonClass('primary', 'sm')}>
              Tạo bàn giao xe
            </Link>
          ) : !handover && canOpen && contract.contractStatus !== 'CANCELLED' ? (
            <p className="text-xs text-muted">Cần xác minh chữ ký và thanh toán đủ 100% để lập biên bản.</p>
          ) : null}
        </div>
      )}
    </Card>
  );
}
