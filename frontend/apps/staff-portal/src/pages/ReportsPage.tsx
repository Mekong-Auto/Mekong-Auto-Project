import { BarChart3, CarFront, Percent, Wrench } from 'lucide-react';
import { Card, CardHead, PageHeader, Progress, StatCard } from '@mekong/ui';
import { formatCompact } from '@mekong/ui';

const MONTHS = ['T12', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11'];
const VEHICLE = [38, 44, 36, 52, 58, 49, 62, 70, 66, 74, 81, 88];
const SERVICE = [22, 24, 20, 26, 31, 28, 34, 36, 33, 38, 41, 46];

const MODELS = [
  { name: 'Toyota Camry', sold: 38, share: 92 },
  { name: 'Toyota Corolla Cross', sold: 31, share: 76 },
  { name: 'Toyota Hilux', sold: 19, share: 46 },
];

export function ReportsPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Điều hành · 3S"
        title="Báo cáo tháng 11/2026"
        sub="Số liệu minh hoạ cho màn hình mẫu — sẽ nối API báo cáo khi backend sẵn sàng."
        actions={<span className="rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-muted ring-1 ring-line">Toàn chi nhánh</span>}
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Doanh thu xe" value="42,8 tỷ" delta={{ value: '12,4%' }} hint="so với tháng 10" icon={<CarFront size={15} />} tone="brand" />
        <StatCard label="Doanh thu dịch vụ" value="3,12 tỷ" delta={{ value: '8,1%' }} hint="612 job card" icon={<Wrench size={15} />} tone="success" />
        <StatCard label="Lấp đầy khoang" value="78%" delta={{ value: '4,2 điểm' }} hint="tuần này" icon={<Percent size={15} />} tone="warn" />
        <StatCard label="Tỷ lệ quay lại" value="64%" delta={{ value: '2,1%' }} hint="khách mua xe quay lại xưởng" icon={<BarChart3 size={15} />} tone="neutral" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHead title="Doanh thu 12 tháng" sub="Xe · Dịch vụ + phụ tùng (tỷ đồng)" action={<span className="text-[11px] text-muted">T11/2026</span>} />
          <div className="flex h-56 items-end gap-2 px-4 pt-4 pb-2">
            {MONTHS.map((month, index) => (
              <div key={month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div className="flex h-full w-full items-end gap-0.5">
                  <div className="flex-1 rounded-t bg-mist-2" style={{ height: `${VEHICLE[index]}%` }} title={`Xe ${VEHICLE[index]}`} />
                  <div className="flex-1 rounded-t bg-brand-600" style={{ height: `${SERVICE[index]}%` }} title={`Dịch vụ ${SERVICE[index]}`} />
                </div>
                <span className="text-[9.5px] text-muted">{month}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-4 border-t border-line px-4 py-2.5 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <i className="size-2 rounded-sm bg-mist-2" /> Xe
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="size-2 rounded-sm bg-brand-600" /> Dịch vụ + phụ tùng
            </span>
          </div>
        </Card>

        <Card>
          <CardHead title="Top dòng xe" sub="Theo số xe bán trong tháng" />
          <div className="flex flex-col gap-4 px-4 py-4">
            {MODELS.map((model) => (
              <div key={model.name}>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-bold text-ink">{model.name}</span>
                  <span className="text-muted">{model.sold} xe</span>
                </div>
                <div className="mt-1.5">
                  <Progress value={model.share} />
                </div>
              </div>
            ))}
            <div className="mt-2 border-t border-line pt-3 text-[11px] text-muted">
              Tổng doanh thu 3 dòng xe: <span className="font-bold text-ink">{formatCompact(42_800_000_000)}</span>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHead title="Cơ cấu doanh thu dịch vụ" sub="Theo nhóm hạng mục" />
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Bảo dưỡng định kỳ', value: 46, tone: 'brand' as const },
            { label: 'Sửa chữa chung', value: 28, tone: 'success' as const },
            { label: 'Bảo hành & triệu hồi', value: 18, tone: 'warn' as const },
            { label: 'Phụ tùng bán quầy', value: 8, tone: 'brand' as const },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-line p-3">
              <p className="text-[11px] font-bold text-muted">{item.label}</p>
              <p className="mt-1 text-[20px] font-extrabold text-ink">{item.value}%</p>
              <div className="mt-2">
                <Progress value={item.value} tone={item.tone} />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
