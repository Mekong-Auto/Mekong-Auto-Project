import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarPlus, ChevronDown, RefreshCw, Wrench } from 'lucide-react';
import {
  decideReceptionItem,
  listMyReceptions,
  type CustomerReception,
  type CustomerReceptionItem,
} from '../services/bookings';
import { describeApiError } from '../lib/api-error';
import { formatDateTime } from '../lib/format';
import { isMaintenancePackageReception, needsCustomerApproval } from '../lib/reception-approval';
import {
  listServicePricePackagesForVin,
  type ServicePricePackage,
} from '../services/service-prices';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { cn } from '../lib/cn';

type BadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

const RECEPTION_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  CHECKING: { label: 'Đang kiểm tra xe', tone: 'warning' },
  WAITING: { label: 'Chờ xử lý', tone: 'warning' },
  RECEIVED: { label: 'Đã tiếp nhận', tone: 'success' },
  CANCELLED: { label: 'Đã huỷ', tone: 'neutral' },
};

const ITEM_TYPE_LABEL: Record<string, string> = {
  MAINTENANCE_PACKAGE: 'Gói bảo dưỡng',
  OPERATION: 'Thao tác dịch vụ',
  REPAIR: 'Sửa chữa',
  DIAGNOSTIC: 'Chẩn đoán',
  PARTS: 'Phụ tùng',
  OUT_OF_SCOPE: 'Ngoài phạm vi',
};

const APPROVAL_META: Record<string, { label: string; tone: BadgeTone }> = {
  PENDING_APPROVAL: { label: 'Chờ bạn duyệt', tone: 'warning' },
  ACCEPTED: { label: 'Đã đồng ý', tone: 'success' },
  REJECTED: { label: 'Đã từ chối', tone: 'danger' },
  CANCELLED: { label: 'Đã huỷ', tone: 'neutral' },
};

// Nhãn duyệt phụ thuộc loại phiếu: gói bảo dưỡng coi mọi việc ngoài gói là phát sinh,
// phiếu kiểm tra chỉ cần duyệt việc làm thêm có phí.
function approvalMetaOf(
  item: CustomerReceptionItem,
  reception: CustomerReception,
): { label: string; tone: BadgeTone } {
  if (item.itemType === 'OUT_OF_SCOPE') return { label: 'Ngoài phạm vi', tone: 'neutral' };
  if (item.approvalStatus === 'PENDING_APPROVAL') {
    if (needsCustomerApproval(item, reception)) return APPROVAL_META.PENDING_APPROVAL;
    if (item.itemType === 'MAINTENANCE_PACKAGE') return { label: 'Trong gói bảo dưỡng', tone: 'neutral' };
    if (item.itemCode === 'CUSTOMER_INSPECTION' || item.itemType === 'DIAGNOSTIC') {
      return { label: 'Trong gói kiểm tra', tone: 'neutral' };
    }
    return { label: 'Không cần duyệt', tone: 'neutral' };
  }
  return APPROVAL_META[item.approvalStatus] ?? { label: item.approvalStatus, tone: 'neutral' };
}

export function InWorkshopPage() {
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['my-receptions'],
    queryFn: listMyReceptions,
    retry: false,
  });

  const [rejectTarget, setRejectTarget] = useState<{ receptionId: string; item: CustomerReceptionItem } | null>(
    null,
  );
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [decidingItemId, setDecidingItemId] = useState<string | null>(null);
  const [expandedReceptionId, setExpandedReceptionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const activeReceptions = useMemo(
    () => (data ?? []).filter((reception) => reception.status !== 'CANCELLED'),
    [data],
  );

  // Chi tiết gói bảo dưỡng lấy từ danh mục theo dòng xe của từng VIN để khách thấy
  // đúng các hạng mục trong gói đã đặt.
  const packageReceptionVins = useMemo(
    () =>
      [...new Set(activeReceptions.filter(isMaintenancePackageReception).map((reception) => reception.vin))].sort(),
    [activeReceptions],
  );
  const packageCatalogQuery = useQuery({
    queryKey: ['reception-package-catalog', packageReceptionVins.join('|')],
    queryFn: async () => {
      const lists = await Promise.all(packageReceptionVins.map((vin) => listServicePricePackagesForVin(vin)));
      const byCode = new Map<string, ServicePricePackage>();
      lists.flat().forEach((entry) => {
        if (!byCode.has(entry.code)) byCode.set(entry.code, entry);
      });
      return byCode;
    },
    enabled: packageReceptionVins.length > 0,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const pendingGroups = useMemo(
    () =>
      activeReceptions
        .map((reception) => ({
          reception,
          items: reception.items.filter((item) => needsCustomerApproval(item, reception)),
        }))
        .filter((group) => group.items.length > 0),
    [activeReceptions],
  );
  const pendingItemCount = pendingGroups.reduce((sum, group) => sum + group.items.length, 0);

  const approveItem = async (reception: CustomerReception, item: CustomerReceptionItem) => {
    setDecidingItemId(item.id);
    setActionError('');
    try {
      await decideReceptionItem(reception.id, item.id, 'ACCEPTED');
      await refetch();
    } catch (nextError) {
      setActionError(describeApiError(nextError, 'Không ghi nhận được quyết định, vui lòng thử lại.'));
    } finally {
      setDecidingItemId(null);
    }
  };

  const submitReject = async () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setRejectError('Cần ghi lý do từ chối để xưởng tư vấn phương án khác.');
      return;
    }
    setDecidingItemId(rejectTarget.item.id);
    try {
      await decideReceptionItem(rejectTarget.receptionId, rejectTarget.item.id, 'REJECTED', rejectReason);
      await refetch();
      setRejectTarget(null);
      setRejectReason('');
      setRejectError('');
    } catch (nextError) {
      setRejectError(describeApiError(nextError, 'Không ghi nhận được quyết định, vui lòng thử lại.'));
    } finally {
      setDecidingItemId(null);
    }
  };

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Hồ sơ của tôi</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Xe trong xưởng</h1>
        <p className="mt-2 max-w-2xl text-[13.5px] text-muted">
          Duyệt các việc xưởng đề xuất làm thêm sau khi kiểm tra và theo dõi phiếu tiếp nhận của xe bạn. Gói kiểm
          tra bạn đã đặt không phải duyệt lại.
        </p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => refetch()}
          className={buttonStyles({ variant: 'outline', size: 'sm' })}
          disabled={isFetching}
        >
          <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
          Làm mới
        </button>
      </div>
    </div>
  );

  if (isPending) {
    return (
      <div className="space-y-4">
        {header}
        <Skeleton className="h-64 rounded-4xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-4">
        {header}
        <div className="rounded-4xl border border-line bg-white p-8 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertTriangle size={20} />
          </span>
          <h2 className="mt-3 text-[15px] font-extrabold text-ink">Không tải được phiếu tiếp nhận</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            {describeApiError(error, 'Vui lòng thử lại sau hoặc gọi hotline 1900 6868.')}
          </p>
          <Button size="sm" className="mt-5" onClick={() => refetch()}>
            <RefreshCw size={14} /> Thử lại
          </Button>
        </div>
      </div>
    );
  }

  if (activeReceptions.length === 0) {
    return (
      <div className="space-y-4">
        {header}
        <div className="rounded-4xl border border-line bg-white p-8 text-center sm:p-10">
          <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-mist text-ink-2">
            <Wrench size={22} />
          </span>
          <h2 className="mt-4 text-[15px] font-extrabold text-ink">Chưa có xe nào trong xưởng</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            Khi xe của bạn được tiếp nhận, phiếu tiếp nhận và các hạng mục cần duyệt sẽ hiện tại đây.
          </p>
          <Link to="/customer/service-bookings" className={cn(buttonStyles({ size: 'sm' }), 'mt-5')}>
            <CalendarPlus size={14} /> Đặt lịch dịch vụ
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {header}

      {actionError ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] font-medium text-red-700">
          {actionError}
        </p>
      ) : null}

      {pendingItemCount > 0 ? (
        <section className="rounded-4xl border border-amber-200 bg-amber-50/50 p-4 sm:p-5">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold tracking-tight text-ink">
              <AlertTriangle size={16} className="text-amber-600" />
              Cần bạn duyệt ({pendingItemCount})
            </h2>
            <p className="mt-0.5 max-w-xl text-[11.5px] text-ink-2">
              Việc phát sinh ngoài gói có phí, cần bạn xác nhận trước khi xưởng làm. Đồng ý để thực hiện, từ chối
              cần ghi lý do.
            </p>
          </div>
          <ul className="mt-3 grid gap-2">
            {pendingGroups.map(({ reception, items }) => (
              <li key={reception.id} className="rounded-2xl border border-line bg-white p-4">
                <p className="font-mono text-[10.5px] text-muted">
                  {reception.receptionCode} · VIN {reception.vin}
                </p>
                <ul className="mt-1.5 divide-y divide-line">
                  {items.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold text-ink">{item.name}</p>
                        <p className="text-[11px] text-muted">
                          {ITEM_TYPE_LABEL[item.itemType] ?? item.itemType}
                          {item.itemCode ? ` · ${item.itemCode}` : ''}
                        </p>
                        {item.diagnosisNote ? (
                          <p className="mt-1 text-[11.5px] text-ink-2">
                            Kỹ thuật viên ghi chú: {item.diagnosisNote}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <Button
                          size="sm"
                          onClick={() => approveItem(reception, item)}
                          disabled={decidingItemId === item.id}
                        >
                          {decidingItemId === item.id ? 'Đang gửi…' : 'Đồng ý'}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={decidingItemId === item.id}
                          onClick={() => {
                            setRejectError('');
                            setRejectReason('');
                            setRejectTarget({ receptionId: reception.id, item });
                          }}
                        >
                          Từ chối
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-4xl border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold tracking-tight text-ink">Các phiếu tiếp nhận</h2>
          <Link to="/customer/repair-tracking" className="text-[12px] font-bold text-brand-600 hover:underline">
            Theo dõi sửa chữa ›
          </Link>
        </div>
        <ul className="mt-1 divide-y divide-line">
          {activeReceptions.map((reception) => {
            const meta = RECEPTION_STATUS[reception.status] ?? {
              label: reception.status,
              tone: 'neutral' as BadgeTone,
            };
            const items = reception.items.filter((item) => item.approvalStatus !== 'CANCELLED');
            const waiting = items.filter((item) => needsCustomerApproval(item, reception)).length;
            const expanded = expandedReceptionId === reception.id;
            return (
              <li key={reception.id} className="py-1">
                <button
                  type="button"
                  onClick={() => setExpandedReceptionId(expanded ? null : reception.id)}
                  aria-expanded={expanded}
                  className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl px-1 py-2.5 text-left transition-colors hover:bg-mist/60"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-ink">
                      VIN <span className="font-mono">{reception.vin}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                      {reception.receptionCode} · tiếp nhận {formatDateTime(reception.createdAt)}
                      {reception.receivedAt ? ` · chốt ${formatDateTime(reception.receivedAt)}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {waiting > 0 ? <Badge tone="warning">{waiting} chờ duyệt</Badge> : null}
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <ChevronDown
                      size={14}
                      className={cn('text-muted transition-transform', expanded ? 'rotate-180' : '')}
                    />
                  </div>
                </button>
                {expanded ? (
                  items.length === 0 ? (
                    <p className="mx-1 mb-2 rounded-xl bg-mist px-3 py-2 text-[11.5px] text-muted">
                      Xưởng chưa ghi nhận hạng mục nào cho xe này.
                    </p>
                  ) : (
                    <ul className="mx-1 mb-2 grid gap-1.5 rounded-xl bg-mist/60 px-3 py-2">
                      {items.map((item) => {
                        const approval = approvalMetaOf(item, reception);
                        const packageEntry =
                          item.itemType === 'MAINTENANCE_PACKAGE' && item.itemCode
                            ? packageCatalogQuery.data?.get(item.itemCode)
                            : undefined;
                        return (
                          <li key={item.id} className="flex flex-wrap items-start justify-between gap-2 py-0.5">
                            <div className="min-w-0">
                              <p className="text-[12px] font-bold text-ink">{item.name}</p>
                              <p className="text-[10.5px] text-muted">
                                {ITEM_TYPE_LABEL[item.itemType] ?? item.itemType}
                                {item.itemCode ? ` · ${item.itemCode}` : ''}
                              </p>
                              {packageEntry && (packageEntry.operations ?? []).length > 0 ? (
                                <p className="mt-1 text-[10.5px] leading-relaxed text-ink-2">
                                  Gồm:{' '}
                                  {(packageEntry.operations ?? [])
                                    .map((operation) => operation.name)
                                    .join(' · ')}
                                </p>
                              ) : null}
                            </div>
                            <Badge tone={approval.tone}>{approval.label}</Badge>
                          </li>
                        );
                      })}
                    </ul>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      {rejectTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Từ chối hạng mục"
          className="fixed inset-0 z-[85] flex items-end justify-center bg-ink/45 p-4 backdrop-blur-[2px] sm:items-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setRejectTarget(null);
          }}
        >
          <div className="fade-in w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-600">
                <AlertTriangle size={18} />
              </span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-extrabold text-ink">Từ chối hạng mục này?</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">
                  {rejectTarget.item.name} — xưởng sẽ tư vấn phương án khác hoặc bỏ hạng mục khỏi lệnh sửa
                  chữa.
                </p>
              </div>
            </div>

            <textarea
              value={rejectReason}
              onChange={(event) => {
                setRejectReason(event.target.value);
                setRejectError('');
              }}
              rows={3}
              placeholder="Lý do từ chối (bắt buộc)"
              className="mt-4 w-full rounded-xl border border-line px-3 py-2 text-[13px] text-ink outline-none focus:border-ink/40"
            />

            {rejectError ? (
              <p className="mt-2 rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-medium text-red-700">
                {rejectError}
              </p>
            ) : null}

            <div className="mt-4 flex gap-2">
              <Button variant="outline" size="md" full onClick={() => setRejectTarget(null)}>
                Giữ lại
              </Button>
              <Button
                variant="danger"
                size="md"
                full
                disabled={decidingItemId === rejectTarget.item.id}
                onClick={submitReject}
              >
                {decidingItemId === rejectTarget.item.id ? 'Đang gửi…' : 'Từ chối'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
