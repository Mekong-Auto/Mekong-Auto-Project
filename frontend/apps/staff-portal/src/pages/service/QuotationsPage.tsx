import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock3, FileText, Plus, Send } from 'lucide-react';
import { jobCards, jobTotal, serviceQuotations as seedQuotations } from '../../data/mock';
import type { ServiceQuotation, ServiceQuoteStatus } from '../../data/types';
import {
  Badge,
  Button,
  Card,
  CardHead,
  DataTable,
  Drawer,
  Field,
  Input,
  PageHeader,
  SearchInput,
  Segmented,
  Select,
} from '@mekong/ui';
import { formatCompact, formatDateTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';

type Filter = 'ALL' | ServiceQuoteStatus;

const OPEN_JOBS = jobCards.filter((job) => !['COMPLETED', 'CLOSED'].includes(job.status));

export function QuotationsPage() {
  const [rows, setRows] = useState<ServiceQuotation[]>(seedQuotations);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [jobId, setJobId] = useState(OPEN_JOBS[0]?.id ?? '');
  const [taxRate, setTaxRate] = useState('8');
  const [flash, setFlash] = useState<string | null>(null);

  const selected = rows.find((row) => row.id === selectedId) ?? null;

  const visible = useMemo(
    () =>
      rows.filter((row) => {
        const matchFilter = filter === 'ALL' || row.status === filter;
        const text = `${row.id} ${row.jobId} ${row.customer} ${row.plate}`.toLowerCase();
        return matchFilter && text.includes(query.toLowerCase());
      }),
    [rows, filter, query],
  );

  const job = jobCards.find((item) => item.id === jobId);
  const labor = job?.labor ?? 0;
  const parts = job ? jobTotal(job) - job.labor : 0;
  const rate = Number(taxRate || 0) / 100;
  const previewTotal = Math.round((labor + parts) * (1 + rate));

  const flashMessage = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3200);
  };

  const send = (id: string) => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, status: 'SENT_TO_CUSTOMER', sentAt: new Date().toISOString() } : row)),
    );
    flashMessage(`${id} đã gửi khách — chờ khách duyệt trên cổng khách hàng.`);
  };

  const create = () => {
    if (!job) return;
    const family = rows.filter((row) => row.jobId === job.id);
    const version = Math.max(0, ...family.map((row) => row.version)) + 1;
    const next: ServiceQuotation = {
      id: `SQ-${7100 + rows.length + 1}`,
      jobId: job.id,
      customer: job.customer,
      plate: job.plate,
      model: job.model,
      version,
      labor,
      parts,
      taxRate: rate,
      total: previewTotal,
      status: 'DRAFT',
      current: true,
    };
    setRows((current) => [next, ...current.map((row) => (row.jobId === job.id ? { ...row, current: false } : row))]);
    setCreateOpen(false);
    flashMessage(`Đã tạo báo giá ${next.id} phiên bản v${version} cho ${job.id}.`);
  };

  const sending = rows.filter((row) => row.status === 'SENT_TO_CUSTOMER').length;
  const drafts = rows.filter((row) => row.status === 'DRAFT').length;
  const approvedValue = rows
    .filter((row) => row.status === 'APPROVED')
    .reduce((sum, row) => sum + row.total, 0);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
        title="Báo giá dịch vụ"
        sub="Lập báo giá theo Job Card, gửi khách duyệt trên cổng khách hàng và giữ phụ tùng khi khách đồng ý."
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {sending} chờ khách duyệt
            </Badge>
            <Button onClick={() => setCreateOpen(true)} disabled={!job}>
              <Plus size={15} /> Tạo báo giá
            </Button>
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
          { label: 'Giá trị đã duyệt', value: formatCompact(approvedValue), hint: 'Phụ tùng đã được giữ' },
        ].map((item) => (
          <Card key={item.label} className="p-4">
            <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">{item.label}</p>
            <p className="mt-1 text-[22px] font-extrabold text-ink tabular-nums">{item.value}</p>
            <p className="text-[11px] text-muted">{item.hint}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm báo giá, Job Card, khách…" className="w-full sm:w-80" />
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
        <DataTable
          rows={visible}
          rowKey={(row) => row.id}
          onRowClick={(row) => setSelectedId(row.id)}
          columns={[
            {
              key: 'id',
              header: 'Báo giá',
              render: (row) => (
                <div>
                  <p className="font-mono text-[11px] text-muted">{row.id}</p>
                  <p className="text-[10.5px] text-muted">Phiên bản v{row.version}</p>
                </div>
              ),
            },
            {
              key: 'job',
              header: 'Job Card',
              render: (row) => (
                <Link
                  to={`/staff/service/job-cards/${row.jobId}`}
                  onClick={(event) => event.stopPropagation()}
                  className="font-mono text-[11px] font-bold text-brand-600 hover:underline"
                >
                  {row.jobId}
                </Link>
              ),
            },
            {
              key: 'customer',
              header: 'Khách hàng',
              render: (row) => (
                <div>
                  <p className="font-semibold text-ink">{row.customer}</p>
                  <p className="text-[11px] text-muted">
                    {row.plate} · {row.model}
                  </p>
                </div>
              ),
            },
            {
              key: 'total',
              header: 'Tổng cộng',
              align: 'right',
              render: (row) => <span className="font-bold tabular-nums">{formatCompact(row.total)}</span>,
            },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => (
                <div className="flex items-center gap-1.5">
                  <Badge tone={statusOf(row.status).tone}>{statusOf(row.status).label}</Badge>
                  {row.current ? <span className="text-[10px] font-bold text-muted">hiện hành</span> : null}
                </div>
              ),
            },
            {
              key: 'action',
              header: '',
              align: 'right',
              render: (row) =>
                row.status === 'DRAFT' ? (
                  <Button
                    size="sm"
                    onClick={(event) => {
                      event.stopPropagation();
                      send(row.id);
                    }}
                  >
                    <Send size={12} /> Gửi khách
                  </Button>
                ) : (
                  <span className="text-[10.5px] text-muted">{row.sentAt ? `Gửi ${formatDateTime(row.sentAt)}` : '—'}</span>
                ),
            },
          ]}
        />
      </Card>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `${selected.id} · ${selected.jobId}` : ''}
        sub={selected ? `${selected.customer} · ${selected.plate} · v${selected.version}` : undefined}
        footer={
          selected?.status === 'DRAFT' ? (
            <Button className="w-full" onClick={() => send(selected.id)}>
              <Send size={15} /> Gửi khách duyệt
            </Button>
          ) : null
        }
      >
        {selected ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <Badge tone={statusOf(selected.status).tone}>{statusOf(selected.status).label}</Badge>
              <span className="text-[11px] text-muted">{selected.model}</span>
            </div>

            <div className="flex flex-col gap-2 rounded-xl border border-line p-3 text-[11.5px]">
              <div className="flex justify-between">
                <span className="text-muted">Công lao động</span>
                <span className="font-semibold tabular-nums">{formatVND(selected.labor)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Phụ tùng</span>
                <span className="font-semibold tabular-nums">{formatVND(selected.parts)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Thuế GTGT ({Math.round(selected.taxRate * 100)}%)</span>
                <span className="font-semibold tabular-nums">{formatVND(selected.total - selected.labor - selected.parts)}</span>
              </div>
              <div className="mt-1 flex justify-between border-t border-line pt-2">
                <span className="font-extrabold text-ink">Tổng cộng</span>
                <span className="font-extrabold text-ink tabular-nums">{formatVND(selected.total)}</span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 text-[11px] text-muted">
              <p className="flex items-center gap-1.5">
                <Clock3 size={11} /> Tạo: {selected.sentAt ? formatDateTime(selected.sentAt) : 'bản nháp'}
              </p>
              {selected.decidedAt ? (
                <p className="flex items-center gap-1.5">
                  <CheckCircle2 size={11} /> Khách phản hồi: {formatDateTime(selected.decidedAt)}
                </p>
              ) : null}
            </div>

            <p className="rounded-xl bg-mist p-3 text-[10.5px] leading-relaxed text-muted">
              Khách duyệt trên cổng khách hàng sẽ kích hoạt giữ phụ tùng ở Parts service. Báo giá mới cho cùng Job Card sẽ
              tăng phiên bản và đánh dấu bản cũ không còn hiện hành.
            </p>
          </div>
        ) : null}
      </Drawer>

      <Drawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tạo báo giá dịch vụ"
        sub="BE tính công từ các hạng mục task; phụ tùng lấy theo Job Card."
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Hủy
            </Button>
            <Button onClick={create} disabled={!job}>
              Tạo bản nháp
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Job Card" required>
            <Select value={jobId} onChange={(event) => setJobId(event.target.value)}>
              {OPEN_JOBS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id} · {item.plate} · {item.customer}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Thuế GTGT (%)">
            <Input value={taxRate} onChange={(event) => setTaxRate(event.target.value)} inputMode="numeric" />
          </Field>

          {job ? (
            <Card>
              <CardHead title="Xem trước báo giá" sub={`${job.id} · ${job.model} · ${job.plate}`} />
              <div className="flex flex-col gap-2 px-4 py-3 text-[11.5px]">
                <div className="flex justify-between">
                  <span className="text-muted">Công lao động</span>
                  <span className="font-semibold tabular-nums">{formatVND(labor)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Phụ tùng ({job.parts.length} mã)</span>
                  <span className="font-semibold tabular-nums">{formatVND(parts)}</span>
                </div>
                <div className="mt-1 flex justify-between border-t border-line pt-2">
                  <span className="font-extrabold text-ink">Tổng cộng</span>
                  <span className="font-extrabold text-ink tabular-nums">{formatVND(previewTotal)}</span>
                </div>
              </div>
            </Card>
          ) : null}

          <p className="text-[10.5px] text-muted">
            Bản nháp mới sẽ có phiên bản cao hơn và thay thế báo giá hiện hành của Job Card.
          </p>
        </div>
      </Drawer>

      <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
        <FileText size={11} /> Dữ liệu mô phỏng — BE đã có tạo/gửi/duyệt báo giá và giữ phụ tùng qua Parts service.
      </p>
    </div>
  );
}
