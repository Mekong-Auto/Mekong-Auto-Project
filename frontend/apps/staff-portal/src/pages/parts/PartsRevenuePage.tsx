import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { Button, PageHeader, formatVND } from '@mekong/ui';
import { PartsApiError } from '@mekong/api-client';
import { fetchPartsRevenue, vietnamDate } from '../../features/parts/services/revenue';

const colors = ['bg-blue-600', 'bg-emerald-600', 'bg-violet-500'];
const number = new Intl.NumberFormat('vi-VN');
const displayDay = (day: string) => day.split('-').reverse().join('/');

export function PartsRevenuePage() {
  const { user, session } = useAuth();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const today = vietnamDate(new Date());
  const invalid = Boolean(from && to && from > to);
  const presets = [
    { label: 'Toàn thời gian', start: '', end: '' },
    { label: 'Hôm nay', start: today, end: today },
    { label: 'Tháng này', start: today.slice(0, 7) + '-01', end: today },
    { label: 'Năm nay', start: today.slice(0, 4) + '-01-01', end: today },
  ];
  const report = useQuery({
    queryKey: ['staff-parts-revenue', user?.id, from, to],
    queryFn: () => fetchPartsRevenue(from, to, session?.accessToken),
    enabled: !invalid,
    retry: false,
    refetchInterval: 60_000,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
    gcTime: 0,
  });
  const data = report.data;
  const period = [from && 'Từ ' + displayDay(from), to && 'đến ' + displayDay(to)]
    .filter(Boolean).join(' ') || 'Toàn thời gian';

  return (
    <div className="staff-parts space-y-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Tổng doanh thu phụ tùng"
        sub="Doanh số theo phiếu bán tại quầy và đơn khách hàng đã hoàn tất."
        actions={
          <Button variant="primary" disabled={invalid || report.isFetching} onClick={() => report.refetch()}>
            <RefreshCw size={15} className={report.isFetching ? 'animate-spin' : ''} /> Đồng bộ
          </Button>
        }
      />
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-white p-4 text-xs">
        <div className="flex flex-wrap gap-1 rounded-xl bg-mist p-1">
          {presets.map(({ label, start, end }) => (
            <button key={label} type="button" aria-pressed={start === from && end === to}
              className="rounded-lg px-3 py-2 font-bold text-ink hover:bg-white aria-pressed:bg-ink aria-pressed:text-white"
              onClick={() => { setFrom(start); setTo(end); }}>
              {label}
            </button>
          ))}
        </div>
        <label className="grid gap-1 font-semibold">Từ ngày
          <input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)}
            className="rounded-lg border border-line px-3 py-2" />
        </label>
        <label className="grid gap-1 font-semibold">Đến ngày
          <input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)}
            className="rounded-lg border border-line px-3 py-2" />
        </label>
      </div>

      {invalid ? (
        <p role="alert" className="text-sm text-red-700">Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.</p>
      ) : report.isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          {report.error instanceof PartsApiError && [401, 403].includes(report.error.status)
            ? 'Vui lòng kiểm tra phiên đăng nhập và quyền xem doanh thu.'
            : 'Không tải được đầy đủ dữ liệu phụ tùng. Hãy bấm Đồng bộ để thử lại.'}
        </div>
      ) : !data ? (
        <p role="status" className="rounded-xl bg-white p-8 text-center text-sm text-muted">Đang tổng hợp doanh thu…</p>
      ) : (
        <>
          <section className="staff-parts-revenue flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-ink p-6 text-white">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-blue-200">{period}</div>
              <div className="my-2 break-words text-3xl font-extrabold tabular-nums">{formatVND(data.total)}</div>
              <p className="text-xs text-blue-100">{number.format(data.count)} chứng từ</p>
            </div>
            <div className="border-l border-white/25 pl-5">
              <p className="text-xs text-blue-100">Bình quân mỗi chứng từ</p>
              <p className="mt-1 text-xl font-bold">{data.count ? formatVND(data.total / data.count) : '—'}</p>
            </div>
          </section>
          <section className="rounded-2xl border border-line bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-extrabold text-ink">Doanh thu theo kênh</h2>
              <span className="text-xs text-muted">Cập nhật lúc {new Date(report.dataUpdatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>
            </div>
            {!data.count && <p className="mt-4 text-sm text-muted">Chưa có giao dịch trong khoảng thời gian này.</p>}
            {data.rows.map((row, i) => {
              const share = data.total ? row.amount / data.total * 100 : 0;
              return (
                <div key={row.label} className="mt-5">
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span className="font-semibold">{row.label} <span className="text-xs font-normal text-muted">· {number.format(row.count)} chứng từ</span></span>
                    <span className="font-bold tabular-nums">{formatVND(row.amount)}
                      <span className="ml-3 inline-block min-w-14 text-right text-xs text-muted">{share.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</span>
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className={'h-full rounded-full ' + colors[i]} style={{ width: share + '%' }} />
                  </div>
                </div>
              );
            })}
          </section>
        </>
      )}
      <p className="text-xs leading-5 text-muted">
        Tính theo ngày lập phiếu tại quầy và ngày hoàn tất đơn khách theo giờ Việt Nam.
        Loại trừ đơn hủy, đơn chưa hoàn tất và giá vốn xuất xưởng. Số liệu chưa đối soát tiền thực thu với Finance.
      </p>
    </div>
  );
}
