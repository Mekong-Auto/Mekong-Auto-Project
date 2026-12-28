import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw } from 'lucide-react';
import {
  describeWorkshopError,
  getStaffSalesDeliverySyncStatus,
  reconcileStaffSalesDeliveries,
  syncStaffSalesDeliveries,
  syncStaffSalesDeliveryOne,
  type StaffSalesDeliverySyncRun,
  type StaffSalesDeliverySyncStatus,
} from '@mekong/api-client';
import { useAuth } from '@mekong/auth';
import { Badge, Button, Card, CardHead, Field, Input, PageHeader } from '@mekong/ui';
import { formatDateTime } from '@mekong/ui';

const ACTION_ROLES = ['SERVICE_ADVISOR', 'FOREMAN_QC'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const normalizeRole = (role: string) => role.replace(/^ROLE_/i, '').toUpperCase();

function describeRun(run: StaffSalesDeliverySyncRun): string {
  const parts = [
    run.fetched != null ? `nhận ${run.fetched}` : null,
    run.synced != null ? `đồng bộ ${run.synced}` : null,
    run.updated != null ? `cập nhật ${run.updated}` : null,
    run.skipped != null ? `bỏ qua ${run.skipped}` : null,
    run.conflicts != null ? `xung đột ${run.conflicts}` : null,
  ].filter(Boolean);
  const mode = run.runMode ? `Lượt ${run.runMode}` : 'Đã chạy đồng bộ';
  return parts.length ? `${mode}: ${parts.join(' · ')}.` : `${mode}.`;
}

function formatDateTimeOrDash(value?: string | null): string {
  return value ? formatDateTime(value) : '—';
}

function StatusRows({ status }: { status: StaffSalesDeliverySyncStatus }) {
  const counts = Object.entries(status.countsByStatus ?? {});
  const rows: Array<[string, string]> = [
    ['Checkpoint cập nhật', formatDateTimeOrDash(status.lastCheckpointUpdatedAt)],
    ['Handover checkpoint', status.lastCheckpointHandoverId ?? '—'],
    ['Lần poll gần nhất', formatDateTimeOrDash(status.lastPollAt)],
    ['Đối soát toàn bộ gần nhất', formatDateTimeOrDash(status.lastFullReconcileAt)],
    [
      'Lượt gần nhất',
      status.lastRunMode
        ? `${status.lastRunMode} · nhận ${status.lastRunFetched ?? 0} · đồng bộ ${status.lastRunSynced ?? 0} · cập nhật ${status.lastRunUpdated ?? 0} · bỏ qua ${status.lastRunSkipped ?? 0} · xung đột ${status.lastRunConflicts ?? 0}`
        : '—',
    ],
  ];
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="grid gap-2 text-[11.5px] sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line p-2.5">
            <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
            <p className="mt-0.5 font-bold break-all text-ink">{value}</p>
          </div>
        ))}
      </div>
      {counts.length ? (
        <div>
          <p className="mb-2 text-[11px] font-bold text-ink">Số bàn giao theo trạng thái</p>
          <div className="flex flex-wrap gap-2">
            {counts.map(([key, value]) => (
              <Badge key={key} tone={value > 0 ? 'brand' : 'neutral'}>
                {key}: {value}
              </Badge>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-[11.5px] text-muted">Chưa có số liệu bàn giao theo trạng thái.</p>
      )}
      {status.lastErrorCode || status.lastErrorMessage ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[11.5px] text-red-700">
          <p className="font-bold">
            Lỗi gần nhất: {status.lastErrorCode ?? 'UNKNOWN'}
            {status.lastErrorAt ? ` · ${formatDateTime(status.lastErrorAt)}` : ''}
          </p>
          {status.lastErrorMessage ? <p className="mt-1">{status.lastErrorMessage}</p> : null}
        </div>
      ) : null}
      {status.updatedAt ? (
        <p className="text-[10.5px] text-muted">Cập nhật trạng thái lúc {formatDateTime(status.updatedAt)}.</p>
      ) : null}
    </div>
  );
}

export function SalesDeliverySyncPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const roleSet = new Set((user?.roles ?? []).map(normalizeRole));
  const canRun = ACTION_ROLES.some((role) => roleSet.has(role));
  const [handoverId, setHandoverId] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ['staff-sales-delivery-sync-status'],
    queryFn: getStaffSalesDeliverySyncStatus,
    staleTime: 30_000,
  });

  const runMutation = useMutation({
    mutationFn: (input: { mode: 'sync' | 'reconcile' | 'one'; handoverId?: string }) => {
      if (input.mode === 'sync') return syncStaffSalesDeliveries();
      if (input.mode === 'reconcile') return reconcileStaffSalesDeliveries();
      return syncStaffSalesDeliveryOne(input.handoverId ?? '');
    },
    onSuccess: (run) => {
      setError(null);
      setFlash(describeRun(run));
      void queryClient.invalidateQueries({ queryKey: ['staff-sales-delivery-sync-status'] });
    },
    onError: (mutationError) => {
      setFlash(null);
      setError(describeWorkshopError(mutationError, 'Không đồng bộ được bàn giao từ Sales.'));
    },
  });

  const runOne = () => {
    const id = handoverId.trim();
    if (!UUID_RE.test(id)) {
      setFlash(null);
      setError('Handover ID phải là UUID hợp lệ.');
      return;
    }
    setError(null);
    runMutation.mutate({ mode: 'one', handoverId: id });
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Tích hợp Sales"
        title="Đồng bộ bàn giao xe từ Sales"
        sub="Theo dõi checkpoint và kích hoạt đồng bộ bàn giao do Sales gửi sang workshop-service."
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {statusQuery.data?.lastRunMode ? `Lượt gần nhất: ${statusQuery.data.lastRunMode}` : 'Chưa có lượt chạy'}
            </Badge>
            <Button
              variant="outline"
              onClick={() => void statusQuery.refetch()}
              disabled={statusQuery.isFetching}
            >
              <RefreshCw size={14} /> Tải lại
            </Button>
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}
      {error ? (
        <div className="fade-in flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" /> {error}
        </div>
      ) : null}

      <Card>
        <CardHead
          title="Trạng thái đồng bộ"
          sub="GET /integrations/sales-deliveries/status"
          action={
            <Badge tone={statusQuery.isError ? 'danger' : 'neutral'}>
              {statusQuery.isError ? 'Lỗi tải' : statusQuery.isFetching ? 'Đang tải' : 'Mới nhất'}
            </Badge>
          }
        />
        {statusQuery.isPending ? (
          <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
            <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
            Đang tải trạng thái đồng bộ.
          </div>
        ) : statusQuery.isError ? (
          <p className="px-4 py-8 text-center text-[12px] text-red-600">
            {describeWorkshopError(statusQuery.error, 'Không tải được trạng thái đồng bộ Sales.')}
          </p>
        ) : (
          <StatusRows status={statusQuery.data} />
        )}
      </Card>

      <Card>
        <CardHead
          title="Điều khiển đồng bộ"
          sub="Chỉ SERVICE_ADVISOR hoặc FOREMAN_QC được chạy; cần bật WORKSHOP_SALES_SYNC_ENABLED trên máy chủ xưởng."
        />
        {canRun ? (
          <div className="flex flex-col gap-4 p-4">
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={runMutation.isPending}
                onClick={() => runMutation.mutate({ mode: 'sync' })}
              >
                <RefreshCw size={14} /> Đồng bộ tăng dần
              </Button>
              <Button
                variant="outline"
                disabled={runMutation.isPending}
                onClick={() => runMutation.mutate({ mode: 'reconcile' })}
              >
                <RotateCcw size={14} /> Đối soát toàn bộ
              </Button>
            </div>
            <div className="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-end">
              <Field label="Handover ID (UUID)" className="flex-1">
                <Input
                  value={handoverId}
                  onChange={(event) => setHandoverId(event.target.value)}
                  placeholder="00000000-0000-4000-8000-000000000000"
                  className="font-mono"
                />
              </Field>
              <Button variant="outline" disabled={runMutation.isPending || !handoverId.trim()} onClick={runOne}>
                Đồng bộ 1 bàn giao
              </Button>
            </div>
          </div>
        ) : (
          <p className="p-4 text-[11.5px] text-muted">
            Vai trò hiện tại chỉ được xem trạng thái. Cần SERVICE_ADVISOR hoặc FOREMAN_QC để chạy đồng bộ/đối soát.
          </p>
        )}
      </Card>

      <p className="text-[10.5px] leading-relaxed text-muted">
        Mặc định cờ WORKSHOP_SALES_SYNC_ENABLED tắt: thao tác trả 503 SALES_SYNC_DISABLED. Lượt đang chạy trả 409
        SALES_SYNC_ALREADY_RUNNING; lỗi gọi Sales trả 502 SALES_SYNC_FAILED.
      </p>
    </div>
  );
}
