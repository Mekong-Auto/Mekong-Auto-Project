import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileText, Plus, RefreshCw, Send } from 'lucide-react';
import {
  describeWorkshopError,
  listStaffJobCards,
  listStaffQuotations,
  sendStaffQuotation,
  updateStaffJobCardStatus,
  type StaffJobCard,
  type StaffQuotation,
} from '@mekong/api-client';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  EmptyState,
  PageHeader,
  SearchInput,
  Segmented,
} from '@mekong/ui';
import { formatCompact, formatDateTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { Can } from '../../app/guards';
import { quotationPartsOf } from '../../features/service/quotation/quotation-utils';
import { QuotationComposer } from '../../features/service/quotation/QuotationComposer';
import { QuotationDetailContent } from '../../features/service/quotation/QuotationDetailContent';

type Filter = 'ALL' | StaffQuotation['status'];

interface QuotationRow {
  quotation: StaffQuotation;
  job: StaffJobCard;
}

const CLOSED_JOB_STATUSES = ['COMPLETED', 'CLOSED', 'CANCELLED'];
/** Trần số Job Card lấy báo giá mỗi lần tải — chờ BE-P2-01 (`GET /quotations`) để thay bằng 1 request. */
const MAX_JOBS = 25;

export function QuotationsPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const jobCardsQuery = useQuery({
    queryKey: ['staff-job-cards'],
    queryFn: () => listStaffJobCards(),
    staleTime: 15_000,
  });

  const openJobs = useMemo(
    () =>
      [...(jobCardsQuery.data ?? [])]
        .filter((job) => !CLOSED_JOB_STATUSES.includes(job.status))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, MAX_JOBS),
    [jobCardsQuery.data],
  );

  const quotationQueries = useQueries({
    queries: openJobs.map((job) => ({
      queryKey: ['staff-quotations', job.id],
      queryFn: () => listStaffQuotations(job.id),
      staleTime: 15_000,
    })),
  });

  const rows = useMemo<QuotationRow[]>(() => {
    const merged: QuotationRow[] = [];
    openJobs.forEach((job, index) => {
      const quotations = quotationQueries[index]?.data ?? [];
      quotations.forEach((quotation) => merged.push({ quotation, job }));
    });
    return merged.sort(
      (a, b) =>
        new Date(b.quotation.createdAt ?? 0).getTime() - new Date(a.quotation.createdAt ?? 0).getTime(),
    );
  }, [openJobs, quotationQueries]);

  const visible = useMemo(
    () =>
      rows.filter(({ quotation, job }) => {
        const matchFilter = filter === 'ALL' || quotation.status === filter;
        const text = `${quotation.id} ${job.jobCardNumber} ${job.vin} ${job.advisorName ?? ''}`.toLowerCase();
        return matchFilter && text.includes(query.toLowerCase());
      }),
    [rows, filter, query],
  );

  const selected = rows.find((row) => row.quotation.id === selectedId)?.quotation ?? null;

  const loading = jobCardsQuery.isPending || quotationQueries.some((item) => item.isPending);
  const error = jobCardsQuery.error ?? quotationQueries.find((item) => item.error)?.error ?? null;

  const notify = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3200);
  };

  const sendMutation = useMutation({
    mutationFn: async ({ quotation, job }: QuotationRow) => {
      const sent = await sendStaffQuotation(quotation.id);
      if (job.status === 'INTAKE') {
        await updateStaffJobCardStatus(job.id, 'QUOTED');
      }
      return { sent, jobId: job.id };
    },
    onSuccess: ({ sent, jobId }) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-quotations', jobId] });
      void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      notify(`Đã gửi báo giá v${sent.quotationVersion} cho khách — chờ khách duyệt trên cổng khách hàng.`);
    },
    onError: (mutationError) => {
      notify(describeWorkshopError(mutationError, 'Không gửi được báo giá. Tải lại trang rồi thử lại.'));
    },
  });

  const drafts = rows.filter((row) => row.quotation.status === 'DRAFT').length;
  const sending = rows.filter((row) => row.quotation.status === 'SENT_TO_CUSTOMER').length;
  const approvedValue = rows
    .filter((row) => row.quotation.status === 'APPROVED')
    .reduce((sum, row) => sum + row.quotation.grandTotal, 0);

  const composerOptions = openJobs.map((job) => ({
    id: job.id,
    label: `${job.jobCardNumber} · ${job.vin}${job.advisorName ? ` · ${job.advisorName}` : ''}`,
  }));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
        title="Báo giá dịch vụ"
        sub="Báo giá lập từ hạng mục Job Card. Khách duyệt trên cổng khách hàng, BE giữ phụ tùng qua Parts service."
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {sending} chờ khách duyệt
            </Badge>
            <Button
              variant="outline"
              onClick={() => {
                void jobCardsQuery.refetch();
                quotationQueries.forEach((item) => void item.refetch());
              }}
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : undefined} /> Làm mới
            </Button>
            <Can permission="QUOTE_CREATE">
              <Button onClick={() => setComposerOpen(true)} disabled={openJobs.length === 0}>
                <Plus size={15} /> Tạo báo giá
              </Button>
            </Can>
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Bản nháp', value: drafts, hint: 'Chưa gửi khách' },
          { label: 'Chờ khách duyệt', value: sending, hint: 'Đã gửi cổng khách hàng' },
          { label: 'Giá trị đã duyệt', value: formatCompact(approvedValue), hint: 'Phụ tùng được giữ khi khách duyệt' },
        ].map((item) => (
          <Card key={item.label} className="p-4">
            <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">{item.label}</p>
            <p className="mt-1 text-[22px] font-extrabold text-ink tabular-nums">{item.value}</p>
            <p className="text-[11px] text-muted">{item.hint}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm báo giá, số lệnh, VIN…" className="w-full sm:w-80" />
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: rows.length },
            { id: 'DRAFT', label: 'Nháp' },
            { id: 'SENT_TO_CUSTOMER', label: 'Chờ duyệt' },
            { id: 'APPROVED', label: 'Đã duyệt' },
            { id: 'REJECTED', label: 'Từ chối' },
          ]}
        />
      </div>

      <Card>
        {loading ? (
          <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
            <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
            Đang tải báo giá…
          </div>
        ) : error ? (
          <EmptyState
            title="Không tải được báo giá"
            sub={describeWorkshopError(error, 'Workshop-service không phản hồi. Thử lại sau ít phút.')}
          />
        ) : (
          <DataTable<QuotationRow>
            rows={visible}
            rowKey={(row) => row.quotation.id}
            onRowClick={(row) => setSelectedId(row.quotation.id)}
            empty={
              <EmptyState
                title="Chưa có báo giá"
                sub="Tạo báo giá từ Job Card đã có hạng mục công việc."
                action={
                  openJobs.length > 0 ? (
                    <Button onClick={() => setComposerOpen(true)}>
                      <Plus size={14} /> Tạo báo giá
                    </Button>
                  ) : undefined
                }
              />
            }
            columns={[
              {
                key: 'id',
                header: 'Báo giá',
                render: ({ quotation }) => (
                  <div>
                    <p className="text-[12px] font-bold text-ink">Phiên bản v{quotation.quotationVersion}</p>
                    <p className="font-mono text-[10px] text-muted">{quotation.id.slice(0, 8)} · {quotation.createdAt ? formatDateTime(quotation.createdAt) : '—'}</p>
                    <p className="text-[10px] text-muted">{quotationPartsOf(quotation).length} phụ tùng</p>
                  </div>
                ),
              },
              {
                key: 'job',
                header: 'Job Card',
                render: ({ job }) => (
                  <Link
                    to={`/staff/service/job-cards/${job.id}`}
                    onClick={(event) => event.stopPropagation()}
                    className="font-mono text-[11px] font-bold text-brand-600 hover:underline"
                  >
                    {job.jobCardNumber}
                  </Link>
                ),
              },
              {
                key: 'vehicle',
                header: 'Xe · Cố vấn',
                render: ({ job }) => (
                  <div>
                    <p className="font-semibold text-ink">{job.vin}</p>
                    <p className="text-[11px] text-muted">{job.advisorName ?? 'Chưa gán cố vấn'}</p>
                  </div>
                ),
              },
              {
                key: 'total',
                header: 'Tổng cộng',
                align: 'right',
                render: ({ quotation }) => (
                  <span className="font-bold tabular-nums">{formatVND(quotation.grandTotal)}</span>
                ),
              },
              {
                key: 'status',
                header: 'Trạng thái',
                render: ({ quotation }) => (
                  <div className="flex items-center gap-1.5">
                    <Badge tone={statusOf(quotation.status).tone}>{statusOf(quotation.status).label}</Badge>
                    {quotation.current ? <span className="text-[10px] font-bold text-muted">hiện hành</span> : null}
                  </div>
                ),
              },
              {
                key: 'action',
                header: '',
                align: 'right',
                render: (row) =>
                  row.quotation.status === 'DRAFT' ? (
                    <Can permission="QUOTE_CREATE">
                      <Button
                        size="sm"
                        disabled={sendMutation.isPending}
                        onClick={(event) => {
                          event.stopPropagation();
                          sendMutation.mutate(row);
                        }}
                      >
                        <Send size={12} /> Gửi khách
                      </Button>
                    </Can>
                  ) : (
                    <span className="text-[10.5px] text-muted">
                      {row.quotation.customerApprovedAt
                        ? `Duyệt ${formatDateTime(row.quotation.customerApprovedAt)}`
                        : '—'}
                    </span>
                  ),
              },
            ]}
          />
        )}
      </Card>

      <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
        <FileText size={11} /> Danh sách tổng hợp từ tối đa {MAX_JOBS} Job Card đang mở — chờ BE-P2-01
        (`GET /quotations`) để lọc/phân trang phía server.
      </p>

      <QuotationComposer
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        jobCardOptions={composerOptions}
        onCreated={(quotation, jobCardId) => {
          void queryClient.invalidateQueries({ queryKey: ['staff-quotations', jobCardId] });
          notify(`Đã tạo báo giá v${quotation.quotationVersion} (${formatVND(quotation.grandTotal)}). Bấm “Gửi khách” khi kiểm tra xong.`);
        }}
      />

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `Báo giá v${selected.quotationVersion}` : ''}
        sub={selected ? statusOf(selected.status).label : undefined}
        footer={
          selected?.status === 'DRAFT' ? (
            <Can permission="QUOTE_CREATE">
              <Button
                className="w-full"
                disabled={sendMutation.isPending}
                onClick={() => {
                  const row = rows.find((item) => item.quotation.id === selected.id);
                  if (row) sendMutation.mutate(row);
                }}
              >
                <Send size={15} /> Gửi khách duyệt
              </Button>
            </Can>
          ) : null
        }
      >
        {selected ? <QuotationDetailContent quotation={selected} /> : null}
      </Drawer>
    </div>
  );
}
