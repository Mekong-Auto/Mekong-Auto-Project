import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileText, Pencil, Plus, RefreshCw, Send } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import {
  describeWorkshopError,
  listAllStaffQuotations,
  listStaffJobCards,
  listStaffJobTasks,
  listStaffQuotations,
  sendStaffQuotation,
  updateStaffJobCardStatus,
  type StaffQuotation,
  type StaffQuotationSummary,
} from '@mekong/api-client';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  EmptyState,
  Input,
  PageHeader,
  SearchInput,
  Segmented,
} from '@mekong/ui';
import { formatCompact, formatDateTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { FilterBar } from '../../shared/components/filter-bar';
import { PaginationBar, useClientPagination } from '../../shared/components/pagination';
import { DatePicker } from '../../shared/components/date-picker';
import { Can } from '../../app/guards';
import { QuotationComposer } from '../../features/service/quotation/QuotationComposer';
import { QuotationDetailContent } from '../../features/service/quotation/QuotationDetailContent';

type Filter = 'ALL' | StaffQuotationSummary['status'];

const CLOSED_JOB_STATUSES = ['COMPLETED', 'CLOSED', 'CANCELLED'];

export function QuotationsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canQuote = user?.permissions.includes('QUOTE_CREATE') ?? false;
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [fromDay, setFromDay] = useState('');
  const [toDay, setToDay] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<StaffQuotation | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const quotationsQuery = useQuery({
    queryKey: ['staff-quotations-all'],
    queryFn: () => listAllStaffQuotations(),
    staleTime: 15_000,
  });

  const jobCardsQuery = useQuery({
    queryKey: ['staff-job-cards'],
    queryFn: () => listStaffJobCards(),
    staleTime: 15_000,
  });

  const rows = useMemo(() => {
    const sorted = [...(quotationsQuery.data ?? [])].sort(
      (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
    );
    // Bản nháp chỉ cố vấn thấy; quản đốc/khác chỉ thấy báo giá đã gửi khách.
    return canQuote ? sorted : sorted.filter((row) => row.status !== 'DRAFT');
  }, [quotationsQuery.data, canQuote]);

  const visible = useMemo(
    () =>
      rows.filter((row) => {
        const matchFilter = filter === 'ALL' || row.status === filter;
        const createdDay = row.createdAt?.slice(0, 10) ?? '';
        const matchFrom = !fromDay || (createdDay !== '' && createdDay >= fromDay);
        const matchTo = !toDay || (createdDay !== '' && createdDay <= toDay);
        const text = `${row.quotationId} ${row.jobCardNumber} ${row.vin} ${row.customerName ?? ''}`.toLowerCase();
        return matchFilter && matchFrom && matchTo && text.includes(query.toLowerCase());
      }),
    [rows, filter, fromDay, toDay, query],
  );

  const selected = rows.find((row) => row.quotationId === selectedId) ?? null;
  const pagination = useClientPagination(visible, {
    resetKey: `${filter}|${fromDay}|${toDay}|${query}`,
  });

  const detailQuery = useQuery({
    queryKey: ['staff-quotations', selected?.jobCardId],
    queryFn: () => listStaffQuotations(selected!.jobCardId),
    enabled: Boolean(selected),
  });
  const selectedDetail: StaffQuotation | null =
    detailQuery.data?.find((item) => item.id === selectedId) ?? null;
  const detailTasksQuery = useQuery({
    queryKey: ['staff-job-tasks', selected?.jobCardId],
    queryFn: () => listStaffJobTasks(selected!.jobCardId),
    enabled: Boolean(selected?.jobCardId),
  });

  const openJobs = useMemo(
    () =>
      [...(jobCardsQuery.data ?? [])]
        .filter((job) => !CLOSED_JOB_STATUSES.includes(job.status))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [jobCardsQuery.data],
  );

  const notify = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3200);
  };

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-quotations-all'] });
    void queryClient.invalidateQueries({ queryKey: ['staff-quotations'] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card'] });
  };

  const sendMutation = useMutation({
    mutationFn: async (row: StaffQuotationSummary) => {
      const sent = await sendStaffQuotation(row.quotationId);
      if (sent.status === 'SENT_TO_CUSTOMER') {
        const job = jobCardsQuery.data?.find((item) => item.id === row.jobCardId);
        if (job?.status === 'INTAKE') {
          await updateStaffJobCardStatus(row.jobCardId, 'QUOTED');
        }
      }
      return sent;
    },
    onSuccess: (sent) => {
      refresh();
      notify(`Đã gửi báo giá v${sent.quotationVersion} cho khách — chờ khách duyệt trên cổng khách hàng.`);
    },
    onError: (error) => {
      notify(describeWorkshopError(error, 'Không gửi được báo giá. Tải lại trang rồi thử lại.'));
    },
  });

  const drafts = rows.filter((row) => row.status === 'DRAFT').length;
  const sending = rows.filter(
    (row) => row.status === 'SENT_TO_CUSTOMER' || row.status === 'PARTIALLY_APPROVED',
  ).length;
  const approvedValue = rows
    .filter((row) => row.status === 'APPROVED' || row.status === 'PARTIALLY_APPROVED')
    .reduce((sum, row) => sum + row.grandTotal, 0);

  const composerOptions = useMemo(() => {
    const options = openJobs.map((job) => ({
      id: job.id,
      label: `${job.jobCardNumber} · ${job.vin}${job.advisorName ? ` · ${job.advisorName}` : ''}`,
    }));
    if (editingQuotation && !options.some((option) => option.id === editingQuotation.jobCardId)) {
      options.unshift({
        id: editingQuotation.jobCardId,
        label: `Báo giá v${editingQuotation.quotationVersion} · ${editingQuotation.jobCardId.slice(0, 8)}`,
      });
    }
    return options;
  }, [openJobs, editingQuotation]);

  const loading = quotationsQuery.isPending || jobCardsQuery.isPending;
  const error = quotationsQuery.error ?? jobCardsQuery.error ?? null;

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
                void quotationsQuery.refetch();
                void jobCardsQuery.refetch();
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

      <FilterBar className="gap-2.5">
        <div className="flex w-full flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Tìm báo giá, số lệnh, VIN, khách…"
            className="w-full min-w-44 flex-1 sm:max-w-80"
          />
          <div className="w-40">
            <DatePicker value={fromDay} onChange={setFromDay} ariaLabel="Từ ngày" />
          </div>
          <span className="text-[11.5px] font-semibold text-muted">→</span>
          <div className="w-40">
            <DatePicker value={toDay} onChange={setToDay} ariaLabel="Đến ngày" />
          </div>
          {filter !== 'ALL' || query || fromDay || toDay ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFilter('ALL');
                setQuery('');
                setFromDay('');
                setToDay('');
              }}
            >
              Bỏ lọc
            </Button>
          ) : null}
        </div>
        <div className="flex w-full items-center gap-2 border-t border-line/70 pt-2">
          <Segmented
            value={filter}
            onChange={setFilter}
            items={[
              { id: 'ALL', label: 'Tất cả', count: rows.length },
              ...(canQuote ? [{ id: 'DRAFT' as Filter, label: 'Nháp' }] : []),
              { id: 'SENT_TO_CUSTOMER', label: 'Chờ duyệt' },
              { id: 'PARTIALLY_APPROVED', label: 'Duyệt một phần' },
              { id: 'APPROVED', label: 'Đã duyệt' },
              { id: 'REJECTED', label: 'Từ chối' },
            ]}
          />
        </div>
      </FilterBar>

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
          <DataTable<StaffQuotationSummary>
            rows={pagination.pageItems}
            rowKey={(row) => row.quotationId}
            onRowClick={(row) => setSelectedId(row.quotationId)}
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
                render: (row) => (
                  <div>
                    <p className="text-[12px] font-bold text-ink">Phiên bản v{row.quotationVersion}</p>
                    <p className="font-mono text-[10px] text-muted">
                      {row.quotationId.slice(0, 8)} · {row.createdAt ? formatDateTime(row.createdAt) : '—'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'job',
                header: 'Job Card',
                render: (row) => (
                  <Link
                    to={`/staff/service/job-cards/${row.jobCardId}`}
                    onClick={(event) => event.stopPropagation()}
                    className="font-mono text-[11px] font-bold text-brand-600 hover:underline"
                  >
                    {row.jobCardNumber}
                  </Link>
                ),
              },
              {
                key: 'vehicle',
                header: 'Xe · Khách',
                render: (row) => (
                  <div>
                    <p className="font-mono text-[11px] font-semibold text-ink">{row.vin}</p>
                    <p className="text-[11px] text-muted">{row.customerName ?? '—'}</p>
                  </div>
                ),
              },
              {
                key: 'sentAt',
                header: 'Gửi lúc',
                render: (row) => (
                  <span className="text-[11px] text-muted">{row.sentAt ? formatDateTime(row.sentAt) : 'Chưa gửi'}</span>
                ),
              },
              {
                key: 'total',
                header: 'Tổng cộng',
                align: 'right',
                render: (row) => <span className="font-bold tabular-nums">{formatVND(row.grandTotal)}</span>,
              },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (row) => (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={statusOf(row.status).tone}>{statusOf(row.status).label}</Badge>
                    {row.partsReservedAt ? <Badge tone="success">Đã giữ phụ tùng</Badge> : null}
                    {row.isCurrent ? <span className="text-[10px] font-bold text-muted">hiện hành</span> : null}
                  </div>
                ),
              },
              {
                key: 'action',
                header: '',
                align: 'right',
                render: (row) =>
                  row.status === 'DRAFT' ? (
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
                      {row.customerApprovedAt
                        ? `Duyệt ${formatDateTime(row.customerApprovedAt)}`
                        : row.customerRejectedAt
                          ? `Từ chối ${formatDateTime(row.customerRejectedAt)}`
                          : '—'}
                    </span>
                  ),
              },
            ]}
          />
        )}
        <PaginationBar
          page={pagination.page}
          pageSize={pagination.pageSize}
          total={pagination.total}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
          itemLabel="báo giá"
        />
      </Card>

      <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
        <FileText size={11} /> Một request `GET /quotations` (BE trả mảng, sắp theo ngày tạo); lọc trạng thái và tìm
        kiếm chạy phía client cho tới khi BE thêm phân trang.
      </p>

      <QuotationComposer
        open={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setEditingQuotation(null);
        }}
        jobCardOptions={composerOptions}
        initialQuotation={editingQuotation}
        onCreated={(quotation, jobCardId) => {
          void queryClient.invalidateQueries({ queryKey: ['staff-quotations-all'] });
          void queryClient.invalidateQueries({ queryKey: ['staff-quotations', jobCardId] });
          const edited = Boolean(editingQuotation);
          setEditingQuotation(null);
          notify(
            edited
              ? `Đã lưu báo giá v${quotation.quotationVersion} (${formatVND(quotation.grandTotal)}). Bản nháp cũ đã thay thế.`
              : `Đã tạo báo giá v${quotation.quotationVersion} (${formatVND(quotation.grandTotal)}). Bấm “Gửi khách” khi kiểm tra xong.`,
          );
        }}
      />

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `Báo giá v${selected.quotationVersion} · ${selected.jobCardNumber}` : ''}
        sub={selected ? statusOf(selected.status).label : undefined}
        footer={
          selected?.status === 'DRAFT' ? (
            <Can permission="QUOTE_CREATE">
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  disabled={!selectedDetail}
                  onClick={() => {
                    if (!selectedDetail) return;
                    setEditingQuotation(selectedDetail);
                    setSelectedId(null);
                    setComposerOpen(true);
                  }}
                >
                  <Pencil size={15} /> Chỉnh sửa nháp
                </Button>
                <Button
                  className="flex-1"
                  disabled={sendMutation.isPending}
                  onClick={() => sendMutation.mutate(selected)}
                >
                  <Send size={15} /> Gửi khách duyệt
                </Button>
              </div>
            </Can>
          ) : null
        }
      >
        {selectedDetail ? (
          <QuotationDetailContent quotation={selectedDetail} tasks={detailTasksQuery.data} />
        ) : detailQuery.isError ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
            {describeWorkshopError(detailQuery.error, 'Không tải được chi tiết báo giá.')}
          </p>
        ) : selected ? (
          <p className="py-6 text-center text-[11.5px] text-muted">Đang tải chi tiết báo giá…</p>
        ) : null}
      </Drawer>
    </div>
  );
}
