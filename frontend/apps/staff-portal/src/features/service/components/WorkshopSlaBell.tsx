import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Bell, RefreshCw } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { describeWorkshopError, getStaffWorkshopSlaAlerts } from '@mekong/api-client';
import { Badge, cn } from '@mekong/ui';
import {
  hasWorkshopReportAccess,
  slaAlertTargetPath,
  slaAlertTypeLabel,
  slaSeverityBadge,
} from '../workflow/analytics-helpers';

/**
 * Chuông cảnh báo SLA xưởng trên StaffHeader.
 * Chỉ gọi `/api/v1/services/reports/sla-alerts` với tập role nội bộ xưởng để tránh 403 cho role khác.
 */
export function WorkshopSlaBell() {
  const { user, session } = useAuth();
  const isDemoSession = Boolean(session?.accessToken?.startsWith('demo'));
  const canPollSla = hasWorkshopReportAccess(user?.roles) && !isDemoSession;
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const alertsQuery = useQuery({
    queryKey: ['staff-workshop-sla-alerts'],
    queryFn: () => getStaffWorkshopSlaAlerts(),
    enabled: canPollSla,
    staleTime: 30_000,
    refetchInterval: canPollSla ? 60_000 : false,
    retry: false,
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!canPollSla) {
    return (
      <button
        type="button"
        aria-label="Thông báo"
        className="relative grid size-9 place-items-center rounded-full border border-line bg-white text-ink hover:bg-mist"
      >
        <Bell size={15} />
      </button>
    );
  }

  const totalAlerts = alertsQuery.data?.summary.totalAlerts ?? 0;
  const highCount = alertsQuery.data?.summary.highSeverityCount ?? 0;
  const alerts = alertsQuery.data?.alerts ?? [];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={totalAlerts > 0 ? `Cảnh báo SLA xưởng (${totalAlerts})` : 'Cảnh báo SLA xưởng'}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="relative grid size-9 place-items-center rounded-full border border-line bg-white text-ink hover:bg-mist"
      >
        <Bell size={15} />
        {totalAlerts > 0 ? (
          <span
            className={cn(
              'absolute -top-1 -right-1 grid min-w-[18px] place-items-center rounded-full px-1 text-[9.5px] leading-[18px] font-extrabold text-white',
              highCount > 0 ? 'bg-red-600' : 'bg-amber-500',
            )}
          >
            {totalAlerts > 99 ? '99+' : totalAlerts}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Cảnh báo điểm nghẽn và SLA xưởng"
          className="fade-in absolute top-full right-0 z-30 mt-2 w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
            <div>
              <p className="text-[12px] font-extrabold text-ink">Cảnh báo SLA xưởng</p>
              <p className="text-[10.5px] text-muted">
                {alertsQuery.data
                  ? `${totalAlerts} cảnh báo · ${highCount} mức cao`
                  : alertsQuery.isPending
                    ? 'Đang quét…'
                    : 'Chưa có dữ liệu'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Làm mới cảnh báo SLA"
              onClick={() => void alertsQuery.refetch()}
              disabled={alertsQuery.isFetching}
              className="grid size-7 place-items-center rounded-lg border border-line text-muted hover:bg-mist hover:text-ink"
            >
              <RefreshCw size={12} className={alertsQuery.isFetching ? 'animate-spin' : undefined} />
            </button>
          </div>

          <div className="max-h-[340px] divide-y divide-line/70 overflow-y-auto">
            {alertsQuery.isPending ? (
              <p className="px-4 py-8 text-center text-[11.5px] text-muted">Đang quét cảnh báo SLA…</p>
            ) : alertsQuery.isError ? (
              <div className="flex items-start gap-2 px-3.5 py-4 text-[11.5px] text-red-700">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>{describeWorkshopError(alertsQuery.error, 'Không tải được cảnh báo SLA.')}</span>
              </div>
            ) : alerts.length === 0 ? (
              <p className="px-4 py-8 text-center text-[11.5px] text-muted">
                Hiện không có điểm nghẽn hoặc cảnh báo SLA nào.
              </p>
            ) : (
              alerts.slice(0, 8).map((alert, idx) => {
                const severity = slaSeverityBadge(alert.severity);
                const targetPath = slaAlertTargetPath(alert, user);
                const content = (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11.5px] font-bold text-ink">
                        {slaAlertTypeLabel(alert.alertType)}
                      </span>
                      <Badge tone={severity.tone}>{severity.label}</Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[10.5px] text-muted">
                      {alert.referenceCode ?? alert.referenceId ?? '—'}
                      {alert.vin ? ` · ${alert.vin}` : ''} · quá/chờ {alert.overdueHours} giờ
                    </p>
                    {alert.reason ? (
                      <p className="mt-0.5 line-clamp-2 text-[10.5px] text-ink-3">{alert.reason}</p>
                    ) : null}
                  </>
                );
                if (!targetPath) {
                  return (
                    <div key={`${alert.alertType}-${alert.referenceId ?? idx}`} className="px-3.5 py-2.5">
                      {content}
                    </div>
                  );
                }
                return (
                  <Link
                    key={`${alert.alertType}-${alert.referenceId ?? idx}`}
                    to={targetPath}
                    onClick={() => setOpen(false)}
                    className="block px-3.5 py-2.5 transition-colors hover:bg-mist/70"
                  >
                    {content}
                  </Link>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-line bg-mist/40 px-3.5 py-2 text-[11px]">
            <span className="text-muted">Tự động làm mới mỗi 60 giây</span>
            <Link
              to="/staff/service/analytics?tab=sla"
              onClick={() => setOpen(false)}
              className="font-bold text-brand-600 hover:underline"
            >
              Xem toàn bộ →
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
