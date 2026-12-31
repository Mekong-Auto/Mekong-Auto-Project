import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Card, buttonClass } from '@mekong/ui';
import { useVehicleHandoverByContract } from '../../features/sales/hooks/use-vehicle-handovers';
import type { ContractWorkflowStatus, SalesContract } from '../../features/sales/services/contracts';
import { describeHandoverError, isHandoverContractEligible } from '../../features/sales/services/vehicle-handovers';
import { listContractAccessoryInstallations, selectEffectiveAccessory } from '../../features/sales/services/pre-delivery-accessories';
import { useSalesBasePath } from './sales-navigation';

export function ContractHandoverSummary({
  contract, canOpen, workflowStatus, accessToken,
}: {
  contract: SalesContract;
  canOpen: boolean;
  workflowStatus?: ContractWorkflowStatus;
  accessToken?: string;
}) {
  const basePath = `${useSalesBasePath()}/vehicle-handovers`;
  const query = useVehicleHandoverByContract(contract.id);
  const handover = query.data;
  const accessories = useQuery({
    queryKey: ['sales', 'accessory-installations', contract.id],
    queryFn: () => listContractAccessoryInstallations(contract.id, accessToken!),
    enabled: Boolean(accessToken),
    retry: false,
  });
  const obligation = accessories.data ? selectEffectiveAccessory(accessories.data) : null;
  let accessoryGate = 'Chưa xác định';
  if (obligation?.active) accessoryGate = obligation.active.handoverGateSatisfied ? 'Đạt' : 'Chưa đạt';
  else if (obligation) {
    accessoryGate = obligation.hasCancelledOnly || contract.items?.some((item) => item.itemType === 'ACCESSORY')
      ? 'Cần kiểm tra nghĩa vụ' : 'Không có yêu cầu';
  }
  const checks = [
    ['Xác minh chữ ký', contract.signedAt ? 'Đạt' : 'Chưa đạt'],
    ['Thanh toán 100%', contract.contractStatus === 'FULLY_PAID' && Number(contract.paidAmount) >= Number(contract.totalPrice)
      ? 'Đạt' : 'Chưa đạt'],
    ['PDI', handover?.status === 'COMPLETED' || contract.pdiPassedSnapshot ? 'Đạt' : 'Kiểm tra khi hoàn tất'],
    ['Phụ kiện', accessoryGate],
  ];
  const canCreate = canOpen && query.isSuccess && !handover
    && workflowStatus === 'VERIFIED' && isHandoverContractEligible(contract);

  return (
    <Card className="space-y-3 p-4 print:hidden">
      <h2 className="text-sm font-extrabold text-ink">Bàn giao xe</h2>
      <dl aria-label="Điều kiện bàn giao" className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {checks.map(([label, status]) => (
          <div key={label} className="rounded-lg border border-line p-2">
            <dt className="text-muted">{label}</dt>
            <dd className={status === 'Đạt' ? 'font-semibold text-emerald-700' : 'font-semibold text-ink'}>{status}</dd>
          </div>
        ))}
      </dl>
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
