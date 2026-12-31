import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, Printer, RefreshCw } from 'lucide-react';
import { cn } from '../lib/cn';
import { describeApiError } from '../lib/api-error';
import { formatDate, formatVND } from '../lib/format';
import {
  listServicePriceOperations,
  listServicePricePackages,
  type ServicePriceOperation,
} from '../services/service-prices';
import { Badge } from '../components/ui/Badge';
import { buttonStyles } from '../components/ui/Button';
import { Container, Eyebrow } from '../components/ui/Section';

const MODELS = [
  { code: 'COROLLA-CROSS', label: 'Corolla Cross' },
  { code: 'COROLLA-ALTIS', label: 'Corolla Altis' },
  { code: 'CAMRY', label: 'Camry' },
  { code: 'VIOS', label: 'Vios' },
  { code: 'FORTUNER', label: 'Fortuner' },
  { code: 'INNOVA-CROSS', label: 'Innova Cross' },
  { code: 'VELOZ-CROSS', label: 'Veloz Cross' },
  { code: 'HILUX', label: 'Hilux' },
] as const;

const CATEGORY_ORDER = [
  'ENGINE',
  'BRAKE',
  'CHASSIS',
  'STEERING',
  'DRIVETRAIN',
  'TRANSMISSION',
  'HVAC',
  'ELECTRICAL',
  'DIAGNOSTIC',
];
const CATEGORY_LABELS: Record<string, string> = {
  ENGINE: 'Động cơ & bảo dưỡng',
  BRAKE: 'Hệ thống phanh',
  CHASSIS: 'Gầm & khung xe',
  STEERING: 'Hệ thống lái',
  DRIVETRAIN: 'Hệ truyền động',
  TRANSMISSION: 'Hộp số',
  HVAC: 'Điều hòa & thông gió',
  ELECTRICAL: 'Điện & điện tử',
  DIAGNOSTIC: 'Kiểm tra & chẩn đoán',
};

function hoursLabel(value: number): string {
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} giờ`;
}

function parseRecommendedItems(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function groupByCategory(operations: ServicePriceOperation[]) {
  const groups = new Map<string, ServicePriceOperation[]>();
  for (const operation of operations) {
    const categoryKey = operation.category.trim().toUpperCase();
    const list = groups.get(categoryKey) ?? [];
    list.push(operation);
    groups.set(categoryKey, list);
  }
  const rank = (category: string) => {
    const index = CATEGORY_ORDER.indexOf(category);
    return index === -1 ? CATEGORY_ORDER.length : index;
  };
  return [...groups.entries()].sort(
    ([a], [b]) => rank(a) - rank(b) || a.localeCompare(b),
  );
}

export function ServicePricePage() {
  const [model, setModel] = useState<(typeof MODELS)[number]['code']>('COROLLA-CROSS');
  const modelLabel = MODELS.find((item) => item.code === model)?.label ?? model;

  const operationsQuery = useQuery({
    queryKey: ['customer-service-price-operations', model],
    queryFn: () => listServicePriceOperations(model),
  });
  const packagesQuery = useQuery({
    queryKey: ['customer-service-price-packages', model],
    queryFn: () => listServicePricePackages(model),
  });

  const isPending = operationsQuery.isPending || packagesQuery.isPending;
  const error = operationsQuery.error ?? packagesQuery.error;
  const operations = operationsQuery.data ?? [];
  const packages = packagesQuery.data ?? [];
  const groups = groupByCategory(operations);

  const updatedAt = [...operations, ...packages]
    .map((item) => item.createdAt)
    .filter(Boolean)
    .sort()
    .at(-1);

  const retry = () => {
    void operationsQuery.refetch();
    void packagesQuery.refetch();
  };

  return (
    <div className="bg-mist/60 pt-24 pb-20 lg:pt-32">
      <Container>
        <div className="print-only mb-6 border-b border-line pb-3">
          <div className="flex items-center justify-between gap-4">
            <img src="/images/brand/logo-lockup.webp" alt="Mekong Auto" className="h-9 w-auto" />
            <p className="text-[11px] text-muted">In ngày {new Date().toLocaleDateString('vi-VN')}</p>
          </div>
          <p className="mt-3 text-xl font-extrabold tracking-tight text-ink">Bảng giá dịch vụ</p>
          <p className="mt-1 text-[12px] text-muted">
            Dòng xe <span className="font-bold text-ink">{modelLabel}</span> · Giá tham khảo, chưa gồm VAT
          </p>
        </div>

        <div className="max-w-2xl">
          <Eyebrow>Bảng giá dịch vụ</Eyebrow>
          <h1 className="mt-3 text-4xl leading-[1.02] font-extrabold tracking-[-0.04em] text-ink sm:text-5xl">
            Giá rõ ràng
            <br />
            trước khi xe vào xưởng.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">
            Bảng giá công và gói bảo dưỡng được cập nhật trực tiếp từ hệ thống xưởng Mekong Auto theo từng
            dòng xe. Chọn dòng xe để xem đúng giá áp dụng.
          </p>
        </div>

        <div className="print-hide mt-6 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => window.print()} className={buttonStyles({ variant: 'primary' })}>
            <Printer size={16} />
            In / Tải PDF
          </button>
          <Link to="/customer/service-bookings" className={buttonStyles({ variant: 'outline' })}>
            Đặt lịch dịch vụ
          </Link>
        </div>

        <div className="print-hide mt-8 flex flex-wrap items-center gap-2">
          {MODELS.map((item) => (
            <button
              key={item.code}
              type="button"
              aria-pressed={item.code === model}
              onClick={() => setModel(item.code)}
              className={cn(
                'rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors',
                item.code === model
                  ? 'border-ink bg-ink text-white'
                  : 'border-line bg-white text-ink hover:border-ink/40',
              )}
            >
              {item.label}
            </button>
          ))}
          <span className="ml-auto flex items-center gap-2 text-[11.5px] text-muted">
            <Badge tone="neutral">Cập nhật từ hệ thống xưởng</Badge>
          </span>
        </div>

        {error ? (
          <div className="mt-8 rounded-4xl border border-line bg-white p-8 text-center">
            <p className="text-[14px] font-semibold text-ink">
              {describeApiError(error, 'Không tải được bảng giá dịch vụ. Vui lòng thử lại.')}
            </p>
            <button type="button" onClick={retry} className={buttonStyles({ variant: 'outline', size: 'sm', className: 'mt-4' })}>
              <RefreshCw size={14} />
              Thử lại
            </button>
          </div>
        ) : isPending ? (
          <div className="mt-8 space-y-4">
            <div className="h-64 animate-pulse rounded-4xl bg-white" />
            <div className="h-40 animate-pulse rounded-4xl bg-white" />
          </div>
        ) : (
          <>
            <section className="mt-8 rounded-4xl border border-line bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight text-ink">Bảng giá công dịch vụ</h2>
                  <p className="mt-1 text-[13px] text-muted">
                    Thành tiền = số giờ công × đơn giá giờ. Áp dụng cho dòng xe {modelLabel}.
                  </p>
                </div>
                <p className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
                  {groups.reduce((sum, [, items]) => sum + items.length, 0)} hạng mục
                </p>
              </div>

              {groups.length === 0 ? (
                <p className="mt-6 text-[13px] text-muted">
                  Chưa có dữ liệu giá công cho dòng xe này. Vui lòng liên hệ hotline để được báo giá.
                </p>
              ) : (
                <div className="mt-6 overflow-hidden rounded-2xl border border-line">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] border-collapse text-left text-[13.5px]">
                      <thead>
                        <tr className="bg-mist text-[10.5px] font-semibold tracking-[0.1em] text-muted uppercase print:bg-white">
                          <th className="px-4 py-3">Hạng mục</th>
                          <th className="px-4 py-3 text-right">Giờ công</th>
                          <th className="px-4 py-3 text-right">Đơn giá/giờ</th>
                          <th className="px-4 py-3 text-right">Thành tiền</th>
                        </tr>
                      </thead>
                      <tbody>
                        {groups.map(([category, items]) => (
                          <Fragment key={category}>
                            <tr className="bg-brand-50/70 print:bg-white">
                              <th
                                colSpan={4}
                                className="border-t border-line px-4 py-2 text-left text-[10.5px] font-bold tracking-[0.16em] text-brand-700 uppercase"
                              >
                                {CATEGORY_LABELS[category] ?? category}
                              </th>
                            </tr>
                            {items.map((operation, index) => (
                              <tr
                                key={operation.id}
                                className={cn(
                                  'border-t border-line/60 print:bg-white',
                                  index % 2 === 1 && 'bg-mist/40',
                                )}
                              >
                                <td className="px-4 py-3 font-semibold text-ink">{operation.name}</td>
                                <td className="px-4 py-3 text-right tabular-nums text-muted">
                                  {hoursLabel(operation.standardLaborHours)}
                                </td>
                                <td className="px-4 py-3 text-right tabular-nums text-muted">
                                  {formatVND(operation.defaultHourlyRate)}
                                </td>
                                <td className="px-4 py-3 text-right font-bold tabular-nums text-ink">
                                  {formatVND(operation.standardLaborHours * operation.defaultHourlyRate)}
                                </td>
                              </tr>
                            ))}
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            <section className="mt-6 rounded-4xl border border-line bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight text-ink">Gói bảo dưỡng định kỳ</h2>
                  <p className="mt-1 text-[13px] text-muted">
                    Giá gói theo dòng xe {modelLabel}, đã gồm công và phụ tùng tiêu chuẩn của gói.
                  </p>
                </div>
              </div>

              {packages.length === 0 ? (
                <p className="mt-6 text-[13px] text-muted">
                  Chưa có gói bảo dưỡng cho dòng xe này. Vui lòng liên hệ hotline để được tư vấn.
                </p>
              ) : (
                <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {packages.map((pkg) => {
                    const items = pkg.operations?.length
                      ? pkg.operations.map((operation) => operation.name)
                      : parseRecommendedItems(pkg.recommendedItems);
                    const laborHours = (pkg.operations ?? []).reduce(
                      (sum, operation) => sum + operation.standardLaborHours,
                      0,
                    );
                    return (
                      <article
                        key={pkg.id}
                        className="flex flex-col rounded-2xl border border-line bg-white p-5 shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700">
                            {pkg.mileageMilestone.toLocaleString('vi-VN')} km
                          </span>
                          {laborHours > 0 ? (
                            <span className="text-[11px] text-muted">≈ {hoursLabel(laborHours)} công</span>
                          ) : null}
                        </div>
                        <p className="mt-3 text-[15px] font-bold text-ink">{pkg.name}</p>
                        <p className="mt-2 text-2xl font-extrabold tracking-tight text-ink tabular-nums">
                          {formatVND(pkg.estimatedCost)}
                        </p>
                        {items.length > 0 ? (
                          <>
                            <p className="mt-4 text-[10.5px] font-bold tracking-[0.14em] text-muted uppercase">
                              Bao gồm
                            </p>
                            <ul className="mt-2 space-y-1.5 text-[12.5px] leading-snug text-ink-2">
                              {items.slice(0, 6).map((item) => (
                                <li key={item} className="flex gap-2">
                                  <Check size={13} className="mt-0.5 shrink-0 text-emerald-600" />
                                  {item}
                                </li>
                              ))}
                            </ul>
                          </>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <p className="mt-6 text-[11.5px] leading-relaxed text-muted">
              Giá tham khảo, đã gồm công và phụ tùng tiêu chuẩn của gói; chưa bao gồm VAT và các hạng mục phát
              sinh khi kiểm tra thực tế. Bảng giá cập nhật từ hệ thống xưởng Mekong Auto
              {updatedAt ? ` ngày ${formatDate(updatedAt)}` : ''}.
            </p>
          </>
        )}
      </Container>
    </div>
  );
}
