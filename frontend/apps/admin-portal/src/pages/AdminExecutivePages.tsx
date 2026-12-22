import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  BarChart3,
  CarFront,
  ClipboardList,
  Package,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';

const money = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

const revenueByMonth = [
  { month: 'T1', sales: 3.2, service: 0.62, parts: 0.35 },
  { month: 'T2', sales: 2.8, service: 0.58, parts: 0.31 },
  { month: 'T3', sales: 3.7, service: 0.71, parts: 0.42 },
  { month: 'T4', sales: 3.4, service: 0.68, parts: 0.39 },
  { month: 'T5', sales: 4.1, service: 0.76, parts: 0.45 },
  { month: 'T6', sales: 3.6, service: 0.73, parts: 0.43 },
  { month: 'T7', sales: 4.4, service: 0.82, parts: 0.48 },
  { month: 'T8', sales: 3.9, service: 0.79, parts: 0.46 },
  { month: 'T9', sales: 4.3, service: 0.85, parts: 0.51 },
  { month: 'T10', sales: 4.7, service: 0.91, parts: 0.55 },
  { month: 'T11', sales: 4.5, service: 0.88, parts: 0.53 },
  { month: 'T12', sales: 4.8, service: 0.96, parts: 0.58 },
];

type RevenuePeriod = 'month' | 'quarter' | 'year';

const periodLabels: Record<RevenuePeriod, string> = {
  month: 'Tháng',
  quarter: 'Quý',
  year: 'Năm',
};

function formatBillions(value: number) {
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`;
}

function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="text-[11px] font-bold tracking-[0.16em] text-brand-600 uppercase">{eyebrow}</p>
        <h1 className="mt-1 text-2xl font-extrabold text-ink">{title}</h1>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-800">
        <span className="size-1.5 rounded-full bg-amber-500" />
        Dữ liệu minh họa · Chưa kết nối dữ liệu thật
      </span>
    </div>
  );
}

function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  trend,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Wallet;
  tone: 'blue' | 'green' | 'violet' | 'amber' | 'cyan' | 'rose';
  trend?: string;
}) {
  const toneClasses = {
    blue: 'bg-blue-50 text-blue-700',
    green: 'bg-emerald-50 text-emerald-700',
    violet: 'bg-violet-50 text-violet-700',
    amber: 'bg-amber-50 text-amber-700',
    cyan: 'bg-cyan-50 text-cyan-700',
    rose: 'bg-rose-50 text-rose-700',
  };

  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-900/[0.02]">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-muted">{label}</p>
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${toneClasses[tone]}`}>
          <Icon size={17} />
        </span>
      </div>
      <p className="mt-3 text-[22px] leading-none font-extrabold tracking-tight text-ink">{value}</p>
      <p className="mt-2 flex items-center gap-1 text-[11px] text-muted">
        {trend && <ArrowUpRight size={13} className="text-emerald-600" />}
        {trend && <span className="font-bold text-emerald-700">{trend}</span>}
        {detail}
      </p>
    </div>
  );
}

function Panel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-900/[0.02] ${className}`}>{children}</section>;
}

function PanelHeading({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="mb-5">
      <h2 className="text-sm font-extrabold text-ink">{title}</h2>
      {detail && <p className="mt-1 text-xs text-muted">{detail}</p>}
    </div>
  );
}

export function AdminExecutiveDashboard() {
  const [period, setPeriod] = useState<RevenuePeriod>('year');
  const chartData = useMemo(() => {
    if (period === 'month') return revenueByMonth.slice(-6);
    if (period === 'quarter') {
      return [0, 1, 2, 3].map((quarter) => {
        const months = revenueByMonth.slice(quarter * 3, quarter * 3 + 3);
        return {
          month: `Q${quarter + 1}`,
          sales: months.reduce((sum, item) => sum + item.sales, 0),
          service: months.reduce((sum, item) => sum + item.service, 0),
          parts: months.reduce((sum, item) => sum + item.parts, 0),
        };
      });
    }
    return revenueByMonth;
  }, [period]);
  const maxRevenue = Math.max(...chartData.map((item) => item.sales + item.service + item.parts));

  return (
    <div className="space-y-6">
      <PageHeading
        eyebrow="ĐIỀU HÀNH ĐẠI LÝ"
        title="Tổng quan"
        description="Theo dõi nhanh hiệu quả kinh doanh, dịch vụ và phụ tùng toàn đại lý."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Doanh thu bán xe" value="42,8 tỷ" detail="so với kỳ trước" trend="+12,4%" icon={CarFront} tone="blue" />
        <StatCard label="Doanh thu dịch vụ" value="8,9 tỷ" detail="so với kỳ trước" trend="+8,2%" icon={Wrench} tone="violet" />
        <StatCard label="Doanh thu phụ tùng" value="5,1 tỷ" detail="so với kỳ trước" trend="+6,8%" icon={Package} tone="amber" />
        <StatCard label="Số xe đã bán" value="80 xe" detail="hợp đồng hợp lệ trong kỳ" icon={ClipboardList} tone="green" />
        <StatCard label="Lượt xe vào xưởng" value="1.248 lượt" detail="tiếp nhận trong kỳ" icon={Wrench} tone="cyan" />
        <StatCard label="Tỷ lệ khách quay lại" value="64%" detail="khách mua xe quay lại xưởng" trend="+2,1%" icon={Users} tone="rose" />
      </div>

      <Panel>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <h2 className="text-sm font-extrabold text-ink">Doanh thu 3S</h2>
            <p className="mt-1 text-xs text-muted">So sánh doanh thu bán xe, dịch vụ và phụ tùng · tỷ VND</p>
          </div>
          <div className="inline-flex w-fit rounded-xl bg-slate-100 p-1" aria-label="Chọn kỳ biểu đồ">
            {(['month', 'quarter', 'year'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setPeriod(value)}
                aria-pressed={period === value}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  period === value ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                {periodLabels[value]}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
          {[
            ['Doanh thu xe', 'bg-blue-600'],
            ['Dịch vụ', 'bg-violet-500'],
            ['Phụ tùng', 'bg-amber-400'],
          ].map(([label, color]) => (
            <span key={label} className="inline-flex items-center gap-2 text-[11px] font-semibold text-muted">
              <span className={`size-2.5 rounded-sm ${color}`} /> {label}
            </span>
          ))}
        </div>
        <div className="mt-5 grid h-56 grid-cols-6 items-end gap-2 border-b border-slate-100 pb-2 sm:grid-cols-12 sm:gap-3">
          {chartData.map((item) => {
            const total = item.sales + item.service + item.parts;
            return (
              <div key={item.month} className="flex h-full min-w-0 flex-col items-center justify-end gap-2">
                <span className="hidden text-[9px] font-semibold text-muted sm:block">{formatBillions(total)}</span>
                <div
                  className="flex w-full max-w-8 flex-col justify-end overflow-hidden rounded-t-md"
                  style={{ height: `${Math.max((total / maxRevenue) * 100, 8)}%` }}
                  title={`${item.month}: Xe ${formatBillions(item.sales)}, dịch vụ ${formatBillions(item.service)}, phụ tùng ${formatBillions(item.parts)}`}
                >
                  <div className="bg-amber-400" style={{ height: `${(item.parts / total) * 100}%` }} />
                  <div className="bg-violet-500" style={{ height: `${(item.service / total) * 100}%` }} />
                  <div className="bg-blue-600" style={{ height: `${(item.sales / total) * 100}%` }} />
                </div>
                <span className="text-[10px] font-semibold text-muted">{item.month}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[10px] text-muted">
          {period === 'month' ? '6 tháng gần nhất' : period === 'quarter' ? 'Tổng doanh thu theo quý' : '12 tháng năm 2026'}
        </p>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Panel>
          <PanelHeading title="Tình hình hoạt động" detail="Chỉ số tổng hợp của ba bộ phận" />
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
              <div className="flex items-center gap-2 text-blue-700"><CarFront size={16} /><p className="text-xs font-extrabold">Kinh doanh</p></div>
              <p className="mt-4 text-xl font-extrabold text-ink">80 xe</p>
              <p className="mt-1 text-[11px] text-muted">Chuyển đổi Lead <strong className="text-ink">25%</strong></p>
              <div className="mt-3 h-1.5 rounded-full bg-blue-100"><div className="h-full w-3/4 rounded-full bg-blue-600" /></div>
              <p className="mt-1.5 text-[10px] text-muted">75% mục tiêu tháng</p>
            </div>
            <div className="rounded-xl border border-violet-100 bg-violet-50/60 p-4">
              <div className="flex items-center gap-2 text-violet-700"><Wrench size={16} /><p className="text-xs font-extrabold">Dịch vụ</p></div>
              <p className="mt-4 text-xl font-extrabold text-ink">186 lệnh</p>
              <p className="mt-1 text-[11px] text-muted">Công suất khoang <strong className="text-ink">82%</strong></p>
              <div className="mt-3 h-1.5 rounded-full bg-violet-100"><div className="h-full w-[82%] rounded-full bg-violet-500" /></div>
              <p className="mt-1.5 text-[10px] text-muted">Đang xử lý trong tháng</p>
            </div>
            <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-4">
              <div className="flex items-center gap-2 text-amber-700"><Package size={16} /><p className="text-xs font-extrabold">Phụ tùng</p></div>
              <p className="mt-4 text-xl font-extrabold text-ink">1.284 mã</p>
              <p className="mt-1 text-[11px] text-muted">Dưới tồn tối thiểu <strong className="text-amber-800">12 mã</strong></p>
              <div className="mt-3 h-1.5 rounded-full bg-amber-100"><div className="h-full w-[68%] rounded-full bg-amber-400" /></div>
              <p className="mt-1.5 text-[10px] text-muted">Mức sẵn có của kho</p>
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeading title="Cảnh báo cần lưu ý" detail="Các việc cần theo dõi tại đại lý" />
          <ul className="space-y-3">
            {[
              { title: 'Xe tồn kho lâu', detail: '3 xe tồn kho trên 60 ngày', icon: CarFront, tone: 'text-amber-700 bg-amber-50' },
              { title: 'Phụ tùng dưới mức tối thiểu', detail: '12 mã phụ tùng cần bổ sung', icon: Package, tone: 'text-rose-700 bg-rose-50' },
              { title: 'Hợp đồng chờ phê duyệt', detail: '4 yêu cầu đang chờ xử lý', icon: BadgeCheck, tone: 'text-blue-700 bg-blue-50' },
              { title: 'Bảo hành & triệu hồi', detail: '2 hồ sơ bảo hành · 1 chiến dịch', icon: AlertTriangle, tone: 'text-violet-700 bg-violet-50' },
            ].map(({ title, detail, icon: Icon, tone }) => (
              <li key={title} className="flex items-center gap-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={16} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-ink">{title}</span>
                  <span className="mt-0.5 block text-[11px] text-muted">{detail}</span>
                </span>
                <ArrowUpRight size={14} className="shrink-0 text-muted" />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

type ContractStatus = 'Đã ký' | 'Chờ phê duyệt' | 'Đang xử lý';

const contracts: Array<{
  code: string;
  date: string;
  customer: string;
  model: string;
  vin: string;
  staff: string;
  amount: number;
  status: ContractStatus;
}> = [
  { code: 'HD-2026-0842', date: '2026-12-18', customer: 'Nguyễn Minh Anh', model: 'Mekong X7 Premium', vin: 'MKX7P6A01284', staff: 'Trần Quốc Bảo', amount: 1280000000, status: 'Đã ký' },
  { code: 'HD-2026-0841', date: '2026-12-17', customer: 'Lê Hoàng Nam', model: 'Mekong S5 Luxury', vin: 'MKS5L6B00916', staff: 'Phạm Thu Hà', amount: 865000000, status: 'Chờ phê duyệt' },
  { code: 'HD-2026-0840', date: '2026-12-15', customer: 'Trần Ngọc Mai', model: 'Mekong X7 Premium', vin: 'MKX7P6A01276', staff: 'Trần Quốc Bảo', amount: 1260000000, status: 'Đang xử lý' },
  { code: 'HD-2026-0839', date: '2026-12-12', customer: 'Phan Đức Long', model: 'Mekong E3', vin: 'MKE3E6C00418', staff: 'Nguyễn Hải Yến', amount: 718000000, status: 'Đã ký' },
  { code: 'HD-2026-0838', date: '2026-12-08', customer: 'Võ Thanh Tùng', model: 'Mekong S5 Luxury', vin: 'MKS5L6B00902', staff: 'Phạm Thu Hà', amount: 872000000, status: 'Đã ký' },
];

const vehicles = [
  { vin: 'MKX7P6A01284', model: 'Mekong X7 Premium', color: 'Trắng ngọc trai', status: 'Sẵn sàng bán', tone: 'bg-emerald-50 text-emerald-700' },
  { vin: 'MKS5L6B00916', model: 'Mekong S5 Luxury', color: 'Đen ánh kim', status: 'Đang giữ VIN', tone: 'bg-blue-50 text-blue-700' },
  { vin: 'MKE3E6C00418', model: 'Mekong E3', color: 'Xanh đại dương', status: 'Chờ PDI', tone: 'bg-amber-50 text-amber-700' },
  { vin: 'MKX7P6A01276', model: 'Mekong X7 Premium', color: 'Bạc ánh kim', status: 'Trưng bày', tone: 'bg-violet-50 text-violet-700' },
  { vin: 'MKS5L6B00902', model: 'Mekong S5 Luxury', color: 'Đỏ đô', status: 'Đang về từ hãng', tone: 'bg-slate-100 text-slate-700' },
  { vin: 'MKE3E6C00412', model: 'Mekong E3', color: 'Trắng ngọc trai', status: 'Lái thử', tone: 'bg-cyan-50 text-cyan-700' },
  { vin: 'MKX7P6A01265', model: 'Mekong X7 Premium', color: 'Xám titan', status: 'Chờ bàn giao', tone: 'bg-orange-50 text-orange-700' },
];

type BusinessTab = 'overview' | 'contracts' | 'inventory';

function FilterSelect({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label className="flex flex-col gap-1 text-[10px] font-bold text-muted">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="h-9 min-w-32 rounded-lg border border-line bg-white px-2.5 text-xs font-semibold text-ink outline-none focus:border-blue-400">
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
}

function BusinessOverview() {
  const staffResults = [
    { name: 'Trần Quốc Bảo', count: 24, target: 30, color: 'bg-blue-600' },
    { name: 'Phạm Thu Hà', count: 19, target: 25, color: 'bg-violet-500' },
    { name: 'Nguyễn Hải Yến', count: 16, target: 20, color: 'bg-cyan-500' },
    { name: 'Lê Thành Đạt', count: 12, target: 20, color: 'bg-amber-400' },
  ];
  const modelResults = [
    { name: 'Mekong X7', count: 32, percent: 40, color: 'bg-blue-600' },
    { name: 'Mekong S5', count: 26, percent: 32.5, color: 'bg-violet-500' },
    { name: 'Mekong E3', count: 14, percent: 17.5, color: 'bg-cyan-500' },
    { name: 'Dòng xe khác', count: 8, percent: 10, color: 'bg-amber-400' },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Xe đã bán" value="80 xe" detail="trên mục tiêu 100 xe" trend="+9,5%" icon={CarFront} tone="blue" />
        <StatCard label="Lead mới" value="320" detail="khách hàng tiềm năng" trend="+14%" icon={Users} tone="violet" />
        <StatCard label="Tỷ lệ chuyển đổi" value="25%" detail="mục tiêu tháng 28%" icon={BarChart3} tone="green" />
        <StatCard label="Doanh thu xe" value="42,8 tỷ" detail="so với tháng trước" trend="+12,4%" icon={Wallet} tone="amber" />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel>
          <PanelHeading title="Doanh số theo nhân viên" detail="Số xe bán được so với mục tiêu tháng" />
          <div className="space-y-4">
            {staffResults.map((item) => (
              <div key={item.name}>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="font-semibold text-ink">{item.name}</span>
                  <span className="text-muted"><strong className="text-ink">{item.count}</strong> / {item.target} xe</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${item.color}`} style={{ width: `${(item.count / item.target) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel>
          <PanelHeading title="Doanh số theo dòng xe" detail="Tỷ trọng trong tổng số 80 xe đã bán" />
          <div className="space-y-4">
            {modelResults.map((item) => (
              <div key={item.name}>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="font-semibold text-ink">{item.name}</span>
                  <span className="text-muted"><strong className="text-ink">{item.count} xe</strong> · {item.percent}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${item.color}`} style={{ width: `${item.percent * 2.5}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-extrabold text-ink">Tiến độ mục tiêu tháng</h2>
            <p className="mt-1 text-xs text-muted">Kết quả bán xe so với chỉ tiêu kinh doanh</p>
          </div>
          <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">Tháng 12, 2026</span>
        </div>
        <div className="mt-5 flex items-end justify-between gap-4">
          <div><p className="text-3xl font-extrabold text-ink">80 <span className="text-base font-semibold text-muted">/ 100 xe</span></p><p className="mt-1 text-xs text-muted">Còn 20 xe để hoàn thành mục tiêu</p></div>
          <p className="text-2xl font-extrabold text-blue-700">80%</p>
        </div>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-4/5 rounded-full bg-blue-600" /></div>
      </Panel>
    </div>
  );
}

function ContractsTable() {
  const [status, setStatus] = useState('Tất cả trạng thái');
  const [staff, setStaff] = useState('Tất cả nhân viên');
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('2026-12-01');
  const [toDate, setToDate] = useState('2026-12-31');
  const filteredContracts = contracts.filter((contract) =>
    (status === 'Tất cả trạng thái' || contract.status === status)
    && (staff === 'Tất cả nhân viên' || contract.staff === staff)
    && (!fromDate || contract.date >= fromDate)
    && (!toDate || contract.date <= toDate)
    && `${contract.code} ${contract.customer} ${contract.vin}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <Panel className="p-0">
      <div className="flex flex-col gap-4 border-b border-line p-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-ink">Hợp đồng bán xe</h2>
          <p className="mt-1 text-xs text-muted">Danh sách hợp đồng và trạng thái xử lý</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[10px] font-bold text-muted">
            Tìm hợp đồng
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mã, khách hàng, VIN" className="h-9 w-48 rounded-lg border border-line px-2.5 text-xs font-medium text-ink outline-none focus:border-blue-400" />
          </label>
          <FilterSelect label="Trạng thái" value={status} onChange={setStatus} options={['Tất cả trạng thái', 'Đã ký', 'Chờ phê duyệt', 'Đang xử lý']} />
          <FilterSelect label="Nhân viên Sale" value={staff} onChange={setStaff} options={['Tất cả nhân viên', 'Trần Quốc Bảo', 'Phạm Thu Hà', 'Nguyễn Hải Yến']} />
          <label className="flex flex-col gap-1 text-[10px] font-bold text-muted">
            Từ ngày
            <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setFromDate(event.target.value)} className="h-9 rounded-lg border border-line px-2 text-xs font-medium text-ink outline-none focus:border-blue-400" />
          </label>
          <label className="flex flex-col gap-1 text-[10px] font-bold text-muted">
            Đến ngày
            <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setToDate(event.target.value)} className="h-9 rounded-lg border border-line px-2 text-xs font-medium text-ink outline-none focus:border-blue-400" />
          </label>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead className="bg-slate-50 text-[10px] font-bold tracking-wide text-muted uppercase">
            <tr>{['Mã hợp đồng', 'Khách hàng', 'Dòng xe', 'VIN', 'Nhân viên Sale', 'Giá trị', 'Trạng thái'].map((heading) => <th key={heading} className="px-4 py-3">{heading}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredContracts.map((contract) => {
              const statusTone = contract.status === 'Đã ký' ? 'bg-emerald-50 text-emerald-700' : contract.status === 'Chờ phê duyệt' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700';
              return (
                <tr key={contract.code} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3.5 font-bold text-blue-700">{contract.code}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-ink">{contract.customer}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{contract.model}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[10px] text-slate-600">{contract.vin}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{contract.staff}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-ink">{money.format(contract.amount)}</td>
                  <td className="whitespace-nowrap px-4 py-3.5"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${statusTone}`}>{contract.status}</span></td>
                </tr>
              );
            })}
            {filteredContracts.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-muted">Không tìm thấy hợp đồng phù hợp.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="border-t border-line px-5 py-3 text-[11px] text-muted">Hiển thị {filteredContracts.length} / {contracts.length} hợp đồng minh họa</div>
    </Panel>
  );
}

function VehicleInventory() {
  const [filter, setFilter] = useState('Tất cả trạng thái');
  const filteredVehicles = filter === 'Tất cả trạng thái' ? vehicles : vehicles.filter((vehicle) => vehicle.status === filter);
  const stats = [
    ['Tổng xe tồn kho', '126', 'bg-slate-100 text-slate-700'],
    ['Sẵn sàng bán', '68', 'bg-emerald-50 text-emerald-700'],
    ['Đang giữ VIN', '14', 'bg-blue-50 text-blue-700'],
    ['Trưng bày', '12', 'bg-violet-50 text-violet-700'],
    ['Lái thử', '8', 'bg-cyan-50 text-cyan-700'],
    ['Đang về từ hãng', '16', 'bg-slate-100 text-slate-700'],
    ['Chờ PDI / bàn giao', '8', 'bg-amber-50 text-amber-700'],
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(([label, value, tone]) => (
          <div key={label} className="flex items-center justify-between rounded-xl border border-line bg-white p-4">
            <p className="text-xs font-semibold text-muted">{label}</p>
            <span className={`rounded-lg px-2.5 py-1.5 text-lg font-extrabold ${tone}`}>{value}</span>
          </div>
        ))}
      </div>
      <Panel className="p-0">
        <div className="flex flex-col justify-between gap-3 border-b border-line p-5 sm:flex-row sm:items-end">
          <div><h2 className="text-sm font-extrabold text-ink">Danh sách xe & trạng thái PDI</h2><p className="mt-1 text-xs text-muted">Theo dõi VIN, vị trí xe và trạng thái sẵn sàng</p></div>
          <FilterSelect label="Lọc trạng thái" value={filter} onChange={setFilter} options={['Tất cả trạng thái', 'Sẵn sàng bán', 'Đang giữ VIN', 'Chờ PDI', 'Chờ bàn giao', 'Trưng bày', 'Đang về từ hãng', 'Lái thử']} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-bold tracking-wide text-muted uppercase">
              <tr>{['VIN', 'Dòng xe', 'Màu sắc', 'Trạng thái kho / PDI'].map((heading) => <th key={heading} className="px-5 py-3">{heading}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVehicles.map((vehicle) => (
                <tr key={vehicle.vin} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-5 py-3.5 font-mono font-semibold text-ink">{vehicle.vin}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-ink">{vehicle.model}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{vehicle.color}</td>
                  <td className="whitespace-nowrap px-5 py-3.5"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${vehicle.tone}`}>{vehicle.status}</span></td>
                </tr>
              ))}
              {filteredVehicles.length === 0 && <tr><td colSpan={4} className="px-5 py-10 text-center text-muted">Không có xe ở trạng thái này.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line px-5 py-3 text-[11px] text-muted">Hiển thị {filteredVehicles.length} xe mẫu</div>
      </Panel>
    </div>
  );
}

export function AdminBusinessPage() {
  const [activeTab, setActiveTab] = useState<BusinessTab>('overview');
  const tabs: Array<{ id: BusinessTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'overview', label: 'Tổng quan kinh doanh', icon: BarChart3 },
    { id: 'contracts', label: 'Hợp đồng bán xe', icon: ClipboardList },
    { id: 'inventory', label: 'Kho xe & PDI', icon: CarFront },
  ];

  return (
    <div className="space-y-6">
      <PageHeading
        eyebrow="ĐIỀU HÀNH ĐẠI LÝ"
        title="Quản lý kinh doanh"
        description="Theo dõi kết quả bán xe, hợp đồng và tình trạng kho xe toàn đại lý."
      />
      <div className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            aria-current={activeTab === id ? 'page' : undefined}
            className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition ${
              activeTab === id ? 'border-blue-600 text-blue-700' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            <Icon size={15} />{label}
          </button>
        ))}
      </div>
      {activeTab === 'overview' && <BusinessOverview />}
      {activeTab === 'contracts' && <ContractsTable />}
      {activeTab === 'inventory' && <VehicleInventory />}
    </div>
  );
}
