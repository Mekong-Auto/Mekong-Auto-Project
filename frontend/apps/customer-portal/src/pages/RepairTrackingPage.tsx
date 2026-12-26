import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  Check,
  ClipboardList,
  Phone,
  RefreshCw,
  UserRound,
  Wrench,
  X,
} from 'lucide-react';
import { getJobCard } from '../services/account';
import { approveQuote, decideTaskApproval, rejectQuote } from '../services/workshop';
import { usePreferredVin } from '../lib/use-preferred-vin';
import { describeApiError } from '../lib/api-error';
import { cn } from '../lib/cn';
import { formatDateTime, formatNumber, formatVND } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { NoVehicleState } from '../components/customer/NoVehicleState';

const taskStatusLabel: Record<string, string> = {
  PENDING: 'Chờ thực hiện',
  DISPATCHED: 'Đã phân công',
  IN_PROGRESS: 'Đang thực hiện',
  PAUSED: 'Tạm dừng',
  FINISHED: 'Hoàn thành',
  CANCELLED: 'Đã huỷ',
};

type BadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

const statusMeta: Record<string, { label: string; tone: BadgeTone }> = {
  INTAKE: { label: 'Đã tiếp nhận', tone: 'neutral' },
  INSPECTING: { label: 'Đang kiểm tra xe', tone: 'warning' },
  QUOTED: { label: 'Chờ duyệt báo giá', tone: 'warning' },
  CUSTOMER_APPROVED: { label: 'Đã duyệt báo giá', tone: 'brand' },
  IN_PROGRESS: { label: 'Đang sửa chữa', tone: 'brand' },
  WAITING_PARTS: { label: 'Chờ phụ tùng', tone: 'danger' },
  QC_PENDING: { label: 'Chờ nghiệm thu', tone: 'warning' },
  QC_PASSED: { label: 'Đạt QC', tone: 'success' },
  PAYMENT_PENDING: { label: 'Chờ thanh toán', tone: 'warning' },
  INSPECTION_COMPLETED: { label: 'Hoàn tất kiểm tra', tone: 'success' },
  COMPLETED: { label: 'Hoàn tất', tone: 'success' },
  CLOSED: { label: 'Đã đóng', tone: 'neutral' },
  CANCELLED: { label: 'Đã huỷ', tone: 'danger' },
};

const quoteBadge: Record<string, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: 'Bản nháp', tone: 'neutral' },
  SENT_TO_CUSTOMER: { label: 'Chờ duyệt', tone: 'warning' },
  PARTIALLY_APPROVED: { label: 'Chờ duyệt', tone: 'warning' },
  APPROVED: { label: 'Đã duyệt', tone: 'success' },
  REJECTED: { label: 'Đã từ chối', tone: 'danger' },
};

export function RepairTrackingPage() {
  const [params] = useSearchParams();
  const { vin, isPending: vinPending, isError: vinError } = usePreferredVin(params.get('vin'));

  const {
    data: jobCard,
    isPending,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['job-card', vin ?? 'none'],
    queryFn: () => getJobCard(vin!),
    enabled: Boolean(vin),
    retry: false,
    // Khi xe đang sửa, chờ phụ tùng hoặc chờ QC (dữ liệu thật từ API), tự cập nhật mỗi 30 giây.
    refetchInterval: (query) => {
      const data = query.state.data as { status?: string; source?: string } | null | undefined;
      if (data?.source !== 'api') return false;
      const status = data.status;
      return status === 'IN_PROGRESS' || status === 'WAITING_PARTS' || status === 'QC_PENDING'
        ? 30_000
        : false;
    },
  });
  const [pending, setPending] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [actionError, setActionError] = useState('');
  const [rejectingTask, setRejectingTask] = useState<string | null>(null);
  const [taskRejectReason, setTaskRejectReason] = useState('');
  const [taskPending, setTaskPending] = useState<string | null>(null);
  const [taskError, setTaskError] = useState('');

  const decideQuote = async (action: 'APPROVE' | 'REJECT') => {
    if (!jobCard?.quote.id || !jobCard.quote.canApprove) return;
    setPending(action);
    setActionError('');
    try {
      if (action === 'APPROVE') await approveQuote(jobCard.quote.id);
      else await rejectQuote(jobCard.quote.id);
      await refetch();
    } catch (nextError) {
      setActionError(describeApiError(nextError, 'Không gửi được yêu cầu, vui lòng thử lại.'));
    } finally {
      setPending(null);
    }
  };

  const approveTask = async (taskId: string) => {
    if (!jobCard?.id) return;
    setTaskPending(taskId);
    setTaskError('');
    try {
      await decideTaskApproval(jobCard.id, taskId, 'APPROVED');
      await refetch();
    } catch (nextError) {
      setTaskError(describeApiError(nextError, 'Không gửi được quyết định, vui lòng thử lại.'));
    } finally {
      setTaskPending(null);
    }
  };

  const rejectTask = async () => {
    if (!jobCard?.id || !rejectingTask || taskRejectReason.trim().length === 0) return;
    setTaskPending(rejectingTask);
    setTaskError('');
    try {
      await decideTaskApproval(jobCard.id, rejectingTask, 'REJECTED', taskRejectReason.trim());
      setRejectingTask(null);
      setTaskRejectReason('');
      await refetch();
    } catch (nextError) {
      setTaskError(describeApiError(nextError, 'Không gửi được quyết định, vui lòng thử lại.'));
    } finally {
      setTaskPending(null);
    }
  };

  if (vinPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (!vin) {
    return vinError ? (
      <div className="rounded-4xl border border-line bg-white p-8 text-center">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <AlertTriangle size={20} />
        </span>
        <h1 className="mt-4 text-xl font-extrabold text-ink">Chưa tải được danh sách xe</h1>
        <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
          Vui lòng tải lại trang hoặc gọi hotline 1900 6868.
        </p>
      </div>
    ) : (
      <NoVehicleState />
    );
  }

  if (isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-4xl border border-line bg-white p-8 text-center">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <AlertTriangle size={20} />
        </span>
        <h1 className="mt-4 text-xl font-extrabold text-ink">Chưa tải được hồ sơ sửa chữa</h1>
        <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
          {describeApiError(
            error,
            `Không tìm thấy hồ sơ sửa chữa cho xe ${vin} trong tài khoản của bạn. Vui lòng thử lại hoặc gọi hotline 1900 6868.`,
          )}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={() => refetch()}>
            <RefreshCw size={14} /> Thử lại
          </Button>
          <Link to={`/customer/service-bookings?vin=${vin}`} className={buttonStyles({ variant: 'outline', size: 'sm' })}>
            Đặt lịch dịch vụ
          </Link>
        </div>
      </div>
    );
  }

  if (!jobCard) {
    return (
      <div className="rounded-4xl border border-line bg-white p-8 text-center">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-mist text-muted">
          <ClipboardList size={20} />
        </span>
        <h1 className="mt-4 text-xl font-extrabold text-ink">Chưa có lệnh sửa chữa</h1>
        <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
          VIN <span className="font-mono font-semibold text-ink">{vin}</span> chưa có hồ sơ sửa chữa
          tại xưởng. Khi cố vấn tiếp nhận xe, tiến độ sẽ xuất hiện tại đây.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link to={`/customer/service-bookings?vin=${vin}`} className={buttonStyles({ size: 'sm' })}>
            Đặt lịch dịch vụ
          </Link>
          <Link to="/customer/vin-lookup" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
            Tra cứu VIN khác
          </Link>
        </div>
      </div>
    );
  }

  const currentStatus = statusMeta[jobCard.status] ?? statusMeta.INTAKE;
  const currentQuoteBadge = jobCard.quote.status
    ? quoteBadge[jobCard.quote.status]
    : undefined;

  const approvedBase = [...(jobCard.quoteHistory ?? [])]
    .filter((round) => round.status === 'APPROVED')
    .sort((a, b) => b.version - a.version)[0];
  const showFollowUp =
    Boolean(approvedBase) &&
    Boolean(jobCard.hasQuote) &&
    !jobCard.quote.approved &&
    (jobCard.quote.status === 'SENT_TO_CUSTOMER' || jobCard.quote.status === 'PARTIALLY_APPROVED');
  const followUpDelta = approvedBase ? jobCard.quote.total - approvedBase.total : 0;

  const currentIndex = Math.max(
    0,
    jobCard.stages.findIndex((stage) => stage.key === jobCard.currentStage),
  );
  const progress = Math.round((currentIndex / (jobCard.stages.length - 1)) * 100);
  const doneTasks = jobCard.tasks.filter((task) => task.status === 'FINISHED').length;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-4xl border border-line bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge tone={currentStatus.tone}>
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-current" />
                </span>
                {currentStatus.label}
              </Badge>
              <span className="text-[11.5px] text-muted">
                Cập nhật {formatDateTime(jobCard.updatedAt)}
              </span>
              {jobCard.source === 'api' &&
              (jobCard.status === 'IN_PROGRESS' ||
                jobCard.status === 'WAITING_PARTS' ||
                jobCard.status === 'QC_PENDING') ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-brand-600">
                  <span className="relative flex size-1.5">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-500 opacity-60" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-brand-500" />
                  </span>
                  Tự động cập nhật mỗi 30 giây
                </span>
              ) : null}
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              {jobCard.number}
            </h1>
            <p className="mt-1 text-[13px] text-muted">
              {jobCard.model} · {jobCard.plate}
              {jobCard.mileage !== undefined ? ` · ${formatNumber(jobCard.mileage)} km` : ''}
            </p>
            {jobCard.source === 'api' ? null : (
              <p className="mt-1 text-[10.5px] font-semibold tracking-wide text-muted/80 uppercase">
                Dữ liệu demo — backend chưa kết nối
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              className={buttonStyles({ variant: 'outline', size: 'sm' })}
              disabled={isFetching}
            >
              <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
              Làm mới
            </button>
            {jobCard.advisor.phone ? (
              <a
                href={`tel:${jobCard.advisor.phone.replace(/\s/g, '')}`}
                className={buttonStyles({ size: 'sm' })}
              >
                <Phone size={14} />
                Gọi cố vấn
              </a>
            ) : null}
          </div>
        </div>

        <div className="mt-6">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-semibold text-ink">Tiến độ tổng thể</span>
            <span className="text-muted tabular-nums">{progress}%</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-mist-2">
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-400 transition-all duration-700"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-5 sm:grid-cols-4">
          {[
            { label: 'Khoang', value: jobCard.bay, icon: Wrench },
            {
              label: 'Dự kiến xong',
              value: jobCard.eta ? formatDateTime(jobCard.eta).split(' · ')[0] : 'Chưa cập nhật',
              icon: CalendarClock,
            },
            {
              label: 'Hạng mục',
              value:
                jobCard.tasks.length > 0
                  ? `${doneTasks}/${jobCard.tasks.length} hoàn thành`
                  : 'Chưa cập nhật',
              icon: ClipboardList,
            },
            { label: 'Cố vấn', value: jobCard.advisor.name, icon: UserRound },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label}>
                <dt className="flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.08em] text-muted uppercase">
                  <Icon size={12} />
                  {item.label}
                </dt>
                <dd className="mt-1 text-[13px] font-bold text-ink">{item.value}</dd>
              </div>
            );
          })}
        </dl>
      </div>

      {jobCard.status === 'WAITING_PARTS' ? (
        <div className="flex items-start gap-3 rounded-3xl border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
          <div>
            <p className="text-[13px] font-bold text-amber-900">Xe đang chờ phụ tùng</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-amber-800/90">
              Xưởng đang chờ phụ tùng về kho để tiếp tục thi công. Khi phụ tùng sẵn sàng, tiến độ sẽ tự động
              chuyển lại sang Đang sửa chữa; bạn có thể gọi cố vấn dịch vụ để biết lịch dự kiến.
            </p>
          </div>
        </div>
      ) : null}

      {jobCard.status === 'CANCELLED' ? (
        <div className="flex items-start gap-3 rounded-3xl border border-red-200 bg-red-50 p-4">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-red-600" />
          <div>
            <p className="text-[13px] font-bold text-red-800">Lệnh sửa chữa đã huỷ</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-red-700/85">
              {jobCard.cancelledReason?.trim() ||
                'Vui lòng liên hệ cố vấn dịch vụ để biết thêm chi tiết hoặc đặt lịch mới.'}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        {/* Timeline */}
        <div className="rounded-4xl border border-line bg-white p-6">
          <h2 className="text-[15px] font-bold text-ink">Hành trình của xe</h2>
          <ol className="mt-5">
            {jobCard.stages.map((stage, index) => {
              const state = index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'todo';
              const isLast = index === jobCard.stages.length - 1;
              return (
                <li key={stage.key} className="relative pb-5 pl-9 last:pb-0">
                  {!isLast ? (
                    <span
                      className={cn(
                        'absolute top-6 left-[11px] h-full w-px',
                        state === 'done' ? 'bg-ink/25' : 'bg-line',
                      )}
                    />
                  ) : null}
                  <span
                    className={cn(
                      'absolute top-0.5 left-0 inline-flex size-6 items-center justify-center rounded-full text-[10px] font-bold ring-4 ring-white',
                      state === 'done' && 'bg-ink text-white',
                      state === 'current' && 'bg-brand-600 text-white',
                      state === 'todo' && 'bg-mist text-muted',
                    )}
                  >
                    {state === 'done' ? <Check size={12} strokeWidth={3} /> : index + 1}
                  </span>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p
                      className={cn(
                        'text-[13.5px] font-bold',
                        state === 'todo' ? 'text-muted' : 'text-ink',
                      )}
                    >
                      {stage.label}
                    </p>
                    {stage.at ? (
                      <span className="text-[11px] text-muted tabular-nums">
                        {formatDateTime(stage.at)}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{stage.description}</p>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="space-y-4">
          {/* Quote */}
          <div className="rounded-4xl border border-line bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-ink">Báo giá dịch vụ</h2>
              <Badge tone={currentQuoteBadge?.tone ?? 'neutral'}>
                {currentQuoteBadge?.tone === 'success' ? <BadgeCheck size={12} /> : null}
                {currentQuoteBadge?.label ?? 'Chưa có'}
              </Badge>
            </div>

            {jobCard.hasQuote ? (
              <dl className="mt-4 space-y-2 text-[13px]">
                <div className="flex justify-between">
                  <dt className="text-muted">Công sửa chữa</dt>
                  <dd className="font-semibold text-ink tabular-nums">{formatVND(jobCard.quote.labor)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Phụ tùng</dt>
                  <dd className="font-semibold text-ink tabular-nums">{formatVND(jobCard.quote.parts)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Thuế VAT (10%)</dt>
                  <dd className="font-semibold text-ink tabular-nums">{formatVND(jobCard.quote.tax)}</dd>
                </div>
                <div className="flex justify-between border-t border-line pt-3">
                  <dt className="font-semibold text-ink">Tổng cộng</dt>
                  <dd className="text-[15px] font-extrabold text-ink tabular-nums">
                    {formatVND(jobCard.quote.total)}
                  </dd>
                </div>
              </dl>
            ) : null}

            {showFollowUp && approvedBase ? (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-900">
                <p className="font-bold">
                  Bạn đã duyệt báo giá gốc v{approvedBase.version} ({formatVND(approvedBase.total)}).
                </p>
                <p className="mt-1">
                  Vòng mới đang chờ duyệt là bản phát sinh/điều chỉnh — chênh lệch so với bản gốc:{' '}
                  <span className="font-bold tabular-nums">
                    {followUpDelta >= 0 ? '+' : '−'}
                    {formatVND(Math.abs(followUpDelta))}
                  </span>
                  . Bản gốc giữ nguyên; duyệt vòng này để xưởng thực hiện phần thay đổi.
                </p>
              </div>
            ) : null}

            {jobCard.quote.approvedAt ? (
              <p className="mt-3 text-[11.5px] text-muted">
                Bạn đã phê duyệt lúc {formatDateTime(jobCard.quote.approvedAt)}.
              </p>
            ) : null}

            {!jobCard.hasQuote ? (
              <p className="mt-3 rounded-2xl bg-mist px-3 py-2 text-[12px] text-muted">
                Cố vấn chưa gửi báo giá cho xe này.
              </p>
            ) : jobCard.quote.approved ? null : jobCard.quote.canApprove ? (
              <div className="mt-4 flex gap-2">
                <Button size="sm" disabled={pending !== null} onClick={() => decideQuote('APPROVE')}>
                  <Check size={14} /> {pending === 'APPROVE' ? 'Đang gửi…' : 'Duyệt báo giá'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending !== null}
                  onClick={() => decideQuote('REJECT')}
                >
                  <X size={14} /> {pending === 'REJECT' ? 'Đang gửi…' : 'Từ chối'}
                </Button>
              </div>
            ) : (
              <p className="mt-3 rounded-2xl bg-mist px-3 py-2 text-[12px] leading-relaxed text-muted">
                {jobCard.quote.status === 'REJECTED'
                  ? 'Bạn đã từ chối báo giá này. Cố vấn sẽ liên hệ để thống nhất lại hạng mục.'
                  : 'Cố vấn đang hoàn thiện báo giá và sẽ gửi bạn duyệt khi sẵn sàng.'}
              </p>
            )}
            {actionError ? <p className="mt-2 text-[11.5px] text-red-600">{actionError}</p> : null}
          </div>

          {/* Advisor */}
          <div className="rounded-4xl bg-ink p-6 text-white">
            <p className="text-[11px] font-bold tracking-[0.16em] text-white/45 uppercase">Cố vấn dịch vụ</p>
            <p className="mt-2 text-lg font-extrabold tracking-tight">{jobCard.advisor.name}</p>
            <p className="mt-1 text-[12.5px] text-white/60">
              {jobCard.advisor.phone ?? 'Số điện thoại đang cập nhật'}
            </p>
            {jobCard.advisor.phone ? (
              <a
                href={`tel:${jobCard.advisor.phone.replace(/\s/g, '')}`}
                className={buttonStyles({ variant: 'light', full: true, className: 'mt-4' })}
              >
                <Phone size={15} /> Liên hệ ngay
              </a>
            ) : (
              <a
                href="tel:19006868"
                className={buttonStyles({ variant: 'light', full: true, className: 'mt-4' })}
              >
                <Phone size={15} /> Gọi hotline 1900 6868
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Tasks */}
      <div className="rounded-4xl border border-line bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-ink">Hạng mục công việc</h2>
          <span className="text-[12px] text-muted">
            {jobCard.tasks.length > 0 ? `${doneTasks}/${jobCard.tasks.length} hoàn thành` : 'Chưa cập nhật'}
          </span>
        </div>

        <div className="mt-4 divide-y divide-line">
          {jobCard.tasks.length === 0 ? (
            <p className="py-6 text-center text-[12px] text-muted">
              Xưởng chưa cập nhật hạng mục cho xe này.
            </p>
          ) : null}
          {jobCard.tasks.map((task) => {
            const needsApproval = task.approvalStatus === 'PENDING_APPROVAL';
            return (
              <div key={task.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        'inline-flex size-8 shrink-0 items-center justify-center rounded-full',
                        task.status === 'FINISHED'
                          ? 'bg-emerald-50 text-emerald-600'
                          : task.status === 'IN_PROGRESS'
                            ? 'bg-brand-50 text-brand-600'
                            : 'bg-mist text-muted',
                      )}
                    >
                      {task.status === 'FINISHED' ? <Check size={14} /> : <Wrench size={14} />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-ink">{task.name}</p>
                      <p className="text-[11.5px] text-muted">
                        {[
                          task.technician,
                          task.bay,
                          task.hours > 0 ? `${task.hours} giờ công` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Chưa phân công'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {needsApproval ? <Badge tone="warning">Cần bạn duyệt</Badge> : null}
                    {task.approvalStatus === 'REJECTED' ? <Badge tone="danger">Bạn đã từ chối</Badge> : null}
                    {task.approvalStatus === 'APPROVED' ? <Badge tone="success">Bạn đã duyệt</Badge> : null}
                    <Badge
                      tone={
                        task.status === 'FINISHED' ? 'success' : task.status === 'IN_PROGRESS' ? 'brand' : 'neutral'
                      }
                    >
                      {taskStatusLabel[task.status] ?? task.status}
                    </Badge>
                  </div>
                </div>

                {needsApproval &&
                !['COMPLETED', 'CLOSED', 'CANCELLED', 'PAYMENT_PENDING', 'INSPECTION_COMPLETED'].includes(
                  jobCard.status,
                ) &&
                task.status !== 'CANCELLED' &&
                task.status !== 'FINISHED' ? (
                  rejectingTask === task.id ? (
                    <div className="mt-3 grid gap-2 rounded-2xl border border-line p-3">
                      <p className="text-[11.5px] font-semibold text-ink">
                        Cho xưởng biết lý do bạn chưa đồng ý hạng mục này
                      </p>
                      <textarea
                        value={taskRejectReason}
                        onChange={(event) => setTaskRejectReason(event.target.value)}
                        maxLength={1000}
                        rows={2}
                        placeholder="Ví dụ: chưa cần thay phụ tùng này, muốn kiểm tra thêm…"
                        className="w-full rounded-xl border border-line bg-white px-3 py-2 text-[12.5px] text-ink placeholder:text-muted/60 focus:border-ink focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRejectingTask(null);
                            setTaskRejectReason('');
                          }}
                        >
                          Huỷ
                        </Button>
                        <Button
                          size="sm"
                          disabled={!taskRejectReason.trim() || taskPending === task.id}
                          onClick={rejectTask}
                        >
                          {taskPending === task.id ? 'Đang gửi…' : 'Gửi từ chối'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" disabled={taskPending === task.id} onClick={() => approveTask(task.id)}>
                        <Check size={14} /> {taskPending === task.id ? 'Đang gửi…' : 'Đồng ý hạng mục'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={taskPending === task.id}
                        onClick={() => {
                          setRejectingTask(task.id);
                          setTaskRejectReason('');
                        }}
                      >
                        <X size={14} /> Từ chối
                      </Button>
                    </div>
                  )
                ) : null}
              </div>
            );
          })}
        </div>

        {taskError ? <p className="mt-3 text-[11.5px] text-red-600">{taskError}</p> : null}

        <div className="mt-4 rounded-2xl bg-mist p-4 text-[12.5px] leading-relaxed text-muted">
          {jobCard.tasks.some(
            (task) =>
              task.approvalStatus === 'PENDING_APPROVAL' &&
              task.status !== 'CANCELLED' &&
              task.status !== 'FINISHED',
          )
            ? 'Hạng mục đang chờ bạn duyệt sẽ được xưởng tạm giữ cho tới khi bạn đồng ý hoặc từ chối. '
            : ''}
          Bạn sẽ nhận thông báo khi xe chuyển sang bước nghiệm thu QC. Nếu cần thay đổi, hãy gọi cố vấn trước
          khi quá trình sửa chữa hoàn tất.
          <Link to="/customer/service-bookings" className="ml-1 font-semibold text-brand-600">
            Đặt thêm lịch hẹn
          </Link>
        </div>
      </div>
    </div>
  );
}
