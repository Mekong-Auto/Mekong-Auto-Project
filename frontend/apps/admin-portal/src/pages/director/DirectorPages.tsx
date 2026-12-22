import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BadgeCheck,
  CarFront,
  Check,
  Download,
  Gauge,
  Package,
  Search,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { getRoleLabel, useAuth } from '@mekong/auth';

export function DirectorDashboardPage() {
  return <ExecutiveDashboard />;
}

export function DirectorSalesManagerPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-line bg-white p-6">
        <p className="text-[11px] font-bold tracking-[0.16em] text-brand-600 uppercase">SALES_MANAGER</p>
        <h1 className="mt-1 text-2xl font-extrabold text-ink">Quản lý Kinh doanh & Phê duyệt</h1>
        <p className="mt-2 text-sm text-muted">
          Giám sát Lead, phê duyệt chiết khấu vượt hạn mức và quản lý giữ VIN.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-line bg-white p-5">
          <ShieldCheck size={20} className="text-ink" />
          <p className="mt-3 text-sm font-bold text-ink">Phiên đăng nhập Quản trị</p>
          <p className="mt-1 text-xs text-muted">
            Tài khoản: <span className="font-mono text-ink">{user?.username}</span> ({getRoleLabel(user?.roles ?? [])})
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5">
          <BarChart3 size={20} className="text-ink" />
          <p className="mt-3 text-sm font-bold text-ink">Cổng quản trị tách biệt</p>
          <p className="mt-1 text-xs text-muted">
            Hoạt động độc lập với Staff Portal và Customer Portal qua API Gateway tập trung.
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5">
          <BadgeCheck size={20} className="text-ink" />
          <p className="mt-3 text-sm font-bold text-ink">Quyền hạn kích hoạt</p>
          <p className="mt-1 font-mono text-[11px] text-muted">{(user?.roles ?? []).join(', ')}</p>
        </div>
      </div>
    </div>
  );
}

type DashboardPeriod = 'Tháng' | 'Quý' | 'Năm';

const dashboardMonths = [
  { month: 'T1', sales: 31, service: 18, parts: 12 },
  { month: 'T2', sales: 38, service: 20, parts: 14 },
  { month: 'T3', sales: 34, service: 23, parts: 15 },
  { month: 'T4', sales: 45, service: 24, parts: 17 },
  { month: 'T5', sales: 40, service: 27, parts: 18 },
  { month: 'T6', sales: 52, service: 29, parts: 20 },
  { month: 'T7', sales: 47, service: 30, parts: 21 },
  { month: 'T8', sales: 58, service: 33, parts: 22 },
  { month: 'T9', sales: 54, service: 35, parts: 23 },
  { month: 'T10', sales: 65, service: 37, parts: 25 },
  { month: 'T11', sales: 61, service: 40, parts: 27 },
  { month: 'T12', sales: 74, service: 43, parts: 30 },
];

function ExecutiveDashboard() {
  const [period, setPeriod] = useState<DashboardPeriod>('Năm');
  const [selectedYear, setSelectedYear] = useState('2026');
  const stats = [
    { label: 'Doanh thu bán xe', value: '42,8 tỷ', change: '+12,8%', icon: CarFront, tone: 'blue' },
    { label: 'Doanh thu dịch vụ', value: '3,24 tỷ', change: '+8,2%', icon: Wrench, tone: 'violet' },
    { label: 'Doanh thu phụ tùng', value: '1,86 tỷ', change: '+5,6%', icon: Package, tone: 'amber' },
    { label: 'Số xe đã bán', value: '80 xe', change: '+6 xe', icon: Check, tone: 'green' },
    { label: 'Lượt xe vào xưởng', value: '486 lượt', change: '+9,4%', icon: Gauge, tone: 'cyan' },
    { label: 'Khách quay lại', value: '38,6%', change: '+2,1%', icon: Users, tone: 'rose' },
  ] as const;
  const alerts = [
    { title: 'Xe tồn kho lâu', detail: '6 xe tồn kho trên 60 ngày', severity: 'Cần theo dõi', tone: 'amber' },
    { title: 'Phụ tùng dưới mức tối thiểu', detail: '4 mã phụ tùng cần bổ sung', severity: 'Cảnh báo', tone: 'red' },
    { title: 'Hợp đồng chờ phê duyệt', detail: '3 hợp đồng đang chờ xử lý', severity: 'Chờ xử lý', tone: 'blue' },
    { title: 'Hồ sơ bảo hành chờ hãng', detail: '5 hồ sơ chưa có phản hồi', severity: 'Chờ hãng', tone: 'violet' },
    { title: 'Chiến dịch triệu hồi', detail: '2 xe cần liên hệ khách hàng', severity: 'Ưu tiên', tone: 'red' },
  ] as const;
  const chartData = period === 'Năm'
    ? dashboardMonths
    : period === 'Quý'
      ? [0, 1, 2, 3].map((quarter) => {
          const quarterMonths = dashboardMonths.slice(quarter * 3, quarter * 3 + 3);
          return {
            month: `Q${quarter + 1}`,
            sales: Math.round(quarterMonths.reduce((sum, item) => sum + item.sales, 0) / quarterMonths.length),
            service: Math.round(quarterMonths.reduce((sum, item) => sum + item.service, 0) / quarterMonths.length),
            parts: Math.round(quarterMonths.reduce((sum, item) => sum + item.parts, 0) / quarterMonths.length),
          };
        })
      : [
          { month: 'T1', sales: 55, service: 32, parts: 20 },
          { month: 'T2', sales: 62, service: 38, parts: 24 },
          { month: 'T3', sales: 48, service: 29, parts: 19 },
          { month: 'T4', sales: 74, service: 43, parts: 30 },
        ];
  const statIconClass = {
    blue: 'bg-blue-50 text-blue-600',
    violet: 'bg-violet-50 text-violet-600',
    amber: 'bg-amber-50 text-amber-600',
    green: 'bg-green-50 text-green-600',
    cyan: 'bg-cyan-50 text-cyan-600',
    rose: 'bg-rose-50 text-rose-600',
  };
  const alertToneClass = {
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    blue: 'bg-blue-50 text-blue-600',
    violet: 'bg-violet-50 text-violet-600',
  };
  const alertTextClass = {
    amber: 'text-amber-700',
    red: 'text-red-700',
    blue: 'text-blue-700',
    violet: 'text-violet-700',
  };

  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-brand-600 uppercase">
            <span className="size-2 rounded-full bg-emerald-500" /> Trung tâm điều hành
          </div>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Tổng quan đại lý</h1>
          <p className="mt-1 text-sm text-muted">Toàn cảnh hoạt động kinh doanh, dịch vụ và phụ tùng.</p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <label htmlFor="dashboard-year" className="sr-only">Chọn năm</label>
          <select
            id="dashboard-year"
            value={selectedYear}
            onChange={(event) => setSelectedYear(event.target.value)}
            className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-semibold text-ink outline-none focus:border-brand-600"
          >
            <option>2026</option>
            <option>2025</option>
            <option>2024</option>
          </select>
          <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-bold text-white hover:bg-ink-2">
            <Download size={15} /> <span className="hidden sm:inline">Xuất báo cáo</span>
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-800">
        <span><strong>Bản xem trước giao diện:</strong> các số liệu đang là dữ liệu mẫu, chưa kết nối API.</span>
        <span className="rounded-full bg-white px-2.5 py-1 font-bold">Cập nhật lúc 09:41</span>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <article key={stat.label} className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/40">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold leading-5 text-muted">{stat.label}</p>
                <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${statIconClass[stat.tone]}`}>
                  <Icon size={17} />
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-ink">{stat.value}</p>
              <p className="mt-2 flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                <ArrowUpRight size={14} /> {stat.change} <span className="font-medium text-muted">so với kỳ trước</span>
              </p>
            </article>
          );
        })}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,0.8fr)]">
        <article className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/40">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-ink">Doanh thu 3S</h2>
              <p className="mt-1 text-xs text-muted">So sánh doanh thu bán xe, dịch vụ và phụ tùng</p>
            </div>
            <div className="flex rounded-xl bg-mist p-1">
              {(['Tháng', 'Quý', 'Năm'] as const).map((item) => (
                <button
                  type="button"
                  key={item}
                  onClick={() => setPeriod(item)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${period === item ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[11px] font-semibold text-muted">
            <span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-blue-600" /> Bán xe</span>
            <span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-violet-500" /> Dịch vụ</span>
            <span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-amber-400" /> Phụ tùng</span>
            <span className="ml-auto text-xs font-bold text-ink">Tổng: 47,9 tỷ</span>
          </div>
          <div className="mt-5 grid h-56 items-end gap-2 border-b border-line px-1 sm:gap-3" style={{ gridTemplateColumns: `repeat(${chartData.length}, minmax(0, 1fr))` }}>
            {chartData.map((entry) => (
              <div key={entry.month} className="flex h-full flex-col items-center justify-end gap-2">
                <div className="flex h-[190px] w-full items-end justify-center gap-[2px] sm:gap-1" title={`${entry.month}: Bán xe ${entry.sales}, dịch vụ ${entry.service}, phụ tùng ${entry.parts} (triệu đồng)`}>
                  <div className="w-1/3 rounded-t-sm bg-blue-600" style={{ height: `${entry.sales * 2.2}px` }} />
                  <div className="w-1/3 rounded-t-sm bg-violet-500" style={{ height: `${entry.service * 2.2}px` }} />
                  <div className="w-1/3 rounded-t-sm bg-amber-400" style={{ height: `${entry.parts * 2.2}px` }} />
                </div>
                <span className="text-[9px] font-semibold text-muted sm:text-[10px]">{entry.month}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between text-[10px] text-muted">
            <span>Đơn vị: triệu đồng</span><span>{period} · {selectedYear}</span>
          </div>
        </article>

        <article className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/40">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-base font-extrabold text-ink">Tình hình hoạt động</h2>
              <p className="mt-1 text-xs text-muted">Chỉ số chính theo bộ phận</p>
            </div>
            <span className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">ĐANG HOẠT ĐỘNG</span>
          </div>
          <div className="mt-4 divide-y divide-line">
            <DepartmentSummary icon={CarFront} title="Kinh doanh" subtitle="80 xe đã bán · 320 Lead mới" value="25%" metric="Tỷ lệ chuyển đổi Lead" color="blue" />
            <DepartmentSummary icon={Wrench} title="Dịch vụ" subtitle="486 lượt xe · 132 lệnh sửa chữa" value="82%" metric="Công suất khoang" color="violet" />
            <DepartmentSummary icon={Package} title="Phụ tùng" subtitle="1.284 mã hàng đang quản lý" value="24 mã" metric="Sắp hết hàng" color="amber" />
          </div>
        </article>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/40">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-ink">Cảnh báo cần theo dõi</h2>
            <p className="mt-1 text-xs text-muted">Các việc cần chú ý trong hoạt động đại lý</p>
          </div>
          <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700">{alerts.length} cảnh báo</span>
        </div>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
          {alerts.map((alert) => (
            <div key={alert.title} className="flex gap-3 rounded-xl border border-line p-3">
              <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${alertToneClass[alert.tone]}`}>
                <AlertTriangle size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">{alert.title}</p>
                <p className="mt-1 text-[11px] leading-4 text-muted">{alert.detail}</p>
                <p className={`mt-2 text-[10px] font-bold ${alertTextClass[alert.tone]}`}>{alert.severity}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function DepartmentSummary({
  icon: Icon,
  title,
  subtitle,
  value,
  metric,
  color,
}: {
  icon: typeof CarFront;
  title: string;
  subtitle: string;
  value: string;
  metric: string;
  color: 'blue' | 'violet' | 'amber';
}) {
  const iconClass = {
    blue: 'bg-blue-50 text-blue-600',
    violet: 'bg-violet-50 text-violet-600',
    amber: 'bg-amber-50 text-amber-600',
  }[color];
  return (
    <div className="flex items-center gap-3 py-4">
      <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${iconClass}`}><Icon size={17} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">{title}</p>
        <p className="mt-0.5 truncate text-[11px] text-muted">{subtitle}</p>
      </div>
      <div className="text-right">
        <p className="text-sm font-extrabold text-ink">{value}</p>
        <p className="mt-0.5 text-[10px] text-muted">{metric}</p>
      </div>
    </div>
  );
}

export function AdminDirectorSectionPage({
  section,
}: {
  section: 'business' | 'service' | 'parts' | 'approvals' | 'reports';
}) {
  if (section === 'business') return <DirectorBusinessPage />;

  const sections = {
    business: {
      title: 'Quản lý kinh doanh',
      description: 'Theo dõi tổng quan kinh doanh, hợp đồng và tình trạng kho xe.',
      items: ['Tổng quan kinh doanh', 'Hợp đồng', 'Kho xe'],
    },
    service: {
      title: 'Quản lý dịch vụ',
      description: 'Giám sát hoạt động xưởng, lệnh sửa chữa, bảo hành và triệu hồi.',
      items: ['Tổng quan xưởng', 'Lệnh sửa chữa', 'Bảo hành và triệu hồi'],
    },
    parts: {
      title: 'Quản lý phụ tùng',
      description: 'Theo dõi tồn kho, nhập xuất và tình trạng đặt hàng phụ tùng.',
      items: ['Tổng quan kho', 'Nhập xuất', 'Đặt hàng'],
    },
    approvals: {
      title: 'Phê duyệt',
      description: 'Xử lý các yêu cầu đang chờ giám đốc đại lý phê duyệt.',
      items: ['Chờ phê duyệt', 'Đã xử lý', 'Chi tiết yêu cầu'],
    },
    reports: {
      title: 'Báo cáo',
      description: 'Xem và tổng hợp báo cáo kinh doanh, dịch vụ, phụ tùng và toàn đại lý.',
      items: ['Báo cáo kinh doanh', 'Báo cáo dịch vụ', 'Báo cáo phụ tùng', 'Báo cáo tổng hợp'],
    },
  }[section];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-line bg-white p-6">
        <p className="text-[11px] font-bold tracking-[0.16em] text-brand-600 uppercase">GENERAL_MANAGER</p>
        <h1 className="mt-1 text-2xl font-extrabold text-ink">{sections.title}</h1>
        <p className="mt-2 text-sm text-muted">{sections.description}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sections.items.map((item) => (
          <div key={item} className="rounded-2xl border border-line bg-white p-5">
            <p className="text-sm font-bold text-ink">{item}</p>
            <p className="mt-1 text-xs text-muted">Chức năng dành cho Giám đốc Đại lý</p>
          </div>
        ))}
      </div>
    </div>
  );
}

type SalesTab = 'overview' | 'contracts' | 'inventory';

const demoContracts = [
  { code: 'HD-2026-0184', date: '2026-12-18', customer: 'Nguyễn Minh Anh', model: 'Mekong X5 Premium', vin: 'VNMX5A2600184', staff: 'Trần Quốc Bảo', price: '1,245 tỷ', status: 'Đã bàn giao' },
  { code: 'HD-2026-0183', date: '2026-12-17', customer: 'Lê Hoàng Nam', model: 'Mekong S3 Luxury', vin: 'VNMS3B2600183', staff: 'Phạm Thùy Linh', price: '865 triệu', status: 'Chờ bàn giao' },
  { code: 'HD-2026-0182', date: '2026-12-15', customer: 'Trần Gia Hân', model: 'Mekong X7 Premium', vin: 'VNMX7C2600182', staff: 'Nguyễn Đức Huy', price: '1,568 tỷ', status: 'Đã bàn giao' },
  { code: 'HD-2026-0181', date: '2026-12-12', customer: 'Phạm Thành Đạt', model: 'Mekong E2 Plus', vin: 'VNME2A2600181', staff: 'Trần Quốc Bảo', price: '728 triệu', status: 'Chờ phê duyệt' },
  { code: 'HD-2026-0180', date: '2026-12-10', customer: 'Võ Ngọc Mai', model: 'Mekong S3 Standard', vin: 'VNMS3A2600180', staff: 'Phạm Thùy Linh', price: '695 triệu', status: 'Đã bàn giao' },
];

const demoVins = [
  { vin: 'VNMX5A2600211', model: 'Mekong X5 Premium', color: 'Trắng ngọc trai', status: 'Sẵn sàng bán', pdi: 'Đạt' },
  { vin: 'VNMS3B2600208', model: 'Mekong S3 Luxury', color: 'Đen ánh kim', status: 'Đang giữ VIN', pdi: 'Đạt' },
  { vin: 'VNMX7C2600202', model: 'Mekong X7 Premium', color: 'Xám bạc', status: 'Trưng bày', pdi: 'Đạt' },
  { vin: 'VNME2A2600197', model: 'Mekong E2 Plus', color: 'Xanh đại dương', status: 'Đang về', pdi: 'Chờ PDI' },
  { vin: 'VNMX5B2600192', model: 'Mekong X5 Luxury', color: 'Đỏ đô', status: 'Lái thử', pdi: 'Đạt' },
];

export function DirectorBusinessPage() {
  const [tab, setTab] = useState<SalesTab>('overview');
  const [contractMonth, setContractMonth] = useState('2026-12');
  const [contractStatus, setContractStatus] = useState('Tất cả trạng thái');
  const [staffFilter, setStaffFilter] = useState('Tất cả nhân viên');
  const [search, setSearch] = useState('');
  const [inventoryFilter, setInventoryFilter] = useState('Tất cả trạng thái');

  const contracts = demoContracts.filter((contract) =>
    (contractStatus === 'Tất cả trạng thái' || contract.status === contractStatus) &&
    (staffFilter === 'Tất cả nhân viên' || contract.staff === staffFilter) &&
    contract.date.startsWith(contractMonth) &&
    `${contract.code} ${contract.customer} ${contract.model} ${contract.vin}`.toLowerCase().includes(search.toLowerCase()),
  );
  const vins = demoVins.filter((vehicle) =>
    (inventoryFilter === 'Tất cả trạng thái' || vehicle.status === inventoryFilter) &&
    `${vehicle.vin} ${vehicle.model} ${vehicle.color}`.toLowerCase().includes(search.toLowerCase()),
  );
  const tabs: { id: SalesTab; label: string }[] = [
    { id: 'overview', label: 'Tổng quan kinh doanh' },
    { id: 'contracts', label: 'Hợp đồng bán xe' },
    { id: 'inventory', label: 'Kho xe & PDI' },
  ];

  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-brand-600 uppercase">Điều hành · Kinh doanh</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Quản lý kinh doanh</h1>
          <p className="mt-1 text-sm text-muted">Theo dõi kết quả bán xe, hợp đồng và tình trạng xe trong kho.</p>
        </div>
        <button type="button" className="inline-flex items-center gap-2 self-start rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-bold text-ink hover:bg-mist sm:self-auto">
          <Download size={15} /> Xuất báo cáo
        </button>
      </header>
      <div className="rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-800">
        <strong>Bản xem trước giao diện:</strong> danh sách và số liệu dưới đây là dữ liệu mẫu, chưa kết nối API.
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((item) => (
          <button
            type="button"
            key={item.id}
            onClick={() => { setTab(item.id); setSearch(''); }}
            className={`-mb-px shrink-0 border-b-2 px-4 py-3 text-sm font-bold transition ${tab === item.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && <SalesOverview />}
      {tab === 'contracts' && (
        <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm shadow-slate-200/40">
          <div className="flex flex-col gap-4 border-b border-line p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-extrabold text-ink">Hợp đồng bán xe</h2>
              <p className="mt-1 text-xs text-muted">{contracts.length} hợp đồng trong danh sách mẫu</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="relative">
                <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm mã, khách, VIN..." className="w-56 rounded-xl border border-line py-2.5 pr-3 pl-9 text-xs outline-none focus:border-brand-600" />
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
                <span className="text-[11px] font-semibold text-muted">Thời gian</span>
                <input aria-label="Lọc hợp đồng theo tháng" type="month" value={contractMonth} onChange={(event) => setContractMonth(event.target.value)} className="min-w-0 text-xs font-semibold text-ink outline-none" />
              </label>
              <select value={contractStatus} onChange={(event) => setContractStatus(event.target.value)} className="rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-semibold text-ink">
                <option>Tất cả trạng thái</option><option>Đã bàn giao</option><option>Chờ bàn giao</option><option>Chờ phê duyệt</option>
              </select>
              <select value={staffFilter} onChange={(event) => setStaffFilter(event.target.value)} className="rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-semibold text-ink">
                <option>Tất cả nhân viên</option><option>Trần Quốc Bảo</option><option>Phạm Thùy Linh</option><option>Nguyễn Đức Huy</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead className="bg-mist text-[10px] font-bold tracking-wide text-muted uppercase">
                <tr>{['Mã hợp đồng', 'Khách hàng', 'Dòng xe', 'VIN', 'Nhân viên Sale', 'Giá trị', 'Trạng thái'].map((head) => <th key={head} className="px-4 py-3">{head}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {contracts.map((contract) => <tr key={contract.code} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3.5 font-bold text-brand-600">{contract.code}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-ink">{contract.customer}</td>
                  <td className="px-4 py-3.5 text-ink">{contract.model}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] text-muted">{contract.vin}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-ink">{contract.staff}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-bold text-ink">{contract.price}</td>
                  <td className="px-4 py-3.5"><StatusPill value={contract.status} /></td>
                </tr>)}
                {contracts.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-sm text-muted">Không tìm thấy hợp đồng phù hợp bộ lọc.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[11px] text-muted">
            <span>Hiển thị {contracts.length} trên {demoContracts.length} hợp đồng mẫu</span>
            <span>Trang 1 / 1</span>
          </div>
        </section>
      )}
      {tab === 'inventory' && (
        <section className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <InventoryMetric label="Tổng xe tồn kho" value="126" note="Toàn bộ trạng thái kho" />
            <InventoryMetric label="Sẵn sàng bán" value="68" note="Đã hoàn tất PDI" />
            <InventoryMetric label="Đang giữ VIN" value="14" note="Đang chờ hoàn tất hợp đồng" />
            <InventoryMetric label="Xe trưng bày" value="12" note="Đang trưng bày tại showroom" />
            <InventoryMetric label="Xe lái thử" value="10" note="Đang phân bổ cho lái thử" />
            <InventoryMetric label="Đang về từ hãng" value="10" note="Đang vận chuyển về đại lý" />
            <InventoryMetric label="Chờ PDI / bàn giao" value="12" note="Cần hoàn tất kiểm tra hoặc giao xe" />
          </div>
          <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm shadow-slate-200/40">
            <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
              <div><h2 className="text-base font-extrabold text-ink">Danh sách xe & tình trạng PDI</h2><p className="mt-1 text-xs text-muted">{vins.length} xe hiển thị trong danh sách mẫu</p></div>
              <div className="flex flex-wrap gap-2">
                <label className="relative">
                  <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm VIN, dòng xe..." className="w-48 rounded-xl border border-line py-2.5 pr-3 pl-9 text-xs outline-none focus:border-brand-600" />
                </label>
                <select value={inventoryFilter} onChange={(event) => setInventoryFilter(event.target.value)} className="rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-semibold text-ink">
                  <option>Tất cả trạng thái</option><option>Sẵn sàng bán</option><option>Đang giữ VIN</option><option>Trưng bày</option><option>Đang về</option><option>Lái thử</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="bg-mist text-[10px] font-bold tracking-wide text-muted uppercase">
                  <tr>{['VIN', 'Dòng xe', 'Màu sắc', 'Trạng thái kho', 'Trạng thái PDI'].map((head) => <th key={head} className="px-4 py-3">{head}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {vins.map((vehicle) => <tr key={vehicle.vin} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono font-bold text-brand-600">{vehicle.vin}</td>
                    <td className="px-4 py-3.5 font-semibold text-ink">{vehicle.model}</td>
                    <td className="px-4 py-3.5 text-ink">{vehicle.color}</td>
                    <td className="px-4 py-3.5"><StatusPill value={vehicle.status} /></td>
                    <td className="px-4 py-3.5"><StatusPill value={vehicle.pdi} /></td>
                  </tr>)}
                  {vins.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-muted">Không tìm thấy xe phù hợp bộ lọc.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function SalesOverview() {
  const staffResults = [
    { name: 'Trần Quốc Bảo', sold: 24, target: 30, width: '80%' },
    { name: 'Phạm Thùy Linh', sold: 21, target: 25, width: '84%' },
    { name: 'Nguyễn Đức Huy', sold: 18, target: 25, width: '72%' },
    { name: 'Lê Thanh Tùng', sold: 17, target: 20, width: '85%' },
  ];
  const models = [
    { name: 'Mekong X5', count: 28, width: '82%' },
    { name: 'Mekong S3', count: 22, width: '66%' },
    { name: 'Mekong X7', count: 17, width: '50%' },
    { name: 'Mekong E2', count: 13, width: '38%' },
  ];
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SalesMetric label="Xe đã bán" value="80 xe" detail="+6 xe so với tháng trước" icon={CarFront} />
        <SalesMetric label="Lead mới" value="320" detail="+12,5% so với tháng trước" icon={Users} />
        <SalesMetric label="Tỷ lệ chuyển đổi" value="25%" detail="Mục tiêu tháng: 28%" icon={BarChart3} />
        <SalesMetric label="Doanh thu xe" value="42,8 tỷ" detail="+8,4% so với tháng trước" icon={ArrowUpRight} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <article className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/40">
          <div className="flex items-start justify-between"><div><h2 className="text-base font-extrabold text-ink">Doanh số theo nhân viên</h2><p className="mt-1 text-xs text-muted">Số xe bán trong tháng · mục tiêu cá nhân</p></div><span className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-[10px] font-bold text-blue-700">80 / 100 xe</span></div>
          <div className="mt-5 space-y-4">{staffResults.map((item) => <div key={item.name}>
            <div className="mb-1.5 flex justify-between text-xs"><span className="font-semibold text-ink">{item.name}</span><span className="font-bold text-ink">{item.sold} <span className="font-normal text-muted">/ {item.target}</span></span></div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: item.width }} /></div>
          </div>)}</div>
        </article>
        <article className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/40">
          <div className="flex items-start justify-between"><div><h2 className="text-base font-extrabold text-ink">Doanh số theo dòng xe</h2><p className="mt-1 text-xs text-muted">Cơ cấu xe đã bán trong tháng</p></div><span className="rounded-lg bg-violet-50 px-2.5 py-1.5 text-[10px] font-bold text-violet-700">4 dòng xe</span></div>
          <div className="mt-5 space-y-4">{models.map((item) => <div key={item.name}>
            <div className="mb-1.5 flex justify-between text-xs"><span className="font-semibold text-ink">{item.name}</span><span className="font-bold text-ink">{item.count} xe</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-500" style={{ width: item.width }} /></div>
          </div>)}</div>
        </article>
      </div>
      <article className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/40">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-base font-extrabold text-ink">Tiến độ mục tiêu tháng</h2><p className="mt-1 text-xs text-muted">Kết quả bán xe so với kế hoạch kinh doanh</p></div>
          <div className="text-right"><p className="text-2xl font-extrabold text-ink">80 <span className="text-sm font-semibold text-muted">/ 100 xe</span></p><p className="text-xs font-bold text-amber-600">Còn 20 xe để đạt mục tiêu</p></div>
        </div>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-4/5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-400" /></div>
        <div className="mt-2 flex justify-between text-[10px] text-muted"><span>0 xe</span><span>Đạt 80% kế hoạch</span><span>100 xe</span></div>
      </article>
    </div>
  );
}

function SalesMetric({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof CarFront }) {
  return (
    <article className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/40">
      <div className="flex items-center justify-between"><p className="text-xs font-semibold text-muted">{label}</p><span className="grid size-9 place-items-center rounded-xl bg-blue-50 text-blue-600"><Icon size={17} /></span></div>
      <p className="mt-3 text-2xl font-extrabold text-ink">{value}</p>
      <p className="mt-2 text-[11px] font-semibold text-emerald-600">{detail}</p>
    </article>
  );
}

function InventoryMetric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <article className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/40">
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className="mt-2 text-2xl font-extrabold text-ink">{value} <span className="text-sm font-semibold text-muted">xe</span></p>
      <p className="mt-1 text-[11px] text-muted">{note}</p>
    </article>
  );
}

function StatusPill({ value }: { value: string }) {
  const tone = value === 'Đã bàn giao' || value === 'Sẵn sàng bán' || value === 'Đạt'
    ? 'bg-emerald-50 text-emerald-700'
    : value === 'Chờ phê duyệt' || value === 'Chờ PDI' || value === 'Đang về'
      ? 'bg-amber-50 text-amber-700'
      : value === 'Chờ bàn giao' || value === 'Đang giữ VIN'
        ? 'bg-blue-50 text-blue-700'
        : 'bg-slate-100 text-slate-700';
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${tone}`}>{value}</span>;
}
