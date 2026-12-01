import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CircleDollarSign, FileText, Plus, Send, ShieldAlert, XCircle } from 'lucide-react';
import { recallVins } from '../../data/mock';
import { warrantyClaims as seedClaims } from '../../data/mock';
import type { WarrantyClaim, WarrantyStatus } from '../../data/types';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Segmented,
  Select,
  Textarea,
} from '@mekong/ui';
import { formatCompact, formatDate, formatDateTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';

type Filter = 'ALL' | WarrantyStatus;

const FLOW: WarrantyStatus[] = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PAID', 'CLOSED'];

const VIN_OPTIONS = Array.from(new Map(recallVins.map((row) => [row.vin, row])).values());

const EMPTY_FORM = {
  vin: VIN_OPTIONS[0]?.vin ?? '',
  issue: '',
  coverage: '3 năm / 100.000 km',
  requestedAmount: '',
  evidenceCount: '1',
};

export function WarrantyClaimsPage() {
  const [rows, setRows] = useState<WarrantyClaim[]>(seedClaims);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [flash, setFlash] = useState<string | null>(null);

  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const vehicle = VIN_OPTIONS.find((row) => row.vin === form.vin);

  const visible = useMemo(
    () =>
      rows.filter((row) => {
        const matchFilter = filter === 'ALL' || row.status === filter;
        const text = `${row.id} ${row.vin} ${row.plate} ${row.customer}`.toLowerCase();
        return matchFilter && text.includes(query.toLowerCase());
      }),
    [rows, filter, query],
  );

  const flashMessage = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3500);
  };

  const patch = (id: string, changes: Partial<WarrantyClaim>, message: string) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...changes } : row)));
    flashMessage(message);
  };

  const create = () => {
    if (!vehicle || !form.issue) return;
    const next: WarrantyClaim = {
      id: `WC-${10005 + rows.length}`,
      vin: vehicle.vin,
      plate: vehicle.plate,
      model: vehicle.model,
      customer: vehicle.customer,
      phone: vehicle.phone,
      issue: form.issue,
      claimDate: new Date().toISOString(),
      status: 'SUBMITTED',
      coverage: form.coverage,
      requestedAmount: Number(form.requestedAmount || 0),
      evidenceCount: Number(form.evidenceCount || 0),
    };
    setRows((current) => [next, ...current]);
    setForm(EMPTY_FORM);
    setCreateOpen(false);
    flashMessage(`Đã lập hồ sơ ${next.id} cho ${vehicle.plate}.`);
  };

  const submitted = rows.filter((row) => row.status === 'SUBMITTED').length;
  const reviewing = rows.filter((row) => row.status === 'UNDER_REVIEW').length;
  const approved = rows.filter((row) => row.status === 'APPROVED').length;
  const paidValue = rows
    .filter((row) => row.status === 'PAID' || row.status === 'CLOSED')
    .reduce((sum, row) => sum + (row.approvedAmount ?? 0), 0);

  const stepIndex = selected ? FLOW.indexOf(selected.status) : -1;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Bảo hành & triệu hồi · Chuyên viên bảo hành"
        title="Hồ sơ bảo hành"
        sub="Lập hồ sơ claim gửi hãng qua API giả lập, theo dõi duyệt và thanh toán bồi hoàn."
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {submitted + reviewing} đang xử lý
            </Badge>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus size={15} /> Lập hồ sơ
            </Button>
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: 'Chờ gửi hãng', value: submitted, hint: 'Hồ sơ mới lập' },
          { label: 'Hãng đang duyệt', value: reviewing, hint: 'Đã gửi OEM mock' },
          { label: 'Được bảo hành', value: approved, hint: 'Chờ chi trả' },
          { label: 'Đã chi trả', value: formatCompact(paidValue), hint: 'Hãng bồi hoàn' },
        ].map((item) => (
          <Card key={item.label} className="p-4">
            <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">{item.label}</p>
            <p className="mt-1 text-[20px] font-extrabold text-ink tabular-nums">{item.value}</p>
            <p className="text-[11px] text-muted">{item.hint}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm mã hồ sơ, VIN, khách…" className="w-full sm:w-80" />
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: rows.length },
            { id: 'SUBMITTED', label: 'Chờ gửi' },
            { id: 'UNDER_REVIEW', label: 'Đang duyệt' },
            { id: 'APPROVED', label: 'Được duyệt' },
            { id: 'PAID', label: 'Đã trả' },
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
              header: 'Hồ sơ',
              render: (row) => <span className="font-mono text-[11px] whitespace-nowrap text-muted">{row.id}</span>,
            },
            {
              key: 'vehicle',
              header: 'Xe / VIN',
              render: (row) => (
                <div>
                  <p className="font-semibold text-ink">{row.model}</p>
                  <p className="font-mono text-[10.5px] text-muted">
                    {row.plate} · {row.vin.slice(-6)}
                  </p>
                </div>
              ),
            },
            {
              key: 'customer',
              header: 'Khách hàng',
              render: (row) => (
                <div>
                  <p className="font-semibold text-ink">{row.customer}</p>
                  <p className="text-[11px] text-muted">{row.coverage}</p>
                </div>
              ),
            },
            {
              key: 'issue',
              header: 'Nội dung',
              render: (row) => <span className="line-clamp-2 max-w-[260px] text-[11.5px] text-ink-3">{row.issue}</span>,
            },
            {
              key: 'amount',
              header: 'Giá trị',
              align: 'right',
              render: (row) => (
                <div>
                  <p className="font-bold tabular-nums">{formatCompact(row.approvedAmount ?? row.requestedAmount)}</p>
                  <p className="text-[10.5px] text-muted">{row.approvedAmount ? 'hãng duyệt' : 'đề nghị'}</p>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => (
                <div className="flex flex-col items-start gap-1">
                  <Badge tone={statusOf(row.status).tone} className="whitespace-nowrap">
                    {statusOf(row.status).label}
                  </Badge>
                  {row.oemRef ? <span className="font-mono text-[9.5px] whitespace-nowrap text-muted">{row.oemRef}</span> : null}
                </div>
              ),
            },
          ]}
        />
      </Card>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `${selected.id} · ${selected.plate}` : ''}
        sub={selected ? `${selected.model} · ${selected.customer} · lập ${formatDate(selected.claimDate)}` : undefined}
        width="lg"
        footer={
          selected ? (
            <div className="flex flex-wrap justify-end gap-2">
              {selected.status === 'SUBMITTED' ? (
                <Button
                  onClick={() =>
                    patch(
                      selected.id,
                      { status: 'UNDER_REVIEW', oemRef: `OEM-MOCK-${88000 + rows.indexOf(selected) * 37}` },
                      `${selected.id} đã gửi hãng (API giả lập) — chờ duyệt.`,
                    )
                  }
                >
                  <Send size={14} /> Gửi hãng
                </Button>
              ) : null}
              {selected.status === 'UNDER_REVIEW' ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() => patch(selected.id, { status: 'REJECTED' }, `${selected.id} bị hãng từ chối.`)}
                  >
                    <XCircle size={14} /> Từ chối
                  </Button>
                  <Button
                    onClick={() =>
                      patch(
                        selected.id,
                        { status: 'APPROVED', approvedAmount: selected.requestedAmount },
                        `${selected.id} được hãng duyệt ${formatVND(selected.requestedAmount)}.`,
                      )
                    }
                  >
                    <CheckCircle2 size={14} /> Hãng duyệt
                  </Button>
                </>
              ) : null}
              {selected.status === 'APPROVED' ? (
                <Button
                  onClick={() =>
                    patch(
                      selected.id,
                      { status: 'PAID', approvedAmount: selected.approvedAmount ?? selected.requestedAmount },
                      `${selected.id} đã được hãng chi trả — chờ đóng hồ sơ.`,
                    )
                  }
                >
                  <CircleDollarSign size={14} /> Xác nhận hãng đã chi trả
                </Button>
              ) : null}
              {selected.status === 'PAID' ? (
                <Button variant="outline" onClick={() => patch(selected.id, { status: 'CLOSED' }, `${selected.id} đã đóng.`)}>
                  Đóng hồ sơ
                </Button>
              ) : null}
            </div>
          ) : null
        }
      >
        {selected ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone={statusOf(selected.status).tone}>{statusOf(selected.status).label}</Badge>
              {selected.jobId ? (
                <Link to={`/staff/service/job-cards/${selected.jobId}`} className="text-[11px] font-bold text-brand-600 hover:underline">
                  Mở Job Card {selected.jobId}
                </Link>
              ) : null}
            </div>

            <div className="grid gap-2 text-[11.5px] sm:grid-cols-2">
              {[
                ['VIN', selected.vin],
                ['Biển số', selected.plate],
                ['Bảo hành', selected.coverage],
                ['Mã hãng', selected.oemRef ?? 'Chưa gửi'],
                ['Giá trị đề nghị', formatVND(selected.requestedAmount)],
                ['Hãng duyệt', selected.approvedAmount ? formatVND(selected.approvedAmount) : '—'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-line p-2.5">
                  <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                  <p className="mt-0.5 font-bold text-ink">{value}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-mist p-3 text-[11.5px] text-ink-3">{selected.issue}</div>

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-ink">Minh chứng</p>
              <p className="flex items-center gap-1.5 text-[11px] text-muted">
                <FileText size={12} /> {selected.evidenceCount} ảnh minh chứng (mô phỏng — BE chưa có API upload)
              </p>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-bold text-ink">Tiến trình hồ sơ</p>
              <ol className="flex flex-col gap-0">
                {FLOW.map((step, index) => {
                  const rejected = selected.status === 'REJECTED';
                  const done = rejected ? step === 'SUBMITTED' || step === 'UNDER_REVIEW' : index <= stepIndex;
                  return (
                    <li key={step} className="flex gap-2.5">
                      <div className="flex flex-col items-center">
                        <span
                          className={cn(
                            'grid size-4 place-items-center rounded-full border text-[8px] font-extrabold',
                            done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line bg-white text-muted',
                          )}
                        >
                          {done ? '✓' : index + 1}
                        </span>
                        {index < FLOW.length - 1 ? <span className="my-0.5 h-4 w-px bg-line" /> : null}
                      </div>
                      <span className={cn('pb-2 text-[11px]', done ? 'font-bold text-ink' : 'text-muted')}>
                        {statusOf(step).label}
                      </span>
                    </li>
                  );
                })}
                {selected.status === 'REJECTED' ? (
                  <li className="flex items-center gap-2 pl-0.5 text-[11px] font-bold text-red-600">
                    <XCircle size={12} /> Hãng từ chối — không chi trả
                  </li>
                ) : null}
              </ol>
            </div>

            <p className="rounded-xl bg-mist p-3 text-[10.5px] leading-relaxed text-muted">
              BE hiện có tạo/list/cập nhật trạng thái claim; chưa lưu trường thanh toán và chưa upload minh chứng.
              Hồ sơ đang ghi nhận ngày lập {formatDateTime(selected.claimDate)}.
            </p>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Lập hồ sơ bảo hành"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Hủy
            </Button>
            <Button onClick={create} disabled={!vehicle || !form.issue}>
              Tạo hồ sơ
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field label="VIN (xe đã bán)" required>
            <Select value={form.vin} onChange={(event) => setForm({ ...form, vin: event.target.value })}>
              {VIN_OPTIONS.map((row) => (
                <option key={row.vin} value={row.vin}>
                  {row.plate} · {row.model} · {row.customer}
                </option>
              ))}
            </Select>
          </Field>
          {vehicle ? (
            <p className="flex items-center gap-1.5 rounded-lg bg-mist px-3 py-2 text-[11px] text-muted">
              <ShieldAlert size={12} /> {vehicle.customer} · {vehicle.phone} · đã bán {formatDate(vehicle.soldAt)}
            </p>
          ) : null}
          <Field label="Nội dung lỗi" required>
            <Textarea
              value={form.issue}
              onChange={(event) => setForm({ ...form, issue: event.target.value })}
              placeholder="Mô tả hiện tượng, điều kiện phát sinh…"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Thời hạn bảo hành">
              <Select value={form.coverage} onChange={(event) => setForm({ ...form, coverage: event.target.value })}>
                {['3 năm / 100.000 km', '2 năm / 50.000 km', '5 năm / 150.000 km', 'Đã hết hạn bảo hành'].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </Select>
            </Field>
            <Field label="Giá trị đề nghị (₫)">
              <Input
                value={form.requestedAmount}
                onChange={(event) => setForm({ ...form, requestedAmount: event.target.value })}
                inputMode="numeric"
                placeholder="4850000"
              />
            </Field>
            <Field label="Số ảnh minh chứng" hint="Mô phỏng — BE chưa có API upload">
              <Input
                value={form.evidenceCount}
                onChange={(event) => setForm({ ...form, evidenceCount: event.target.value })}
                inputMode="numeric"
              />
            </Field>
          </div>
        </div>
      </Modal>

      <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
        <ShieldAlert size={11} /> Hồ sơ mới ở trạng thái SUBMITTED; bấm “Gửi hãng” trong chi tiết để chuyển UNDER_REVIEW.
      </p>
    </div>
  );
}
