import { useMemo, useState } from 'react';
import { CheckCircle2, CircleDollarSign, Handshake, ShieldCheck } from 'lucide-react';
import { jobCards, jobTotal } from '../../data/mock';
import type { JobCard } from '../../data/types';
import { Badge, Button, Card, CardHead, PageHeader } from '@mekong/ui';
import { formatCompact, formatTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';

type PaymentState = 'PENDING' | 'CONFIRMED';

const CHECKLIST = [
  'Đã thu đủ tiền theo hóa đơn quyết toán',
  'Bàn giao chìa khóa, giấy tờ và phụ tùng cũ (nếu có)',
  'Hướng dẫn mốc bảo dưỡng kế tiếp',
  'Xác nhận tình trạng xe và ảnh bàn giao',
  'Khách ký biên bản giao xe',
];

const STATUS_ORDER: Record<string, number> = { PAYMENT_PENDING: 0, COMPLETED: 1, CLOSED: 2 };

const SEED_JOBS = jobCards
  .filter((job) => ['PAYMENT_PENDING', 'COMPLETED', 'CLOSED'].includes(job.status))
  .sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9));

export function HandoverPage() {
  const [jobs, setJobs] = useState<JobCard[]>(SEED_JOBS);
  const [selectedId, setSelectedId] = useState<string | null>(SEED_JOBS.find((job) => job.status === 'PAYMENT_PENDING')?.id ?? SEED_JOBS[0]?.id ?? null);
  const [payments, setPayments] = useState<Record<string, PaymentState>>(() =>
    Object.fromEntries(SEED_JOBS.map((job) => [job.id, job.status === 'PAYMENT_PENDING' ? 'PENDING' : 'CONFIRMED'])),
  );
  const [checks, setChecks] = useState<Record<string, string[]>>({});
  const [flash, setFlash] = useState<string | null>(null);

  const selected = useMemo(() => jobs.find((job) => job.id === selectedId) ?? null, [jobs, selectedId]);
  const checked = selected ? (checks[selected.id] ?? []) : [];
  const payment = selected ? (payments[selected.id] ?? 'PENDING') : 'PENDING';
  const canHandover = Boolean(selected && payment === 'CONFIRMED' && checked.length === CHECKLIST.length && selected.status === 'PAYMENT_PENDING');

  const toggleCheck = (id: string, item: string) =>
    setChecks((current) => {
      const list = current[id] ?? [];
      return { ...current, [id]: list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item] };
    });

  const confirmPayment = (job: JobCard) => {
    setPayments((current) => ({ ...current, [job.id]: 'CONFIRMED' }));
    setFlash(`Đã ghi nhận thanh toán ${formatVND(jobTotal(job))} cho ${job.id} (mô phỏng thu quỹ).`);
    setTimeout(() => setFlash(null), 3500);
  };

  const handover = (job: JobCard) => {
    setJobs((current) => current.map((item) => (item.id === job.id ? { ...item, status: 'COMPLETED' } : item)));
    setFlash(`${job.id} đã bàn giao — trạng thái chuyển COMPLETED và ghi lịch sử.`);
    setTimeout(() => setFlash(null), 4000);
  };

  const waitingPayment = jobs.filter((job) => job.status === 'PAYMENT_PENDING' && payments[job.id] !== 'CONFIRMED').length;
  const readyToHandover = jobs.filter(
    (job) => job.status === 'PAYMENT_PENDING' && payments[job.id] === 'CONFIRMED',
  ).length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
        title="Quyết toán & giao xe"
        sub="Chỉ bàn giao khi đã thu đủ tiền và hoàn tất checklist giao xe."
        actions={
          <>
            <Badge tone="danger" className="px-3 py-1.5 text-[11px]">
              {waitingPayment} chờ thu tiền
            </Badge>
            <Badge tone="success" className="px-3 py-1.5 text-[11px]">
              {readyToHandover} sẵn sàng giao
            </Badge>
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHead title="Xe chờ quyết toán" sub={`${jobs.length} lệnh`} />
          <div className="flex max-h-[640px] flex-col gap-1.5 overflow-y-auto p-2">
            {jobs.map((job) => {
              const pay = payments[job.id] ?? 'PENDING';
              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => setSelectedId(job.id)}
                  className={cn(
                    'rounded-xl border p-3 text-left transition-colors',
                    job.id === selectedId ? 'border-ink bg-mist/60' : 'border-line hover:border-ink/20',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] text-muted">{job.id}</span>
                    <Badge tone={statusOf(job.status).tone}>{statusOf(job.status).label}</Badge>
                  </div>
                  <p className="mt-1 text-[12.5px] font-extrabold text-ink">{job.model}</p>
                  <p className="text-[11px] text-muted">
                    {job.plate} · {job.customer}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[10.5px]">
                    <span className="font-bold text-ink tabular-nums">{formatCompact(jobTotal(job))}</span>
                    <span className={pay === 'CONFIRMED' ? 'font-bold text-emerald-700' : 'font-bold text-red-600'}>
                      {pay === 'CONFIRMED' ? 'Đã thu tiền' : 'Chờ thu tiền'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          {selected ? (
            <>
              <Card>
                <CardHead
                  title={`${selected.id} · ${selected.model}`}
                  sub={`${selected.plate} · ${selected.customer} · hứa trả ${formatTime(selected.promise)}`}
                  action={<Badge tone={statusOf(selected.status).tone}>{statusOf(selected.status).label}</Badge>}
                />
                <div className="flex flex-col gap-2 px-4 py-3 text-[12px]">
                  <div className="flex justify-between">
                    <span className="text-muted">Công lao động</span>
                    <span className="font-semibold tabular-nums">{formatVND(selected.labor)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Phụ tùng</span>
                    <span className="font-semibold tabular-nums">{formatVND(jobTotal(selected) - selected.labor)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between border-t border-line pt-2">
                    <span className="font-extrabold text-ink">Tổng quyết toán</span>
                    <span className="text-[17px] font-extrabold text-ink tabular-nums">{formatVND(jobTotal(selected))}</span>
                  </div>
                </div>
              </Card>

              <Card>
                <CardHead
                  title="Thanh toán"
                  sub="Xác nhận thu tiền thuộc kế toán; trang này chỉ hiển thị trạng thái."
                  action={
                    <Badge tone={payment === 'CONFIRMED' ? 'success' : 'danger'}>
                      {payment === 'CONFIRMED' ? 'Đã thu tiền' : 'Chờ thu tiền'}
                    </Badge>
                  }
                />
                <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <Button
                    variant="outline"
                    disabled={payment === 'CONFIRMED' || selected.status !== 'PAYMENT_PENDING'}
                    onClick={() => confirmPayment(selected)}
                  >
                    <CircleDollarSign size={14} /> Ghi nhận đã thu tiền
                  </Button>
                  <span className="text-[10.5px] text-muted">
                    Mô phỏng — finance-service chưa có API xác nhận thanh toán.
                  </span>
                </div>
              </Card>

              <Card>
                <CardHead title="Checklist giao xe" sub={`${checked.length}/${CHECKLIST.length} mục`} />
                <div className="grid gap-2 p-4 sm:grid-cols-2">
                  {CHECKLIST.map((item) => {
                    const active = checked.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleCheck(selected.id, item)}
                        disabled={selected.status !== 'PAYMENT_PENDING'}
                        className={cn(
                          'flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[11.5px] font-semibold transition-colors disabled:opacity-60',
                          active ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-line bg-white text-muted hover:border-ink/20',
                        )}
                      >
                        <span
                          className={cn(
                            'grid size-4 shrink-0 place-items-center rounded border text-[9px]',
                            active ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line',
                          )}
                        >
                          {active ? '✓' : ''}
                        </span>
                        {item}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
                  <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
                    <ShieldCheck size={12} /> Handover chỉ áp dụng cho Job Card đang PAYMENT_PENDING.
                  </p>
                  <Button disabled={!canHandover} onClick={() => handover(selected)}>
                    <Handshake size={15} /> Xác nhận bàn giao
                  </Button>
                </div>
              </Card>
            </>
          ) : (
            <Card>
              <p className="px-4 py-12 text-center text-[12px] text-muted">Chọn một lệnh để quyết toán.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
