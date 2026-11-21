import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarCheck,
  CalendarPlus,
  Gauge,
  RefreshCw,
  Wrench,
  X,
} from 'lucide-react';
import { cancelAppointment, listMyAppointments, type CustomerAppointment } from '../services/bookings';
import { formatDateTime, formatNumber } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';

type BadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

const statusMeta: Record<string, { label: string; tone: BadgeTone }> = {
  BOOKED: { label: 'Đã đặt lịch', tone: 'brand' },
  ARRIVED: { label: 'Xe đã đến xưởng', tone: 'success' },
  RESCHEDULED: { label: 'Đã dời lịch', tone: 'warning' },
  CANCELLED: { label: 'Đã huỷ', tone: 'danger' },
};

const serviceTypeLabel: Record<string, string> = {
  PERIODIC_MAINTENANCE: 'Bảo dưỡng định kỳ',
  RECALL: 'Xử lý triệu hồi',
  GENERAL_REPAIR: 'Sửa chữa chung',
};

export function MyBookingsPage() {
  const { data, isPending, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['my-appointments'],
    queryFn: listMyAppointments,
    retry: false,
  });

  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const cancel = async (appointment: CustomerAppointment) => {
    setCancellingId(appointment.id);
    setActionError('');
    try {
      await cancelAppointment(appointment.id);
      await refetch();
    } catch (nextError) {
      setActionError(
        nextError instanceof Error ? nextError.message : 'Không huỷ được lịch hẹn, vui lòng thử lại.',
      );
    } finally {
      setCancellingId(null);
      setConfirmingId(null);
    }
  };

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">Hồ sơ của tôi</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          Lịch hẹn của tôi
        </h1>
        <p className="mt-2 text-[13.5px] text-muted">
          Theo dõi lịch hẹn dịch vụ đã đặt, huỷ khi cần hoặc đặt thêm lịch mới.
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
        <Link to="/customer/service-bookings" className={buttonStyles({ size: 'sm' })}>
          <CalendarPlus size={14} />
          Đặt lịch mới
        </Link>
      </div>
    </div>
  );

  if (isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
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
          <h2 className="mt-4 text-xl font-extrabold text-ink">Chưa tải được lịch hẹn</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            {error instanceof Error ? error.message : 'Vui lòng thử lại sau hoặc gọi hotline 1900 6868.'}
          </p>
          <Button size="sm" className="mt-5" onClick={() => refetch()}>
            <RefreshCw size={14} /> Thử lại
          </Button>
        </div>
      </div>
    );
  }

  const appointments = data ?? [];

  return (
    <div className="space-y-4">
      {header}

      {actionError ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] font-medium text-red-700">
          {actionError}
        </p>
      ) : null}

      {appointments.length === 0 ? (
        <div className="rounded-4xl border border-line bg-white p-8 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-mist text-muted">
            <CalendarCheck size={20} />
          </span>
          <h2 className="mt-4 text-xl font-extrabold text-ink">Chưa có lịch hẹn nào</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            Khi bạn đặt lịch bảo dưỡng hoặc sửa chữa, lịch hẹn sẽ xuất hiện tại đây kèm trạng thái mới nhất.
          </p>
          <Link to="/customer/service-bookings" className={buttonStyles({ size: 'sm', className: 'mt-5' })}>
            <CalendarPlus size={14} /> Đặt lịch dịch vụ
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {appointments.map((appointment) => {
            const status = statusMeta[appointment.status] ?? {
              label: appointment.status,
              tone: 'neutral' as BadgeTone,
            };
            const canCancel = appointment.status === 'BOOKED';
            const confirming = confirmingId === appointment.id;
            const cancelling = cancellingId === appointment.id;

            return (
              <li
                key={appointment.id}
                className="rounded-4xl border border-line bg-white p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={status.tone}>{status.label}</Badge>
                      <span className="text-[11.5px] text-muted">
                        {serviceTypeLabel[appointment.serviceType] ?? appointment.serviceType}
                      </span>
                      {appointment.appointmentCode ? (
                        <span className="font-mono text-[11px] text-muted">
                          {appointment.appointmentCode}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-3 text-[17px] font-extrabold tracking-tight text-ink">
                      {formatDateTime(appointment.appointmentDate)}
                    </p>
                    <p className="mt-1 text-[12.5px] text-muted">
                      VIN <span className="font-mono font-semibold text-ink">{appointment.vin}</span>
                      {appointment.licensePlate ? ` · ${appointment.licensePlate}` : ''}
                      {appointment.mileageMilestone
                        ? ` · ${formatNumber(appointment.mileageMilestone)} km`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {appointment.status === 'ARRIVED' ? (
                      <Link
                        to={`/customer/repair-tracking?vin=${appointment.vin}`}
                        className={buttonStyles({ variant: 'outline', size: 'sm' })}
                      >
                        <Wrench size={14} />
                        Theo dõi sửa chữa
                      </Link>
                    ) : null}
                    {canCancel && !confirming ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setActionError('');
                          setConfirmingId(appointment.id);
                        }}
                      >
                        <X size={14} />
                        Huỷ lịch
                      </Button>
                    ) : null}
                    {confirming ? (
                      <div className="flex items-center gap-2 rounded-full bg-mist px-2 py-1">
                        <span className="pl-2 text-[12px] font-semibold text-ink">Huỷ lịch này?</span>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={cancelling}
                          onClick={() => cancel(appointment)}
                        >
                          {cancelling ? 'Đang huỷ…' : 'Xác nhận'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={cancelling}
                          onClick={() => setConfirmingId(null)}
                        >
                          Giữ lại
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-3xl bg-mist px-4 py-3 text-[12.5px] text-muted">
        <Gauge size={14} className="text-muted" />
        Cần đổi giờ hoặc thêm hạng mục? Gọi hotline
        <a href="tel:19006868" className="font-semibold text-ink">
          1900 6868
        </a>
        để cố vấn hỗ trợ.
      </div>
    </div>
  );
}
