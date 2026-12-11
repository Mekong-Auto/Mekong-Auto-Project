import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CircleDollarSign, FileText, Handshake, Lock, ShieldCheck } from 'lucide-react';
import {
  checkoutStaffJobCard,
  describeWorkshopError,
  getStaffVehicle,
  handoverStaffJobCard,
  listStaffJobCards,
  listStaffQuotations,
  updateStaffJobCardStatus,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, PageHeader } from '@mekong/ui';
import { formatDateTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { VERIFY_BRANCH_LABEL } from '../../features/service/workflow/warranty-recall';
import { parseFlowMeta } from '../../features/service/workflow/reception-flow';
import { cn } from '@mekong/ui';

type PaymentState = 'PENDING' | 'CONFIRMED';

const CHECKLIST = [
  'Đã thu đủ tiền theo hóa đơn quyết toán',
  'Bàn giao chìa khóa, giấy tờ và phụ tùng cũ (nếu có)',
  'Hướng dẫn mốc bảo dưỡng kế tiếp',
  'Xác nhận tình trạng xe và ảnh bàn giao',
  'Khách ký biên bản giao xe',
];

const VISIBLE_STATUSES = ['QC_PASSED', 'PAYMENT_PENDING', 'COMPLETED', 'CLOSED'];
const STATUS_ORDER: Record<string, number> = { QC_PASSED: 0, PAYMENT_PENDING: 1, COMPLETED: 2, CLOSED: 3 };

/** Job Card bảo hành/triệu hồi không có phát sinh khách trả: không lập hóa đơn/thu tiền. */
function isPolicyBilling(initialSymptoms?: string | null): boolean {
  const meta = parseFlowMeta(initialSymptoms).meta;
  return Boolean(meta.verifyBranch) && meta.customerPayExtras !== true;
}

function VehicleLabel({ vin }: { vin: string }) {  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', vin],
    queryFn: () => getStaffVehicle(vin),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  return <>{vehicleQuery.data?.model ?? 'Xe'}</>;
}

export function HandoverPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Finance chưa có API xác nhận thu tiền — đây là trạng thái mô phỏng trong phiên làm việc.
  const [payments, setPayments] = useState<Record<string, PaymentState>>({});
  const [invoices, setInvoices] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<Record<string, string[]>>({});
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['staff-job-cards'],
    queryFn: () => listStaffJobCards(),
    staleTime: 15_000,
  });
  const jobs = useMemo(
    () =>
      (jobsQuery.data ?? [])
        .filter((job) => VISIBLE_STATUSES.includes(job.status))
        .sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9)),
    [jobsQuery.data],
  );
  const selected = jobs.find((job) => job.id === selectedId) ?? jobs[0] ?? null;
  const effectiveId = selected?.id ?? '';
  const selectedMeta = selected ? parseFlowMeta(selected.initialSymptoms).meta : {};
  const policyBilling = selected ? isPolicyBilling(selected.initialSymptoms) : false;

  const quotationsQuery = useQuery({
    queryKey: ['staff-quotations', effectiveId],
    queryFn: () => listStaffQuotations(effectiveId),
    enabled: Boolean(effectiveId),
  });
  const currentQuotation = useMemo(() => {
    const list = quotationsQuery.data ?? [];
    return list.find((item) => item.current) ?? list[list.length - 1] ?? null;
  }, [quotationsQuery.data]);

  const checked = selected ? (checks[selected.id] ?? []) : [];
  // Bảo hành/triệu hồi không phát sinh khách trả: coi như đã "thu đủ" để mở bàn giao,
  // thay cho bước thu tiền (BE chưa có luồng quyết toán 0đ — xem tài liệu BE).
  const payment = selected ? (payments[selected.id] ?? (policyBilling ? 'CONFIRMED' : 'PENDING')) : 'PENDING';
  const canHandover = Boolean(
    selected && payment === 'CONFIRMED' && checked.length === CHECKLIST.length && selected.status === 'PAYMENT_PENDING',
  );

  const notify = (message: string) => {
    setFlash(message);
    setError(null);
    setTimeout(() => setFlash(null), 4000);
  };

  const invalidateJobs = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
    void queryClient.invalidateQueries({ queryKey: ['staff-service-bays'] });
  };

  const checkoutMutation = useMutation({
    mutationFn: (jobCardId: string) => checkoutStaffJobCard(jobCardId),
    onSuccess: (invoice, jobCardId) => {
      setInvoices((current) => ({ ...current, [jobCardId]: invoice.invoiceNumber }));
      invalidateJobs();
      notify(`Đã lập hóa đơn ${invoice.invoiceNumber} · ${formatVND(invoice.totalAmount)} — Job Card sang PAYMENT_PENDING.`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không lập được hóa đơn quyết toán.'));
      setFlash(null);
    },
  });

  const handoverMutation = useMutation({
    mutationFn: (jobCardId: string) => handoverStaffJobCard(jobCardId),
    onSuccess: (job) => {
      invalidateJobs();
      notify(`${job.jobCardNumber} đã bàn giao — trạng thái COMPLETED.`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không bàn giao được. Kiểm tra lại trạng thái Job Card.'));
      setFlash(null);
    },
  });

  const closeMutation = useMutation({
    mutationFn: (jobCardId: string) => updateStaffJobCardStatus(jobCardId, 'CLOSED'),
    onSuccess: (job) => {
      invalidateJobs();
      notify(`${job.jobCardNumber} đã đóng hồ sơ.`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không đóng được Job Card.'));
      setFlash(null);
    },
  });

  const toggleCheck = (id: string, item: string) =>
    setChecks((current) => {
      const list = current[id] ?? [];
      return { ...current, [id]: list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item] };
    });

  const confirmPayment = (jobId: string) => {
    setPayments((current) => ({ ...current, [jobId]: 'CONFIRMED' }));
    notify('Đã ghi nhận đủ tiền (mô phỏng) — có thể bàn giao xe.');
  };

  const waitingPayment = jobs.filter(
    (job) => job.status === 'PAYMENT_PENDING' && !isPolicyBilling(job.initialSymptoms) && payments[job.id] !== 'CONFIRMED',
  ).length;
  const readyToHandover = jobs.filter(
    (job) =>
      job.status === 'PAYMENT_PENDING' &&
      (isPolicyBilling(job.initialSymptoms) || payments[job.id] === 'CONFIRMED'),
  ).length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
        title="Quyết toán & giao xe"
        sub="QC đạt → lập hóa đơn → thu tiền → bàn giao → đóng hồ sơ. Mọi bước đều ghi xuống workshop-service."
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
      {error ? (
        <div className="fade-in rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHead title="Xe chờ quyết toán" sub={`${jobs.length} lệnh · dữ liệu thật`} />
          <div className="flex max-h-[640px] flex-col gap-1.5 overflow-y-auto p-2">
            {jobsQuery.isPending ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-muted">Đang tải…</p>
            ) : jobs.length === 0 ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-muted">
                Chưa có Job Card nào QC đạt. Hoàn tất QC trước khi quyết toán.
              </p>
            ) : (
              jobs.map((job) => {
                const jobPolicyBilling = isPolicyBilling(job.initialSymptoms);
                const pay = payments[job.id] ?? (jobPolicyBilling ? 'CONFIRMED' : 'PENDING');
                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => setSelectedId(job.id)}
                    className={cn(
                      'rounded-xl border p-3 text-left transition-colors',
                      job.id === effectiveId ? 'border-ink bg-mist/60' : 'border-line hover:border-ink/20',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] text-muted">{job.jobCardNumber}</span>
                      <Badge tone={statusOf(job.status).tone}>{statusOf(job.status).label}</Badge>
                    </div>
                    <p className="mt-1 text-[12.5px] font-extrabold text-ink">
                      <VehicleLabel vin={job.vin} />
                    </p>
                    <p className="text-[11px] text-muted">{job.vin}</p>
                    {job.status === 'PAYMENT_PENDING' ? (
                      <p
                        className={cn(
                          'mt-1.5 text-[10.5px] font-bold',
                          jobPolicyBilling || pay === 'CONFIRMED' ? 'text-emerald-700' : 'text-red-600',
                        )}
                      >
                        {jobPolicyBilling
                          ? 'Chính sách chi trả'
                          : pay === 'CONFIRMED'
                            ? 'Đã thu tiền'
                            : 'Chờ thu tiền'}
                      </p>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          {selected ? (
            <>
              <Card>
                <CardHead
                  title={`${selected.jobCardNumber} · ${selected.vin}`}
                  sub={`${selected.bayNumber ?? 'Không khoang'} · hứa trả ${selected.promisedAt ? formatDateTime(selected.promisedAt) : '—'}`}
                  action={<Badge tone={statusOf(selected.status).tone}>{statusOf(selected.status).label}</Badge>}
                />
                <div className="flex flex-col gap-2 px-4 py-3 text-[12px]">
                  {currentQuotation ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-muted">Công lao động</span>
                        <span className="font-semibold tabular-nums">{formatVND(currentQuotation.totalLaborCost)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted">Phụ tùng</span>
                        <span className="font-semibold tabular-nums">{formatVND(currentQuotation.totalPartsCost)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted">Thuế</span>
                        <span className="font-semibold tabular-nums">{formatVND(currentQuotation.taxAmount)}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between border-t border-line pt-2">
                        <span className="font-extrabold text-ink">Tổng quyết toán</span>
                        <span className="text-[17px] font-extrabold text-ink tabular-nums">
                          {formatVND(currentQuotation.grandTotal)}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-muted">
                        Báo giá v{currentQuotation.quotationVersion} · {currentQuotation.status}
                        {invoices[selected.id] ? ` · Hóa đơn ${invoices[selected.id]}` : ''}
                      </p>
                    </>
                  ) : quotationsQuery.isPending ? (
                    <p className="text-[11.5px] text-muted">Đang tải báo giá…</p>
                  ) : (
                    <p className="text-[11.5px] text-red-600">Job Card chưa có báo giá — không thể lập hóa đơn.</p>
                  )}
                </div>
                {selected.status === 'QC_PASSED' ? (
                  <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
                    <Button
                      onClick={() => checkoutMutation.mutate(selected.id)}
                      disabled={checkoutMutation.isPending}
                    >
                      <FileText size={14} />{' '}
                      {isPolicyBilling(selected.initialSymptoms) ? 'Lập hóa đơn 0đ (chờ BE)' : 'Lập hóa đơn quyết toán'}
                    </Button>
                    <span className="text-[10.5px] text-muted">
                      BE yêu cầu báo giá APPROVED và QC mới nhất PASSED.
                    </span>
                  </div>
                ) : null}
              </Card>

              {policyBilling ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[11.5px] font-semibold leading-relaxed text-amber-800">
                  Job Card {selectedMeta.verifyBranch ? VERIFY_BRANCH_LABEL[selectedMeta.verifyBranch] : 'chính sách'} ·
                  chi phí do hãng/chính sách chi trả, khách không thanh toán. Bàn giao mở ngay khi Job Card sang
                  PAYMENT_PENDING; BE chưa có luồng quyết toán 0đ nên hóa đơn/quyết toán vẫn đi theo bước hiện có.
                </div>
              ) : null}

              <Card>
                <CardHead
                  title="Thanh toán"
                  sub={
                    policyBilling
                      ? 'Bảo hành/triệu hồi: không thu tiền khách — bước này được bỏ qua khi bàn giao.'
                      : 'Kế toán/finance-service xác nhận thu tiền (BE-P3-14) — ở đây ghi nhận mô phỏng để mở bước bàn giao.'
                  }
                  action={
                    <Badge tone={policyBilling || payment === 'CONFIRMED' ? 'success' : 'danger'}>
                      {policyBilling ? 'Chính sách chi trả' : payment === 'CONFIRMED' ? 'Đã thu tiền' : 'Chờ thu tiền'}
                    </Badge>
                  }
                />
                <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                  {policyBilling ? (
                    <span className="text-[11px] font-semibold text-emerald-700">
                      Miễn thu khách — đủ điều kiện bàn giao theo chính sách.
                    </span>
                  ) : (
                    <>
                      <Button
                        variant="outline"
                        disabled={
                          payment === 'CONFIRMED' || selected.status === 'COMPLETED' || selected.status === 'CLOSED'
                        }
                        onClick={() => confirmPayment(selected.id)}
                      >
                        <CircleDollarSign size={14} /> Ghi nhận đã thu tiền (mô phỏng)
                      </Button>
                      {payment === 'CONFIRMED' ? (
                        <span className="text-[10.5px] font-semibold text-emerald-700">Đủ điều kiện bàn giao</span>
                      ) : null}
                    </>
                  )}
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
                          active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-line bg-white text-muted hover:border-ink/20',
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
                    <ShieldCheck size={12} /> Bàn giao chỉ mở khi Job Card PAYMENT_PENDING và đã xác nhận đủ tiền.
                  </p>
                  <Button
                    disabled={!canHandover || handoverMutation.isPending}
                    onClick={() => handoverMutation.mutate(selected.id)}
                  >
                    <Handshake size={15} /> Xác nhận bàn giao
                  </Button>
                </div>
              </Card>

              {selected.status === 'COMPLETED' ? (
                <Card>
                  <CardHead title="Đóng hồ sơ" sub="Chỉ áp dụng cho Job Card đã bàn giao (COMPLETED)." />
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
                      <Lock size={12} /> Đóng phiếu khi đã đủ chứng từ, không còn chỉnh sửa.
                    </p>
                    <Button
                      variant="outline"
                      disabled={closeMutation.isPending}
                      onClick={() => closeMutation.mutate(selected.id)}
                    >
                      Đóng Job Card
                    </Button>
                  </div>
                </Card>
              ) : null}
            </>
          ) : (
            <Card>
              <p className="px-4 py-12 text-center text-[12px] text-muted">
                Chọn một lệnh để quyết toán. Danh sách chỉ gồm lệnh từ bước QC đạt trở đi.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
