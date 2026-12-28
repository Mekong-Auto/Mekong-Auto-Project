import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import {
  AlertTriangle,
  CalendarDays,
  CarFront,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  useCancelCustomerTestDriveRequest,
  useCustomerTestDriveRequest,
  useCustomerTestDriveRequests,
} from '../../hooks/use-customer-test-drive-requests';
import {
  describeSalesTestDriveError,
  formatHcmDate,
  formatHcmDateTime,
  formatHcmTime,
  type CustomerTestDriveRequest,
  type CustomerTestDriveRequestStatus,
} from '../../services/sales-test-drive-requests';
import { Badge } from '../ui/Badge';
import { Button, buttonStyles } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';

const STATUS_META: Record<
  CustomerTestDriveRequestStatus,
  { label: string; tone: 'warning' | 'brand' | 'danger' | 'neutral' }
> = {
  PENDING: { label: 'Chờ đại lý xác nhận', tone: 'warning' },
  CONFIRMED: { label: 'Đã xác nhận lịch hẹn', tone: 'brand' },
  REJECTED: { label: 'Đã từ chối', tone: 'danger' },
  CANCELLED: { label: 'Đã hủy', tone: 'neutral' },
};

const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
  SCHEDULED: 'Đã lên lịch',
  COMPLETED: 'Đã hoàn tất',
  CANCELLED: 'Đã hủy',
  NO_SHOW: 'Không đến',
};

const STATUS_FILTERS: { value: '' | CustomerTestDriveRequestStatus; label: string }[] = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'PENDING', label: 'Chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Đã xác nhận' },
  { value: 'REJECTED', label: 'Đã từ chối' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

export function TestDriveRequestsSection() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'' | CustomerTestDriveRequestStatus>('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CustomerTestDriveRequest | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');

  const listQuery = useCustomerTestDriveRequests({
    page,
    pageSize: 20,
    status: statusFilter || undefined,
  });
  const detailQuery = useCustomerTestDriveRequest(detailId, Boolean(detailId));
  const cancelMutation = useCancelCustomerTestDriveRequest();

  useEffect(() => {
    setPage(1);
    setDetailId(null);
    setCancelTarget(null);
    setCancelReason('');
    setCancelError('');
    cancelMutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const items = listQuery.data?.items ?? [];
  const meta = listQuery.data?.meta;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelError('');
    try {
      await cancelMutation.mutateAsync({
        id: cancelTarget.id,
        reason: cancelReason.trim() || undefined,
      });
      setCancelTarget(null);
      setCancelReason('');
    } catch (err) {
      setCancelError(
        describeSalesTestDriveError(
          err,
          'Không hủy được yêu cầu lái thử. Vui lòng tải lại để kiểm tra trạng thái mới nhất.',
        ),
      );
      void listQuery.refetch();
    }
  };

  return (
    <section aria-label="Yêu cầu lái thử" className="min-w-0 max-w-full rounded-4xl border border-line bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
            Kinh doanh · Lái thử
          </p>
          <h2 className="mt-1 text-lg font-extrabold tracking-tight text-ink">
            Yêu cầu &amp; lịch lái thử
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Lọc trạng thái yêu cầu lái thử"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | CustomerTestDriveRequestStatus);
              setPage(1);
            }}
            className="h-9 max-w-full rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-ink"
          >
            {STATUS_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void listQuery.refetch()}
            disabled={listQuery.isFetching}
          >
            <RefreshCw size={13} className={listQuery.isFetching ? 'animate-spin' : ''} />
            Làm mới
          </Button>
          <Link to="/customer/test-drives" className={buttonStyles({ size: 'sm' })}>
            <CarFront size={13} />
            Đăng ký lái thử
          </Link>
        </div>
      </div>

      {listQuery.isPending ? (
        <div className="mt-4 space-y-3" role="status" aria-label="Đang tải yêu cầu lái thử">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : listQuery.isError ? (
        <div role="alert" className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-5 text-center">
          <span className="mx-auto inline-flex size-10 items-center justify-center rounded-full bg-white text-red-600">
            <AlertTriangle size={18} />
          </span>
          <p className="mt-2 text-[13px] font-bold text-red-900">Không tải được danh sách yêu cầu lái thử</p>
          <p className="mt-1 text-[12.5px] text-red-700">
            {describeSalesTestDriveError(listQuery.error, 'Vui lòng thử lại sau.')}
          </p>
          <Button size="sm" className="mt-3" onClick={() => void listQuery.refetch()}>
            <RefreshCw size={13} />
            Thử lại
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-line bg-mist/40 p-6 text-center">
          <p className="text-[13.5px] font-semibold text-ink">Chưa có yêu cầu lái thử nào</p>
          <p className="mt-1 text-[12.5px] text-muted">
            Bạn có thể chọn mẫu xe và gửi yêu cầu lái thử trực tuyến.
          </p>
          <Link to="/customer/test-drives" className={buttonStyles({ size: 'sm', className: 'mt-4' })}>
            Đăng ký lái thử
          </Link>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {items.map((req) => {
            const metaInfo = STATUS_META[req.status];
            const preferredWindow = `${formatHcmTime(req.preferredStartAt)} – ${formatHcmTime(req.preferredEndAt)} · ${formatHcmDate(req.preferredStartAt)}`;
            return (
              <article
                key={req.id}
                className="rounded-2xl border border-line bg-mist/30 p-4 transition-colors hover:bg-mist/50"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[13px] font-extrabold text-ink">
                        {req.requestCode}
                      </span>
                      <Badge tone={metaInfo.tone}>{metaInfo.label}</Badge>
                    </div>
                    <p className="mt-1 text-[14px] font-bold text-ink">
                      {req.modelCode}
                      {req.trimName ? ` · ${req.trimName}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDetailId(req.id)}
                    >
                      <Eye size={13} />
                      Chi tiết
                    </Button>
                    {req.status === 'PENDING' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setCancelError('');
                          setCancelReason('');
                          setCancelTarget(req);
                        }}
                      >
                        <X size={13} />
                        Hủy yêu cầu
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 grid gap-2 text-[12.5px] text-ink-2 sm:grid-cols-2">
                  <p className="flex items-center gap-1.5">
                    <Clock3 size={13} className="shrink-0 text-muted" />
                    <span>
                      Ngày mong muốn: <strong className="text-ink">{preferredWindow}</strong>
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin size={13} className="shrink-0 text-muted" />
                    <span>{req.location}</span>
                  </p>
                </div>

                {req.status === 'CONFIRMED' && req.confirmedAppointment ? (
                  <div className="mt-3 rounded-xl border border-brand-200 bg-brand-50/70 p-3 text-[12.5px] text-ink">
                    <p className="font-bold text-brand-700">Lịch hẹn chính thức từ đại lý</p>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        <CalendarDays size={12} className="mr-1 inline" />
                        Ngày hẹn chính thức:{' '}
                        <strong>
                          {req.confirmedAppointment.appointmentDate
                            ? formatHcmDateTime(req.confirmedAppointment.appointmentDate)
                            : '—'}
                        </strong>
                      </span>
                      <span>
                        VIN: <strong className="font-mono">{req.confirmedAppointment.vin ?? '—'}</strong>
                      </span>
                      <span>
                        Trạng thái lịch:{' '}
                        <strong>
                          {APPOINTMENT_STATUS_LABELS[req.confirmedAppointment.status] ??
                            req.confirmedAppointment.status}
                        </strong>
                      </span>
                    </div>
                  </div>
                ) : null}

                {req.status === 'REJECTED' ? (
                  <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-800">
                    Lý do từ chối: <strong>{req.rejectionReason || 'Không có ghi chú lý do.'}</strong>
                  </p>
                ) : null}

                {req.status === 'CANCELLED' ? (
                  <p className="mt-3 rounded-xl border border-line bg-white px-3 py-2 text-[12.5px] text-muted">
                    Đã hủy
                    {req.cancellationReason ? ` · Lý do: ${req.cancellationReason}` : ''}
                  </p>
                ) : null}
              </article>
            );
          })}

          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-line pt-3 text-[12px] text-muted">
              <span>
                Trang {page} / {totalPages} ({meta?.total ?? items.length} yêu cầu)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={13} /> Trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Sau <ChevronRight size={13} />
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {cancelTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận hủy yêu cầu lái thử"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-line bg-white p-6 shadow-xl">
            <h3 className="text-lg font-extrabold text-ink">
              Hủy yêu cầu {cancelTarget.requestCode}?
            </h3>
            <p className="mt-1.5 text-[13px] text-muted">
              Chỉ các yêu cầu đang chờ đại lý xác nhận mới có thể hủy.
            </p>
            <label className="mt-4 block text-[12.5px] font-semibold text-ink-2">
              Lý do hủy (không bắt buộc)
              <textarea
                rows={3}
                maxLength={500}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ví dụ: đổi lịch công tác…"
                className="mt-1.5 w-full rounded-2xl border border-line p-3 text-[13px] text-ink outline-none focus:border-ink"
              />
            </label>
            {cancelError ? (
              <p role="alert" className="mt-2 text-[12.5px] font-medium text-red-600">
                {cancelError}
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={cancelMutation.isPending}
                onClick={() => setCancelTarget(null)}
              >
                Đóng
              </Button>
              <Button
                size="sm"
                disabled={cancelMutation.isPending}
                onClick={() => void handleConfirmCancel()}
              >
                {cancelMutation.isPending ? 'Đang hủy…' : 'Xác nhận hủy'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {detailId ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết yêu cầu lái thử"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
        >
          <div className="w-full max-w-lg rounded-3xl border border-line bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
              <h3 className="text-lg font-extrabold text-ink">Chi tiết yêu cầu lái thử</h3>
              <button
                type="button"
                aria-label="Đóng chi tiết"
                onClick={() => setDetailId(null)}
                className="grid size-8 place-items-center rounded-full border border-line text-ink-2 hover:bg-mist"
              >
                <X size={15} />
              </button>
            </div>
            {detailQuery.isPending ? (
              <div className="py-6">
                <Skeleton className="h-28 rounded-2xl" />
              </div>
            ) : detailQuery.isError ? (
              <div role="alert" className="py-4 text-[13px] text-red-700">
                {describeSalesTestDriveError(detailQuery.error, 'Không tải được chi tiết yêu cầu.')}
              </div>
            ) : detailQuery.data ? (
              <dl className="mt-4 space-y-2 text-[13px]">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Mã yêu cầu</dt>
                  <dd className="font-mono font-bold text-ink">{detailQuery.data.requestCode}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Trạng thái yêu cầu</dt>
                  <dd className="font-bold text-ink">{STATUS_META[detailQuery.data.status].label}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Xe đăng ký</dt>
                  <dd className="font-semibold text-ink">
                    {detailQuery.data.modelCode}
                    {detailQuery.data.trimName ? ` · ${detailQuery.data.trimName}` : ''}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Thời gian mong muốn</dt>
                  <dd className="font-semibold text-ink">
                    {formatHcmTime(detailQuery.data.preferredStartAt)} –{' '}
                    {formatHcmTime(detailQuery.data.preferredEndAt)} ·{' '}
                    {formatHcmDate(detailQuery.data.preferredStartAt)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Địa điểm</dt>
                  <dd className="text-right font-semibold text-ink">{detailQuery.data.location}</dd>
                </div>
                {detailQuery.data.confirmedAppointment ? (
                  <div className="flex justify-between gap-4 border-t border-line pt-2">
                    <dt className="text-muted">Lịch hẹn chính thức</dt>
                    <dd className="text-right font-bold text-brand-700">
                      {detailQuery.data.confirmedAppointment.appointmentDate
                        ? formatHcmDateTime(detailQuery.data.confirmedAppointment.appointmentDate)
                        : '—'}{' '}
                      · VIN {detailQuery.data.confirmedAppointment.vin ?? '—'} (
                      {APPOINTMENT_STATUS_LABELS[detailQuery.data.confirmedAppointment.status] ??
                        detailQuery.data.confirmedAppointment.status}
                      )
                    </dd>
                  </div>
                ) : null}
                {detailQuery.data.rejectionReason ? (
                  <div className="flex justify-between gap-4 text-red-700">
                    <dt>Lý do từ chối</dt>
                    <dd className="text-right font-semibold">{detailQuery.data.rejectionReason}</dd>
                  </div>
                ) : null}
                {detailQuery.data.cancellationReason ? (
                  <div className="flex justify-between gap-4 text-muted">
                    <dt>Lý do hủy</dt>
                    <dd className="text-right font-semibold">{detailQuery.data.cancellationReason}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
