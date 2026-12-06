import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, CalendarPlus, FileCheck2, RefreshCw, ShieldCheck } from 'lucide-react';
import { listMyVehicles } from '../services/bookings';
import { listMyWarrantyClaims } from '../services/workshop';
import { describeApiError } from '../lib/api-error';
import { formatDate } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';

type BadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

const claimStatus: Record<string, { label: string; tone: BadgeTone }> = {
  SUBMITTED: { label: 'Chờ hãng duyệt', tone: 'warning' },
  PENDING: { label: 'Chờ hãng duyệt', tone: 'warning' },
  UNDER_REVIEW: { label: 'Hãng đang duyệt', tone: 'warning' },
  APPROVED: { label: 'Được bảo hành', tone: 'success' },
  REJECTED: { label: 'Không được bảo hành', tone: 'danger' },
  PAID: { label: 'Đã hoàn tất', tone: 'success' },
  CLOSED: { label: 'Đã đóng', tone: 'neutral' },
};

/** Câu giải thích theo góc nhìn khách: chi phí phía khách, không phải thanh toán nội bộ hãng–đại lý. */
const claimNote: Record<string, string> = {
  APPROVED: 'Hạng mục này được hãng chi trả, bạn không phải trả phí.',
  REJECTED: 'Bạn cần thanh toán phần này nếu muốn sửa.',
  PAID: 'Hồ sơ đã hoàn tất.',
};

export function WarrantyClaimsPage() {
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['warranty-claims', 'mine'],
    queryFn: listMyWarrantyClaims,
    retry: false,
  });
  const { data: vehicles } = useQuery({
    queryKey: ['my-vehicles'],
    queryFn: listMyVehicles,
    retry: false,
  });

  const vehicleByVin = new Map((vehicles ?? []).map((vehicle) => [vehicle.vin, vehicle]));
  const claims = [...(data ?? [])].sort((a, b) =>
    (b.claimDate ?? '').localeCompare(a.claimDate ?? ''),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Hồ sơ bảo hành
          </h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted">
            Hồ sơ do đại lý lập khi tiếp nhận xe. Bạn theo dõi kết quả duyệt và chi phí phát sinh (nếu có) tại đây.
          </p>
        </div>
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

      <div className="flex flex-col gap-3 rounded-3xl border border-line bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-2xl bg-mist text-ink">
            <CalendarPlus size={16} />
          </span>
          <p className="text-[12.5px] leading-relaxed text-ink-2">
            <span className="font-semibold text-ink">Muốn mở hồ sơ bảo hành mới?</span> Đặt lịch “Triệu hồi / Bảo
            hành” để cố vấn kiểm tra xe và lập hồ sơ gửi hãng.
          </p>
        </div>
        <Link
          to="/customer/service-bookings"
          className={buttonStyles({ variant: 'outline', size: 'sm', className: 'shrink-0 self-start sm:self-auto' })}
        >
          Đặt lịch <ArrowRight size={14} />
        </Link>
      </div>

      {isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : isError ? (
        <div className="rounded-4xl border border-line bg-white p-8 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertTriangle size={20} />
          </span>
          <h2 className="mt-4 text-xl font-extrabold text-ink">Chưa tải được hồ sơ bảo hành</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            {describeApiError(error, 'Vui lòng thử lại sau hoặc gọi hotline 1900 6868.')}
          </p>
          <Button size="sm" className="mt-5" onClick={() => refetch()}>
            <RefreshCw size={14} /> Thử lại
          </Button>
        </div>
      ) : claims.length === 0 ? (
        <div className="rounded-4xl border border-line bg-white p-8 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-mist text-muted">
            <FileCheck2 size={20} />
          </span>
          <h2 className="mt-4 text-xl font-extrabold text-ink">Chưa có hồ sơ bảo hành</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            Khi xe được xử lý theo chế độ bảo hành, hồ sơ sẽ xuất hiện tại đây kèm kết quả duyệt của hãng.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/customer/service-bookings" className={buttonStyles({ size: 'sm' })}>
              <CalendarPlus size={14} /> Đặt lịch kiểm tra
            </Link>
            <Link to="/customer/vin-lookup" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
              <ShieldCheck size={14} /> Tra cứu triệu hồi
            </Link>
          </div>
        </div>
      ) : (
        <ol className="space-y-3">
          {claims.map((claim) => {
            const meta = claimStatus[claim.status ?? ''] ?? {
              label: claim.status || 'Đang cập nhật',
              tone: 'neutral' as BadgeTone,
            };
            const vehicle = vehicleByVin.get(claim.vin);
            const model = [vehicle?.brand, vehicle?.model].filter(Boolean).join(' ');
            const note = claimNote[claim.status ?? ''];
            return (
              <li key={claim.id} className="rounded-4xl border border-line bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-mist text-ink">
                      <FileCheck2 size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[13.5px] font-bold text-ink">Hồ sơ #{claim.id}</p>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>
                      <p className="mt-1 text-[12px] text-muted">
                        <span className="font-mono">{claim.vin}</span>
                        {model ? ` · ${model}${vehicle?.licensePlate ? ` ${vehicle.licensePlate}` : ''}` : ''}
                      </p>
                    </div>
                  </div>
                  {claim.claimDate ? (
                    <span className="text-[11.5px] text-muted tabular-nums">{formatDate(claim.claimDate)}</span>
                  ) : null}
                </div>
                {claim.issueDescription || note ? (
                  <div className="mt-3 rounded-2xl bg-mist px-4 py-3">
                    {claim.issueDescription ? (
                      <p className="text-[12.5px] leading-relaxed text-ink-2">{claim.issueDescription}</p>
                    ) : null}
                    {note ? (
                      <p
                        className={
                          claim.issueDescription
                            ? 'mt-1.5 border-t border-line pt-1.5 text-[11.5px] font-semibold text-muted'
                            : 'text-[11.5px] font-semibold text-muted'
                        }
                      >
                        {note}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
