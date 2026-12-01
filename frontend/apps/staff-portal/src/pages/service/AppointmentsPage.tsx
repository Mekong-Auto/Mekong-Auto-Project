import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, CheckCircle2, Clock3, PhoneCall, RefreshCcw, XCircle } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { appointments as seedAppointments } from '../../data/mock';
import type { Appointment, AppointmentStatus } from '../../data/types';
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
  buttonClass,
} from '@mekong/ui';
import { formatDate, formatDateTime, formatTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';

type Filter = 'ALL' | AppointmentStatus;

const SERVICE_TYPES = [
  'Bảo dưỡng 5.000 km',
  'Bảo dưỡng 10.000 km',
  'Bảo dưỡng 20.000 km',
  'Bảo dưỡng 40.000 km',
  'Sửa chữa chung',
  'Kiểm tra điều hoà',
  'Triệu hồi RECALL-DEMO-001',
];

const EMPTY_FORM = {
  customer: '',
  phone: '',
  vin: '',
  plate: '',
  model: 'Camry 2.0Q',
  serviceType: SERVICE_TYPES[0],
  scheduledAt: '',
};

function isToday(value: string): boolean {
  return new Date(value).toDateString() === new Date().toDateString();
}

export function AppointmentsPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Appointment[]>(seedAppointments);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [flash, setFlash] = useState<string | null>(null);

  const selected = rows.find((row) => row.id === selectedId) ?? null;

  const visible = useMemo(
    () =>
      rows.filter((row) => {
        const matchFilter = filter === 'ALL' || row.status === filter;
        const text = `${row.id} ${row.customer} ${row.plate} ${row.model} ${row.phone}`.toLowerCase();
        return matchFilter && text.includes(query.toLowerCase());
      }),
    [rows, filter, query],
  );

  const flashMessage = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3200);
  };

  const update = (id: string, status: AppointmentStatus, message: string) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, status } : row)));
    flashMessage(message);
  };

  const create = () => {
    if (!form.customer || !form.scheduledAt) return;
    const next: Appointment = {
      id: `APT-${3400 + rows.length + 1}`,
      customer: form.customer,
      phone: form.phone || '—',
      vin: form.vin || '—',
      plate: form.plate || '—',
      model: form.model,
      serviceType: form.serviceType,
      scheduledAt: new Date(form.scheduledAt).toISOString(),
      status: 'BOOKED',
      advisor: user?.displayName ?? 'Lê Thu Hà',
    };
    setRows((current) => [next, ...current]);
    setForm(EMPTY_FORM);
    setCreateOpen(false);
    flashMessage(`Đã đặt lịch ${next.id} cho ${next.customer}.`);
  };

  const today = rows.filter((row) => isToday(row.scheduledAt)).length;
  const waiting = rows.filter((row) => row.status === 'BOOKED' || row.status === 'RESCHEDULED').length;
  const arrived = rows.filter((row) => row.status === 'ARRIVED').length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
        title="Lịch hẹn"
        sub="Quản lý lịch đặt trước, xác nhận khách đến và chuyển sang tiếp nhận xe."
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {today} lịch hôm nay
            </Badge>
            <Button onClick={() => setCreateOpen(true)}>
              <CalendarPlus size={15} /> Đặt lịch mới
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
          { label: 'Chờ khách đến', value: waiting, hint: 'Đã đặt + đổi lịch' },
          { label: 'Đã đến quầy', value: arrived, hint: 'Sẵn sàng tạo Job Card' },
          { label: 'Tổng lịch hôm nay', value: today, hint: 'Tất cả trạng thái' },
        ].map((item) => (
          <Card key={item.label} className="flex items-center justify-between p-4">
            <div>
              <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">{item.label}</p>
              <p className="mt-1 text-[22px] font-extrabold text-ink tabular-nums">{item.value}</p>
              <p className="text-[11px] text-muted">{item.hint}</p>
            </div>
            <span className="grid size-9 place-items-center rounded-xl bg-mist text-muted">
              <Clock3 size={16} />
            </span>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm khách, biển số, VIN…" className="w-full sm:w-80" />
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: rows.length },
            { id: 'BOOKED', label: 'Đã đặt' },
            { id: 'ARRIVED', label: 'Đã đến' },
            { id: 'RESCHEDULED', label: 'Đổi lịch' },
            { id: 'CANCELLED', label: 'Đã hủy' },
          ]}
        />
      </div>

      <Card>
        <DataTable
          rows={visible}
          rowKey={(row) => row.id}
          onRowClick={(row) => setSelectedId(row.id)}
          columns={[
            { key: 'id', header: 'Mã lịch', render: (row) => <span className="font-mono text-[11px] text-muted">{row.id}</span> },
            {
              key: 'time',
              header: 'Thời gian',
              render: (row) => (
                <div>
                  <p className="font-bold text-ink tabular-nums">{formatTime(row.scheduledAt)}</p>
                  <p className="text-[11px] text-muted">{formatDate(row.scheduledAt)}</p>
                </div>
              ),
            },
            {
              key: 'customer',
              header: 'Khách hàng',
              render: (row) => (
                <div>
                  <p className="font-semibold text-ink">{row.customer}</p>
                  <p className="text-[11px] text-muted">{row.phone}</p>
                </div>
              ),
            },
            {
              key: 'vehicle',
              header: 'Xe',
              render: (row) => (
                <div>
                  <p className="font-semibold text-ink">{row.model}</p>
                  <p className="text-[11px] text-muted">{row.plate}</p>
                </div>
              ),
            },
            { key: 'service', header: 'Dịch vụ', render: (row) => <span className="text-[11.5px]">{row.serviceType}</span> },
            { key: 'advisor', header: 'Cố vấn', render: (row) => <span className="text-[11.5px] text-muted">{row.advisor}</span> },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => <Badge tone={statusOf(row.status).tone}>{statusOf(row.status).label}</Badge>,
            },
          ]}
        />
      </Card>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `${selected.id} · ${formatTime(selected.scheduledAt)}` : ''}
        sub={selected ? `${formatDate(selected.scheduledAt)} · ${selected.customer} · ${selected.phone}` : undefined}
        footer={
          selected ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Link to="/staff/service/reception" className={buttonClass('primary')}>
                Tạo Job Card
              </Link>
              <Button
                variant="outline"
                disabled={selected.status === 'CANCELLED'}
                onClick={() => update(selected.id, 'RESCHEDULED', `${selected.id} đã đổi lịch — đã thông báo khách.`)}
              >
                <RefreshCcw size={14} /> Đổi lịch
              </Button>
              <Button
                variant="ghost"
                disabled={selected.status === 'CANCELLED'}
                onClick={() => update(selected.id, 'CANCELLED', `${selected.id} đã hủy — slot được giải phóng.`)}
              >
                <XCircle size={14} /> Hủy lịch
              </Button>
            </div>
          ) : null
        }
      >
        {selected ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <Badge tone={statusOf(selected.status).tone}>{statusOf(selected.status).label}</Badge>
              <span className="text-[11px] text-muted">Cố vấn: {selected.advisor}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              {[
                ['Xe', selected.model],
                ['Biển số', selected.plate],
                ['VIN', selected.vin],
                ['Khoang', selected.bay ? `K${selected.bay}` : 'Chưa xếp'],
                ['Dịch vụ', selected.serviceType],
                ['Thời gian', formatDateTime(selected.scheduledAt)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-line p-2.5">
                  <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                  <p className="mt-0.5 font-bold text-ink">{value}</p>
                </div>
              ))}
            </div>

            {selected.note ? (
              <div className="rounded-xl bg-mist p-3 text-[11.5px] text-ink-3">{selected.note}</div>
            ) : null}

            <button
              type="button"
              onClick={() => update(selected.id, 'ARRIVED', `${selected.customer} đã đến quầy lúc ${formatTime(new Date())}.`)}
              disabled={selected.status === 'ARRIVED' || selected.status === 'CANCELLED'}
              className={buttonClass('outline', 'md', 'w-full justify-start')}
            >
              <CheckCircle2 size={14} /> Đánh dấu khách đã đến
            </button>
            <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
              <PhoneCall size={11} /> BE hiện chỉ nhận đổi/hủy lịch (RESCHEDULED/CANCELLED); trạng thái ARRIVED đang mô phỏng trên FE.
            </p>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Đặt lịch mới"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Hủy
            </Button>
            <Button onClick={create} disabled={!form.customer || !form.scheduledAt}>
              Đặt lịch
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Khách hàng" required>
            <Input value={form.customer} onChange={(event) => setForm({ ...form, customer: event.target.value })} placeholder="Nguyễn Văn A" />
          </Field>
          <Field label="Số điện thoại">
            <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="0909 123 456" />
          </Field>
          <Field label="Biển số">
            <Input value={form.plate} onChange={(event) => setForm({ ...form, plate: event.target.value })} placeholder="60A-123.45" />
          </Field>
          <Field label="VIN">
            <Input value={form.vin} onChange={(event) => setForm({ ...form, vin: event.target.value.toUpperCase() })} placeholder="MR0KB3CD5…" className="font-mono" />
          </Field>
          <Field label="Dòng xe">
            <Select value={form.model} onChange={(event) => setForm({ ...form, model: event.target.value })}>
              {['Camry 2.0Q', 'Camry HEV Premium', 'Corolla Cross 1.8V', 'Corolla Cross 1.8HEV', 'Hilux 2.8 Pro', 'Hilux Adventure'].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </Field>
          <Field label="Loại dịch vụ">
            <Select value={form.serviceType} onChange={(event) => setForm({ ...form, serviceType: event.target.value })}>
              {SERVICE_TYPES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </Field>
          <Field label="Thời gian hẹn" required className="sm:col-span-2">
            <Input
              type="datetime-local"
              value={form.scheduledAt}
              onChange={(event) => setForm({ ...form, scheduledAt: event.target.value })}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
