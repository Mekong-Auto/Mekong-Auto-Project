import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CircleDollarSign, FileText, Handshake, Lock, ShieldCheck } from 'lucide-react';
import {
  checkoutStaffJobCard,
  describeWorkshopError,
  getStaffJobCard,
  getStaffJobCardInvoice,
  handoverStaffJobCard,
  listStaffJobCardsPage,
  listStaffJobTasks,
  listStaffQuotations,
  updateStaffJobCardStatus,
  type StaffInvoice,
  type StaffJobCard,
  type StaffJobTask,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, PageHeader } from '@mekong/ui';
import { formatDateTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { VERIFY_BRANCH_LABEL } from '../../features/service/workflow/warranty-recall';
import { parseFlowMeta } from '../../features/service/workflow/reception-flow';
import { PaginationBar, type PageSize } from '../../shared/components/pagination';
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

/** Dùng cho danh sách khi chưa tải tasks của từng lệnh: chỉ suy theo billingMode/marker. */
function policyBillingByMode(job: StaffJobCard): boolean {
  if (job.billingMode === 'WARRANTY_ONLY' || job.billingMode === 'RECALL_ONLY') return true;
  if (job.billingMode === 'MIXED') return false;
  const meta = parseFlowMeta(job.initialSymptoms).meta;
  return Boolean(meta.verifyBranch) && meta.customerPayExtras !== true;
}

/** Job Card chỉ chính sách chi trả: không thu tiền khách (BE tự xuất hóa đơn 0đ khi checkout). */
export function isPolicyOnlyJob(job: StaffJobCard, tasks: StaffJobTask[]): boolean {
  const mode = job.billingMode ?? '';
  if (['WARRANTY_ONLY', 'RECALL_ONLY', 'MIXED'].includes(mode)) {
    const active = tasks.filter((task) => task.status !== 'CANCELLED');
    if (active.length === 0) {
      return mode === 'WARRANTY_ONLY' || mode === 'RECALL_ONLY';
    }
    const hasPolicyTask = active.some((task) => task.billingParty === 'WARRANTY' || task.billingParty === 'RECALL');
    const hasBillableCustomerTask = active.some(
      (task) =>
        (task.billingParty ?? 'CUSTOMER') === 'CUSTOMER' &&
        ['APPROVED', 'NOT_REQUIRED'].includes(task.approvalStatus ?? 'NOT_REQUIRED'),
    );
    return hasPolicyTask && !hasBillableCustomerTask;
  }
  const meta = parseFlowMeta(job.initialSymptoms).meta;
  return Boolean(meta.verifyBranch) && meta.customerPayExtras !== true;
}

function VehicleLabel({ job }: { job: StaffJobCard }) {
  return <>{job.vehicleModel ?? 'Xe'}</>;
}

export function HandoverPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryJobId = searchParams.get('jobCardId');
  const [selectedId, setSelectedId] = useState<string | null>(queryJobId);
  // Finance chưa có API xác nhận thu tiền — trạng thái này chỉ mô phỏng trong phiên, không phải giao dịch thật.
  const [payments, setPayments] = useState<Record<string, PaymentState>>({});
  const [invoices, setInvoices] = useState<Record<string, StaffInvoice>>({});
  const [checks, setChecks] = useState<Record<string, string[]>>({});
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('QC_PASSED');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(20);

  useEffect(() => {
    if (queryJobId) setSelectedId(queryJobId);
  }, [queryJobId]);

  const jobsQuery = useQuery({
    queryKey: ['staff-job-cards', 'handover-list', page, pageSize, statusFilter],
    queryFn: () =>
      listStaffJobCardsPage({
        status: statusFilter,
        page: page - 1,
        size: pageSize,
        includeHistorical: true,
      }),
    staleTime: 15_000,
  });
  const deepLinkedQuery = useQuery({
    queryKey: ['staff-job-card', queryJobId],
    queryFn: () => getStaffJobCard(queryJobId as string),
    enabled: Boolean(queryJobId),
    retry: false,
  });
  const jobs = useMemo(() => {
    const base = [...(jobsQuery.data?.data ?? [])];
    const deepLinked = deepLinkedQuery.data;
    if (deepLinked && !base.some((job) => job.id === deepLinked.id)) {
      base.unshift(deepLinked);
    }
    return base.sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9));
  }, [jobsQuery.data, deepLinkedQuery.data]);
  const selected = jobs.find((job) => job.id === selectedId) ?? jobs[0] ?? null;
  const effectiveId = selected?.id ?? '';
  const selectedMeta = selected ? parseFlowMeta(selected.initialSymptoms).meta : {};
  const listTotal = jobsQuery.data?.meta.total ?? jobs.length;
  const listStart = listTotal === 0 ? 0 : (page - 1) * pageSize;
  const listEnd = Math.min(listStart + (jobsQuery.data?.data.length ?? 0), listTotal);

  const tasksQuery = useQuery({
    queryKey: ['staff-job-tasks', effectiveId],
    queryFn: () => listStaffJobTasks(effectiveId),
    enabled: Boolean(effectiveId),
  });
  const quotationKeyId = effectiveId;
  const quotationsQuery = useQuery({
    queryKey: ['staff-quotations', quotationKeyId],
    queryFn: () => listStaffQuotations(quotationKeyId),
    enabled: Boolean(quotationKeyId),
  });
  const currentQuotation = useMemo(() => {
    const list = quotationsQuery.data ?? [];
    return list.find((item) => item.current) ?? list[list.length - 1] ?? null;
  }, [quotationsQuery.data]);

  const policyBilling = selected ? isPolicyOnlyJob(selected, tasksQuery.data ?? []) : false;
  const storedInvoice = selected ? invoices[selected.id] : undefined;
  const invoiceQuery = useQuery({
    queryKey: ['staff-job-card-invoice', effectiveId],
    queryFn: () => getStaffJobCardInvoice(effectiveId),
    enabled:
      Boolean(effectiveId) &&
      !storedInvoice &&
      Boolean(selected && ['PAYMENT_PENDING', 'COMPLETED', 'CLOSED'].includes(selected.status)),
    retry: false,
  });
  const invoice = storedInvoice ?? invoiceQuery.data;
  const zeroInvoice = policyBilling || invoice?.totalAmount === 0;
  const checked = selected ? (checks[selected.id] ?? []) : [];
  const payment = selected ? (payments[selected.id] ?? (zeroInvoice ? 'CONFIRMED' : 'PENDING')) : 'PENDING';
  const canHandover = Boolean(
    selected &&
      selected.status === 'PAYMENT_PENDING' &&
      payment === 'CONFIRMED' &&
      checked.length === CHECKLIST.length,
  );

  const notify = (message: string) => {
    setFlash(message);
    setError(null);
    setTimeout(() => setFlash(null), 4000);
  };

  const invalidateJob = (jobCardId: string, vin?: string | null) => {
    void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card', jobCardId] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', jobCardId] });
    void queryClient.invalidateQueries({ queryKey: ['staff-quotations', jobCardId] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card-invoice', jobCardId] });
    void queryClient.invalidateQueries({ queryKey: ['staff-service-bays', jobCardId] });
    void queryClient.invalidateQueries({ queryKey: ['staff-technicians', jobCardId] });
    if (vin) {
      void queryClient.invalidateQueries({ queryKey: ['staff-recall-check', vin] });
      void queryClient.invalidateQueries({ queryKey: ['staff-warranty-claims', vin] });
    }
  };

  const checkoutMutation = useMutation({
    mutationFn: (jobCardId: string) => checkoutStaffJobCard(jobCardId),
    onSuccess: (result, jobCardId) => {
      setInvoices((current) => ({ ...current, [jobCardId]: result }));
      queryClient.setQueryData<StaffJobCard>(['staff-job-card', jobCardId], (current) =>
        current ? { ...current, status: 'PAYMENT_PENDING' } : current,
      );
      if (statusFilter === 'QC_PASSED') {
        setStatusFilter('PAYMENT_PENDING');
        setPage(1);
      }
      invalidateJob(jobCardId, selected?.vin);
      notify(
        `Đã lập hóa đơn ${result.invoiceNumber} · ${formatVND(result.totalAmount)} — Job Card sang PAYMENT_PENDING.`,
      );
    },
    onError: (mutationError) => {
      setError(
        describeWorkshopError(
          mutationError,
          'Không lập được hóa đơn quyết toán. Kiểm tra báo giá đã duyệt và kết quả QC mới nhất.',
        ),
      );
      setFlash(null);
    },
  });

  const handoverMutation = useMutation({
    mutationFn: (jobCardId: string) => handoverStaffJobCard(jobCardId),
    onSuccess: (job) => {
      queryClient.setQueryData<StaffJobCard>(['staff-job-card', job.id], job);
      if (statusFilter === 'PAYMENT_PENDING') {
        setStatusFilter('COMPLETED');
        setPage(1);
      }
      invalidateJob(job.id, job.vin);
      notify(`${job.jobCardNumber} đã bàn giao — trạng thái ${job.status}.`);
    },
    onError: (mutationError) => {
      setError(
        describeWorkshopError(
          mutationError,
          'Không bàn giao được. Job Card phải ở PAYMENT_PENDING; hóa đơn có tiền cần Finance xác nhận thanh toán.',
        ),
      );
      setFlash(null);
    },
  });

  const closeMutation = useMutation({
    mutationFn: (jobCardId: string) => updateStaffJobCardStatus(jobCardId, 'CLOSED'),
    onSuccess: (job) => {
      queryClient.setQueryData<StaffJobCard>(['staff-job-card', job.id], job);
      if (statusFilter === 'COMPLETED') {
        setStatusFilter('CLOSED');
        setPage(1);
      }
      invalidateJob(job.id, job.vin);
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
    notify('Đã ghi nhận đủ tiền (mô phỏng trong phiên — không phải giao dịch Finance thật) — có thể bàn giao xe.');
  };

  const selectJob = (jobId: string) => {
    setSelectedId(jobId);
    const next = new URLSearchParams(searchParams);
    next.set('jobCardId', jobId);
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
        title="Quyết toán & giao xe"
        sub="QC đạt → lập hóa đơn (checkout) → thu tiền → bàn giao → đóng hồ sơ. Checkout và bàn giao ghi xuống workshop-service."
        actions={
          <>
            <Badge tone="danger" className="px-3 py-1.5 text-[11px]">
              {listTotal} {statusOf(statusFilter).label.toLowerCase()}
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
          <CardHead
            title="Xe chờ quyết toán"
            sub={`${listTotal} lệnh · trạng thái thật từ workshop-service`}
          />
          <div className="border-b border-line px-3 py-2.5">
            <div
              role="group"
              aria-label="Lọc trạng thái"
              className="grid grid-cols-2 gap-1 rounded-2xl bg-mist p-1"
            >
              {VISIBLE_STATUSES.map((status) => {
                const active = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setStatusFilter(status);
                      setPage(1);
                    }}
                    className={cn(
                      'h-8 rounded-xl px-2 text-[11.5px] font-bold whitespace-nowrap transition-colors',
                      active ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink',
                    )}
                  >
                    {statusOf(status).label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex max-h-[560px] flex-col gap-1.5 overflow-y-auto p-2">
            {jobsQuery.isPending && !selected ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-muted">Đang tải…</p>
            ) : jobs.length === 0 ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-muted">
                Chưa có Job Card nào QC đạt. Hoàn tất QC trước khi quyết toán.
              </p>
            ) : (
              jobs.map((job) => {
                const jobPolicyBilling = policyBillingByMode(job);
                const pay = payments[job.id] ?? (jobPolicyBilling ? 'CONFIRMED' : 'PENDING');
                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => selectJob(job.id)}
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
                      <VehicleLabel job={job} />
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
                            ? 'Đã thu tiền (mô phỏng)'
                            : 'Chờ thu tiền'}
                      </p>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
          <PaginationBar
            page={page}
            pageSize={pageSize}
            total={listTotal}
            startIndex={listStart}
            endIndex={listEnd}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel="lệnh"
            compact
          />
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
                  {invoice ? (
                    <>
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-900">
                        Hóa đơn {invoice.invoiceNumber} (BE trả về)
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted">Tạm tính</span>
                        <span className="font-semibold tabular-nums">{formatVND(invoice.subtotal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted">Thuế</span>
                        <span className="font-semibold tabular-nums">{formatVND(invoice.taxAmount)}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between border-t border-line pt-2">
                        <span className="font-extrabold text-ink">Tổng hóa đơn quyết toán</span>
                        <span className="text-[17px] font-extrabold text-ink tabular-nums">
                          {formatVND(invoice.totalAmount)}
                        </span>
                      </div>
                    </>
                  ) : invoiceQuery.isPending &&
                    selected &&
                    ['PAYMENT_PENDING', 'COMPLETED', 'CLOSED'].includes(selected.status) ? (
                    <p className="text-[11.5px] text-muted">Đang tải hóa đơn đã lập…</p>
                  ) : currentQuotation ? (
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
                        {selected.status === 'PAYMENT_PENDING'
                          ? ' · Chưa đọc được hóa đơn đã lập từ BE.'
                          : ''}
                      </p>
                    </>
                  ) : quotationsQuery.isPending || tasksQuery.isPending ? (
                    <p className="text-[11.5px] text-muted">Đang tải báo giá…</p>
                  ) : policyBilling && selected.status !== 'QC_PASSED' ? (
                    <p className="text-[11.5px] font-semibold text-emerald-700">
                      Chính sách chi trả — hóa đơn 0đ do BE phát hành khi checkout.
                    </p>
                  ) : (
                    <p className="text-[11.5px] text-red-600">Job Card chưa có báo giá — không thể lập hóa đơn.</p>
                  )}
                </div>
                {selected.status === 'QC_PASSED' ? (
                  <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
                    <Button
                      onClick={() => checkoutMutation.mutate(selected.id)}
                      disabled={checkoutMutation.isPending || tasksQuery.isPending}
                    >
                      <FileText size={14} />{' '}
                      {checkoutMutation.isPending
                        ? 'Đang lập hóa đơn…'
                        : policyBilling
                          ? 'Lập hóa đơn 0đ & chuyển PAYMENT_PENDING'
                          : 'Lập hóa đơn quyết toán'}
                    </Button>
                    <span className="text-[10.5px] text-muted">
                      BE yêu cầu báo giá APPROVED (hoặc không còn hạng mục khách phải trả) và QC mới nhất PASSED.
                    </span>
                  </div>
                ) : null}
              </Card>

              {policyBilling ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[11.5px] font-semibold leading-relaxed text-amber-800">
                  Job Card {selectedMeta.verifyBranch ? VERIFY_BRANCH_LABEL[selectedMeta.verifyBranch] : 'chính sách'} ·
                  chi phí bảo hành/triệu hồi do hãng chi trả, khách không thanh toán phần này. Nếu có phát sinh khách
                  trả, hệ thống tách theo hạng mục (billingParty CUSTOMER) và chỉ thu phần ngoài; checkout sẽ xuất
                  hóa đơn theo đúng phần khách trả.
                </div>
              ) : null}

              <Card>
                <CardHead
                  title="Thanh toán"
                  sub={
                    zeroInvoice
                      ? 'Hóa đơn 0đ / chính sách chi trả: không thu tiền khách — bỏ qua bước xác nhận thanh toán.'
                      : 'Mô phỏng ghi nhận đủ tiền trong phiên (chưa gọi Finance). Bàn giao thật với hóa đơn > 0đ cần Finance xác nhận thanh toán; nếu chưa kết nối BE trả 503.'
                  }
                  action={
                    <Badge tone={zeroInvoice || payment === 'CONFIRMED' ? 'success' : 'danger'}>
                      {zeroInvoice ? 'Không thu khách' : payment === 'CONFIRMED' ? 'Đã thu (mô phỏng)' : 'Chờ thu tiền'}
                    </Badge>
                  }
                />
                <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                  {zeroInvoice ? (
                    <span className="text-[11px] font-semibold text-emerald-700">
                      Không thu tiền khách — đủ điều kiện bàn giao theo chính sách / hóa đơn 0đ.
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
                        <span className="text-[10.5px] font-semibold text-emerald-700">
                          Đủ điều kiện bàn giao (mô phỏng)
                        </span>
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
                    <ShieldCheck size={12} /> Bàn giao chỉ mở khi Job Card PAYMENT_PENDING, đủ checklist và đủ điều kiện
                    thanh toán (hoặc hóa đơn 0đ).
                  </p>
                  <Button
                    disabled={!canHandover || handoverMutation.isPending}
                    onClick={() => handoverMutation.mutate(selected.id)}
                  >
                    <Handshake size={15} />{' '}
                    {handoverMutation.isPending ? 'Đang bàn giao…' : 'Xác nhận bàn giao'}
                  </Button>
                </div>
              </Card>

              {selected.status === 'COMPLETED' ? (
                <Card>
                  <CardHead title="Đóng hồ sơ" sub="Chỉ áp dụng cho Job Card đã bàn giao (COMPLETED)." />
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
                      <Lock size={12} /> Đã bàn giao — các thao tác thu tiền/checklist đã khóa. Đóng phiếu khi đủ chứng
                      từ.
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
              {selected.status === 'CLOSED' ? (
                <div className="rounded-xl border border-line bg-mist/40 px-4 py-2.5 text-[11.5px] font-semibold text-ink-3">
                  Hồ sơ đã đóng (CLOSED) — chỉ xem lại, không thao tác tiếp.
                </div>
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
