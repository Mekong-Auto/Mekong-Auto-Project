import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCircle2, Gauge } from 'lucide-react';
import {
  maintenancePackages as seedPackages,
  maintenanceReminders as seedReminders,
} from '../../data/mock';
import type { MaintenancePackage, MaintenanceReminder } from '../../data/types';
import {
  Badge,
  Button,
  Card,
  CardHead,
  DataTable,
  Drawer,
  EmptyState,
  PageHeader,
  SearchInput,
  Segmented,
  Select,
  buttonClass,
} from '@mekong/ui';
import { formatDate, formatTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';

type Tab = 'REMINDERS' | 'PACKAGES';

export function MaintenancePage() {
  const [tab, setTab] = useState<Tab>('REMINDERS');
  const [rows, setRows] = useState<MaintenanceReminder[]>(seedReminders);
  const [packages] = useState<MaintenancePackage[]>(seedPackages);
  const [query, setQuery] = useState('');
  const [model, setModel] = useState('ALL');
  const [selectedPackage, setSelectedPackage] = useState<MaintenancePackage | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const models = useMemo(() => ['ALL', ...new Set(packages.map((item) => item.model))], [packages]);

  const visibleReminders = useMemo(
    () =>
      rows.filter((row) => {
        const text = `${row.customer} ${row.plate} ${row.model} ${row.vin}`.toLowerCase();
        return text.includes(query.toLowerCase());
      }),
    [rows, query],
  );

  const visiblePackages = useMemo(
    () => packages.filter((item) => model === 'ALL' || item.model === model),
    [packages, model],
  );

  const remind = (row: MaintenanceReminder) => {
    setRows((current) =>
      current.map((item) => (item.id === row.id ? { ...item, remindedAt: new Date().toISOString() } : item)),
    );
    setFlash(`Đã gửi nhắc bảo dưỡng tới ${row.customer} (${row.phone}) — ${row.dueKm.toLocaleString('vi-VN')} km.`);
    setTimeout(() => setFlash(null), 3500);
  };

  const overdue = rows.filter((row) => row.status === 'OVERDUE').length;
  const dueSoon = rows.filter((row) => row.status === 'DUE_SOON').length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
        title="Bảo dưỡng mốc km"
        sub="Nhắc khách theo mốc km và thời gian (thêm 6 tháng kể từ lần bảo dưỡng gần nhất)."
        actions={
          <>
            <Badge tone="danger" className="px-3 py-1.5 text-[11px]">
              {overdue} quá hạn
            </Badge>
            <Badge tone="warn" className="px-3 py-1.5 text-[11px]">
              {dueSoon} sắp đến hạn
            </Badge>
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <Segmented
        value={tab}
        onChange={setTab}
        items={[
          { id: 'REMINDERS', label: 'Nhắc khách', count: rows.length },
          { id: 'PACKAGES', label: 'Gói bảo dưỡng', count: packages.length },
        ]}
      />

      {tab === 'REMINDERS' ? (
        <>
          <SearchInput value={query} onChange={setQuery} placeholder="Tìm khách, biển số, VIN…" className="w-full sm:w-80" />
          <Card>
            <DataTable
              rows={visibleReminders}
              rowKey={(row) => row.id}
              columns={[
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
                {
                  key: 'km',
                  header: 'Km hiện tại / mốc',
                  render: (row) => (
                    <div>
                      <p className="font-bold text-ink tabular-nums">
                        {row.currentKm.toLocaleString('vi-VN')} / {row.dueKm.toLocaleString('vi-VN')} km
                      </p>
                      <p className="text-[11px] text-muted">
                        {row.dueKm > row.currentKm
                          ? `còn ${(row.dueKm - row.currentKm).toLocaleString('vi-VN')} km`
                          : `vượt ${(row.currentKm - row.dueKm).toLocaleString('vi-VN')} km`}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'dueAt',
                  header: 'Hạn theo thời gian',
                  render: (row) => (
                    <div>
                      <p className="font-semibold text-ink tabular-nums">{formatDate(row.dueAt)}</p>
                      <p className="text-[11px] text-muted">{formatTime(row.dueAt)}</p>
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
                      {row.remindedAt ? <span className="text-[10px] text-muted">Đã nhắc {formatDate(row.remindedAt)}</span> : null}
                    </div>
                  ),
                },
                {
                  key: 'action',
                  header: '',
                  align: 'right',
                  render: (row) => (
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => remind(row)}>
                        <Bell size={12} /> Nhắc khách
                      </Button>
                      <Link to="/staff/service/appointments" className={buttonClass('ghost', 'sm')}>
                        Đặt lịch
                      </Link>
                    </div>
                  ),
                },
              ]}
            />
          </Card>
          <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
            <Gauge size={11} /> BE tính mốc kế tiếp từ lần COMPLETED/CLOSED gần nhất; gói bảo dưỡng lấy theo dòng xe.
          </p>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={model} onChange={(event) => setModel(event.target.value)} className="w-full sm:w-56">
              {models.map((item) => (
                <option key={item} value={item}>
                  {item === 'ALL' ? 'Tất cả dòng xe' : item}
                </option>
              ))}
            </Select>
          </div>
          <Card>
            <DataTable
              rows={visiblePackages}
              rowKey={(row) => `${row.model}-${row.intervalKm}`}
              onRowClick={(row) => setSelectedPackage(row)}
              columns={[
                { key: 'model', header: 'Dòng xe', render: (row) => <span className="font-bold text-ink">{row.model}</span> },
                {
                  key: 'interval',
                  header: 'Mốc bảo dưỡng',
                  render: (row) => <span className="font-semibold tabular-nums">{row.intervalKm.toLocaleString('vi-VN')} km</span>,
                },
                { key: 'months', header: 'Chu kỳ', render: (row) => <span className="tabular-nums">{row.months} tháng</span> },
                { key: 'hours', header: 'Giờ công', render: (row) => <span className="tabular-nums">{row.laborHours} giờ</span> },
                {
                  key: 'items',
                  header: 'Hạng mục',
                  render: (row) => <span className="text-[11.5px] text-muted">{row.items.length} hạng mục</span>,
                },
                {
                  key: 'price',
                  header: 'Giá gói',
                  align: 'right',
                  render: (row) => <span className="font-bold tabular-nums">{formatVND(row.price)}</span>,
                },
              ]}
            />
          </Card>
        </>
      )}

      <Drawer
        open={Boolean(selectedPackage)}
        onClose={() => setSelectedPackage(null)}
        title={selectedPackage ? `${selectedPackage.model} · ${selectedPackage.intervalKm.toLocaleString('vi-VN')} km` : ''}
        sub={selectedPackage ? `${selectedPackage.months} tháng · ${selectedPackage.laborHours} giờ công · ${formatVND(selectedPackage.price)}` : undefined}
        footer={
          selectedPackage ? (
            <Link to="/staff/service/appointments" className={buttonClass('primary', 'md', 'w-full justify-center')}>
              Đặt lịch theo gói này
            </Link>
          ) : null
        }
      >
        {selectedPackage ? (
          <div className="flex flex-col gap-2">
            <CardHead title="Hạng mục bảo dưỡng" sub="Gói chuẩn của hãng" />
            <div className="flex flex-col gap-1.5">
              {selectedPackage.items.map((item) => (
                <div key={item} className="rounded-lg border border-line px-3 py-2 text-[11.5px] text-ink-3">
                  {item}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState title="Chưa chọn gói" sub="Chọn một dòng trong bảng để xem hạng mục." />
        )}
      </Drawer>
    </div>
  );
}
