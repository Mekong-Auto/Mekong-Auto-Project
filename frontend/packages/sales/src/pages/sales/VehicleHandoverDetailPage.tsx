import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import { Button, Card, EmptyState, PageHeader, buttonClass } from '@mekong/ui';
import { useVehicleHandover, useVehicleHandoverByContract } from '../../features/sales/hooks/use-vehicle-handovers';
import { isHandoverContractEligible } from '../../features/sales/lib/handover-gates';
import { getContract, getContractWorkflow, listAllContracts } from '../../features/sales/services/contracts';
import { describeHandoverError, listVehicleHandovers } from '../../features/sales/services/vehicle-handovers';
import { listVinInventory } from '../../features/sales/services/vin-reservations';
import { ContractVehicleHandover } from './ContractVehicleHandover';
import { useSalesBasePath } from './sales-navigation';

export function VehicleHandoverDetailPage() {
  const basePath = `${useSalesBasePath()}/vehicle-handovers`;
  const navigate = useNavigate();
  const { handoverId } = useParams();
  const [params, setParams] = useSearchParams();
  const { user, session, isAuthenticated, isInitializing } = useAuth();
  const token = session?.accessToken ?? '';
  const roles = user?.roles.map((role) => role.replace(/^ROLE_/, '')) ?? [];
  const isManager = roles.includes('SALES_MANAGER');
  const canCreate = isManager || roles.includes('CAR_SALES_STAFF');
  const canRead = Boolean(isAuthenticated && !isInitializing && user?.id && token
    && !token.startsWith('demo.') && (canCreate || (handoverId && roles.includes('GENERAL_MANAGER'))));
  const requestedContractId = params.get('contractId') || undefined;
  const choosingContract = !handoverId && !requestedContractId;

  const detail = useVehicleHandover(handoverId, canRead);
  const contractId = handoverId ? detail.data?.contractId : requestedContractId;
  const contractQuery = useQuery({
    queryKey: ['sales', 'contract', contractId],
    enabled: canRead && Boolean(contractId),
    queryFn: () => getContract(contractId!, token),
    retry: false,
  });
  const contract = contractQuery.data;
  const contractEligible = Boolean(contract && isHandoverContractEligible(contract));
  const existing = useVehicleHandoverByContract(contractId, canRead && !handoverId && Boolean(contract));
  const checkWorkflow = canRead && !handoverId && existing.isSuccess && !existing.data && contractEligible;
  const workflow = useQuery({
    queryKey: ['sales', 'contract-workflow', contractId],
    enabled: checkWorkflow,
    queryFn: () => getContractWorkflow(contractId!, token),
    retry: false,
  });
  const vehicle = useQuery({
    queryKey: ['sales', 'vin-inventory', user?.id],
    enabled: canRead && Boolean(contract),
    queryFn: ({ signal }) => listVinInventory(token, signal),
    staleTime: 30_000,
    retry: false,
  });
  const candidates = useQuery({
    queryKey: ['sales', 'contracts', 'handover-candidates', user?.id],
    enabled: canRead && choosingContract,
    queryFn: async ({ signal }) => {
      const filters = { status: 'COMPLETED' as const, pageSize: 100 };
      const [contracts, firstPage] = await Promise.all([
        listAllContracts(token), listVehicleHandovers(token, filters, signal),
      ]);
      const otherPages = await Promise.all(
        Array.from({ length: Math.max(0, (firstPage.meta?.totalPages ?? 1) - 1) }, (_, index) =>
          listVehicleHandovers(token, { ...filters, page: index + 2 }, signal),
        ),
      );
      const completed = new Set([firstPage, ...otherPages].flatMap(({ items }) => items.map((item) => item.contractId)));
      // Sales records signedAt when the workflow is verified. Recheck workflow on the selected contract.
      return contracts.filter((item) => isHandoverContractEligible(item) && !completed.has(item.id)
        && (isManager || item.salesStaffId === user?.id));
    },
    retry: false,
  });

  if (canRead && !handoverId && existing.data) {
    return <Navigate replace to={`${basePath}/${encodeURIComponent(existing.data.id)}`} />;
  }

  const failedQuery = [detail, contractQuery, existing, workflow, candidates]
    .find((query) => query.isError && query.data === undefined);
  const eligible = contractEligible && workflow.data?.status === 'VERIFIED';
  const waiting = (Boolean(handoverId) && detail.isPending)
    || (Boolean(contractId) && contractQuery.isPending)
    || (!handoverId && Boolean(contract) && existing.isPending)
    || (checkWorkflow && workflow.isPending);
  const inventoryVehicle = vehicle.data?.find((item) => item.vin === contract?.vin);
  const loadedContract = canRead && !failedQuery && !choosingContract && !waiting && (handoverId || eligible) && contract;

  function renderHeader(documentActions?: ReactNode) {
    return (
      <div className="print:hidden">
        <PageHeader
          eyebrow="Kinh doanh · Bàn giao xe"
          title={handoverId ? 'Biên bản bàn giao xe' : 'Tạo bàn giao xe'}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {documentActions}
              {!handoverId && contractId && (
                <Link to={`${basePath}/new`} className={buttonClass('outline', 'sm')}>Chọn hợp đồng khác</Link>
              )}
              <Link to={basePath} className={buttonClass('outline', 'sm')}>Danh sách bàn giao</Link>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {!loadedContract && renderHeader()}
      {!canRead ? (
        <Card className="p-4 text-sm text-muted">Cần tài khoản Sales có quyền truy cập biên bản bàn giao.</Card>
      ) : failedQuery ? (
        <Card className="flex flex-wrap items-center gap-3 p-4 text-sm">
          <p role="alert">{describeHandoverError(failedQuery.error, 'Không tải được thông tin bàn giao.')}</p>
          <Button variant="outline" size="sm" onClick={() => void failedQuery.refetch()}>Thử lại</Button>
        </Card>
      ) : choosingContract ? (
        <Card className="p-4">
          {candidates.isPending ? <p role="status" className="text-sm text-muted">Đang tải hợp đồng đủ điều kiện…</p>
            : candidates.data?.length ? (
              <label className="block max-w-xl space-y-2 text-sm font-semibold text-ink">
                <span>Chọn hợp đồng</span>
                <select
                  className="block w-full rounded-xl border border-line bg-white px-3 py-2"
                  value=""
                  onChange={(event) => {
                    if (event.target.value) setParams({ contractId: event.target.value });
                  }}
                >
                  <option value="" disabled>Chọn từ danh sách hợp đồng…</option>
                  {candidates.data.map((item) => (
                    <option key={item.id} value={item.id}>
                      {[item.contractNumber, item.customer?.fullName, item.vin].filter(Boolean).join(' · ')}
                    </option>
                  ))}
                </select>
              </label>
            ) : <EmptyState title="Chưa có hợp đồng đủ điều kiện bàn giao" sub="Cần xác minh chữ ký, thanh toán đủ 100% và chưa hoàn tất bàn giao." />}
        </Card>
      ) : waiting ? (
        <p role="status" className="text-sm text-muted">Đang tải hồ sơ bàn giao…</p>
      ) : loadedContract ? (
        <ContractVehicleHandover
          key={`${loadedContract.id}:${handoverId ?? 'new'}`}
          contract={loadedContract}
          accessToken={token}
          handoverId={handoverId}
          startDraft={!handoverId}
          vehicle={inventoryVehicle}
          renderHeader={renderHeader}
          refreshVehicle={() => void vehicle.refetch()}
          onCreated={(handover) => navigate(`${basePath}/${encodeURIComponent(handover.id)}`, { replace: true })}
        />
      ) : (
        <Card className="p-4 text-sm text-muted">
          Hợp đồng cần được xác minh chữ ký và thanh toán đủ 100% trước khi lập biên bản bàn giao.
        </Card>
      )}
    </div>
  );
}
