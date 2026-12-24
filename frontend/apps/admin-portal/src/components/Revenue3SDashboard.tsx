import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiEndpoints } from '@mekong/api-client';
import { useAuth } from '@mekong/auth';
import {
  AlertCircle,
  CalendarDays,
  Car,
  CircleDollarSign,
  Package,
  RefreshCw,
  SlidersHorizontal,
  TrendingUp,
  Wrench,
} from 'lucide-react';

interface SalesRevenueSummary {
  from: string;
  to: string;
  totalContracts: number;
  completedContracts: number;
  totalContractValue: number;
  totalPaidAmount: number;
  contractsByStatus: Record<string, number>;
  revenueByStatus: Record<string, number>;
}

interface SalesVehicleMargin {
  from: string;
  to: string;
  currency: string;
  signedContractCount: number;
  confirmedVehicleCount: number;
  missingFinancialsCount: number;
  vehicleSaleBeforeVat: number | null;
  vehicleVatAmount: number | null;
  acquisitionCostBeforeVat: number | null;
  vehicleGrossProfit: number | null;
}

interface WorkshopDashboardSummary {
  totalJobCards: number;
  jobCardsByStatus: Record<string, number>;
  baysByStatus: Record<string, number>;
  totalRevenue: number;
  averageCsat: number;
  csatCount: number;
}

interface PartsRevenueSummary {
  from: string | null;
  to: string | null;
  counterSaleRevenue: number;
  counterSaleCount: number;
  outboundRevenue: number;
  outboundCount: number;
  customerOrderRevenue: number;
  customerOrderCount: number;
  totalRevenue: number;
}

interface PartsCustomerOrder {
  status: string;
  updatedAt: string;
  totalAmount: number;
  orderType: string;
}

interface PartsSyncedSummary {
  total: number;
  count: number;
  counter: { count: number; amount: number };
  pickup: { count: number; amount: number };
  service: { count: number; amount: number };
  realCostAmount: number | null;
  realVatAmount: number | null;
  realPreVat: number | null;
  realGrossProfit: number | null;
}

interface PartsCounterSaleSummary {
  saleId: string;
  totalAmount: number;
}

interface PartsCounterSaleDetail {
  saleId: string;
  items?: Array<{ partId: string; quantity: number }>;
}

function toVietnamDateString(stamp: string): string {
  const normalized = /[zZ]|[+-]\d\d:\d\d$/.test(stamp) ? stamp : `${stamp}Z`;
  const ms = new Date(normalized).getTime();
  if (!Number.isFinite(ms)) return '';
  return new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
}

function summarizePartsLikeStaffPortal(
  summary: PartsRevenueSummary,
  orders: PartsCustomerOrder[],
  from: string,
  to: string,
): PartsSyncedSummary {
  const counterAmount = Math.round(num(summary.counterSaleRevenue) * 100);
  const counterCount = num(summary.counterSaleCount);
  let pickupAmount = 0;
  let pickupCount = 0;
  let serviceAmount = 0;
  let serviceCount = 0;

  for (const order of orders) {
    if (order.status !== 'COMPLETED') continue;
    const day = toVietnamDateString(order.updatedAt);
    if (!day || (from && day < from) || (to && day > to)) continue;
    const amt = Math.round(num(order.totalAmount) * 100);
    if (order.orderType === 'PICKUP') {
      pickupAmount += amt;
      pickupCount += 1;
    } else if (order.orderType === 'SERVICE') {
      serviceAmount += amt;
      serviceCount += 1;
    }
  }

  return {
    total: (counterAmount + pickupAmount + serviceAmount) / 100,
    count: counterCount + pickupCount + serviceCount,
    counter: { count: counterCount, amount: counterAmount / 100 },
    pickup: { count: pickupCount, amount: pickupAmount / 100 },
    service: { count: serviceCount, amount: serviceAmount / 100 },
    realCostAmount: null,
    realVatAmount: null,
    realPreVat: null,
    realGrossProfit: null,
  };
}

type PresetKey = '7d' | '30d' | '90d' | 'ytd';
type BranchFilter = 'all' | 'sales' | 'workshop' | 'parts';

function toDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPresetRange(preset: PresetKey): { from: string; to: string } {
  const now = new Date();
  const to = toDateInputValue(now);
  const start = new Date(now);
  if (preset === '7d') {
    start.setDate(start.getDate() - 6);
  } else if (preset === '30d') {
    start.setDate(start.getDate() - 29);
  } else if (preset === '90d') {
    start.setDate(start.getDate() - 89);
  } else {
    start.setMonth(0, 1);
  }
  return { from: toDateInputValue(start), to };
}

function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatShortVnd(amount: number): string {
  if (!Number.isFinite(amount) || amount === 0) return '0 ₫';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(2)} tỷ`;
  if (abs >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)} tr`;
  if (abs >= 1_000) return `${(amount / 1_000).toFixed(0)} k`;
  return `${amount.toFixed(0)} ₫`;
}

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

const BRANCH_COLORS = {
  sales: '#2563eb',
  workshop: '#059669',
  parts: '#d97706',
} as const;

const SERIES_PALETTE = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#e11d48', '#0891b2'];

interface FinanceAssumptions {
  vatPercent: number;
  salesCostPercent: number;
  workshopCostPercent: number;
  partsCostPercent: number;
  staffCommissionPercent: number;
}

const DEFAULT_ASSUMPTIONS: FinanceAssumptions = {
  vatPercent: 10,
  salesCostPercent: 88,
  workshopCostPercent: 55,
  partsCostPercent: 70,
  staffCommissionPercent: 10,
};

const FINANCE_ASSUMPTIONS_STORAGE = 'mekong_3s_finance_assumptions_v1';

function loadAssumptions(): FinanceAssumptions {
  try {
    const raw = window.localStorage.getItem(FINANCE_ASSUMPTIONS_STORAGE);
    if (!raw) return DEFAULT_ASSUMPTIONS;
    const parsed = JSON.parse(raw) as Partial<FinanceAssumptions>;
    return {
      vatPercent: num(parsed.vatPercent ?? DEFAULT_ASSUMPTIONS.vatPercent),
      salesCostPercent: num(parsed.salesCostPercent ?? DEFAULT_ASSUMPTIONS.salesCostPercent),
      workshopCostPercent: num(parsed.workshopCostPercent ?? DEFAULT_ASSUMPTIONS.workshopCostPercent),
      partsCostPercent: num(parsed.partsCostPercent ?? DEFAULT_ASSUMPTIONS.partsCostPercent),
      staffCommissionPercent: num(
        parsed.staffCommissionPercent ?? DEFAULT_ASSUMPTIONS.staffCommissionPercent,
      ),
    };
  } catch {
    return DEFAULT_ASSUMPTIONS;
  }
}

interface DonutSegment {
  key: string;
  label: string;
  value: number;
  pct: number;
  color: string;
}

function DonutBreakdownCard({
  title,
  subtitle,
  centerLabel,
  centerValue,
  segments,
}: {
  title: string;
  subtitle: string;
  centerLabel: string;
  centerValue: string;
  segments: DonutSegment[];
}) {
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((acc, s) => acc + s.value, 0);
  let cumulativeOffset = 0;

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
      <h3 className="text-base font-extrabold text-ink">{title}</h3>
      <p className="mt-1 text-xs text-muted">{subtitle}</p>

      <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
        <div className="relative flex size-40 shrink-0 items-center justify-center">
          <svg viewBox="0 0 150 150" className="size-full -rotate-90">
            <circle cx="75" cy="75" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="18" />
            {total > 0 &&
              segments.map((seg) => {
                const segLen = (seg.pct / 100) * circumference;
                const dashOffset = -cumulativeOffset;
                cumulativeOffset += segLen;
                if (segLen <= 0) return null;
                return (
                  <circle
                    key={seg.key}
                    cx="75"
                    cy="75"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="18"
                    strokeDasharray={`${segLen} ${circumference - segLen}`}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-500"
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[10px] font-bold tracking-wider text-muted uppercase">
              {centerLabel}
            </span>
            <span className="mt-0.5 text-sm font-extrabold text-ink">{centerValue}</span>
          </div>
        </div>

        <div className="w-full space-y-3">
          {segments.length === 0 ? (
            <p className="text-xs text-muted">Chưa có dữ liệu.</p>
          ) : (
            segments.map((seg) => (
              <div key={seg.key} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block size-3 shrink-0 rounded-sm"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="font-semibold text-ink">{seg.label}</span>
                </div>
                <span className="font-mono font-bold text-ink">{seg.pct.toFixed(1)}%</span>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

export function Revenue3SDashboard() {
  const { session } = useAuth();
  const initialRange = useMemo(() => getPresetRange('30d'), []);
  const [branch, setBranch] = useState<BranchFilter>('all');
  const [preset, setPreset] = useState<PresetKey | 'custom'>('30d');
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const [salesData, setSalesData] = useState<SalesRevenueSummary | null>(null);
  const [salesMargin, setSalesMargin] = useState<SalesVehicleMargin | null>(null);
  const [workshopData, setWorkshopData] = useState<WorkshopDashboardSummary | null>(null);
  const [partsData, setPartsData] = useState<PartsSyncedSummary | null>(null);
  const [assumptions, setAssumptions] = useState<FinanceAssumptions>(() => loadAssumptions());
  const [showAssumptions, setShowAssumptions] = useState(false);

  const [errors, setErrors] = useState<{ sales?: string; workshop?: string; parts?: string }>({});

  useEffect(() => {
    try {
      window.localStorage.setItem(FINANCE_ASSUMPTIONS_STORAGE, JSON.stringify(assumptions));
    } catch {
      // Ignore storage quota errors
    }
  }, [assumptions]);

  const fetchAll = useCallback(async () => {
    if (!fromDate || !toDate) return;
    setLoading(true);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
    };

    const fromIso = `${fromDate}T00:00:00+07:00`;
    const toIso = `${toDate}T23:59:59+07:00`;
    const partsFrom = `${fromDate}T00:00:00`;
    const partsTo = `${toDate}T23:59:59.999999`;

    const gatewayUrl = apiEndpoints.auth;
    const [salesRes, marginRes, workshopRes, partsRes, partsOrdersRes, partsCounterListRes] =
      await Promise.allSettled([
        fetch(
          `${gatewayUrl}/api/v1/sales/analytics/revenue-summary?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
          { headers },
        ),
        fetch(
          `${gatewayUrl}/api/v1/sales/reports/vehicle-margin?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
          { headers },
        ),
        fetch(
          `${gatewayUrl}/api/v1/services/dashboard/summary?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`,
          { headers },
        ),
        fetch(
          `${gatewayUrl}/api/v1/parts/analytics/revenue-summary?from=${encodeURIComponent(partsFrom)}&to=${encodeURIComponent(partsTo)}`,
          { headers },
        ),
        fetch(`${gatewayUrl}/api/v1/parts/customer-orders?status=COMPLETED`, { headers }),
        fetch(
          `${gatewayUrl}/api/v1/parts/counter-sales?startDate=${encodeURIComponent(partsFrom)}&endDate=${encodeURIComponent(partsTo)}&size=100`,
          { headers },
        ),
      ]);

    const nextErrors: { sales?: string; workshop?: string; parts?: string } = {};

    if (salesRes.status === 'fulfilled' && salesRes.value.ok) {
      const json = await salesRes.value.json();
      setSalesData(json?.data ?? json);
    } else {
      const status = salesRes.status === 'fulfilled' ? salesRes.value.status : 'ERR';
      nextErrors.sales = `Không thể tải dữ liệu Sales (${status})`;
    }

    if (marginRes.status === 'fulfilled' && marginRes.value.ok) {
      const json = await marginRes.value.json();
      setSalesMargin(json?.data ?? json);
    } else {
      setSalesMargin(null);
    }

    if (workshopRes.status === 'fulfilled' && workshopRes.value.ok) {
      const json = await workshopRes.value.json();
      setWorkshopData(json?.data ?? json);
    } else {
      const status = workshopRes.status === 'fulfilled' ? workshopRes.value.status : 'ERR';
      nextErrors.workshop = `Không thể tải dữ liệu Workshop (${status})`;
    }

    if (
      partsRes.status === 'fulfilled' &&
      partsRes.value.ok &&
      partsOrdersRes.status === 'fulfilled' &&
      partsOrdersRes.value.ok
    ) {
      const summaryJson = await partsRes.value.json();
      const ordersJson = await partsOrdersRes.value.json();
      const summary = (summaryJson?.data ?? summaryJson) as PartsRevenueSummary;
      const ordersRaw = ordersJson?.data ?? ordersJson;
      const orders = Array.isArray(ordersRaw) ? (ordersRaw as PartsCustomerOrder[]) : [];
      const synced = summarizePartsLikeStaffPortal(summary, orders, fromDate, toDate);

      // Tính giá vốn WAC & lãi gộp thực tế (VAT 8%) giống logic bên Phụ tùng
      try {
        const filteredOrders = orders.filter((o) => {
          if (o.status !== 'COMPLETED') return false;
          const day = toVietnamDateString(o.updatedAt);
          return Boolean(day) && (!fromDate || day >= fromDate) && (!toDate || day <= toDate);
        });

        const partQuantities = new Map<string, number>();
        for (const o of filteredOrders as Array<PartsCustomerOrder & { partId?: string; quantity?: number }>) {
          if (o.partId && num(o.quantity) > 0) {
            partQuantities.set(o.partId, (partQuantities.get(o.partId) ?? 0) + num(o.quantity));
          }
        }

        let counterCovered = synced.counter.count === 0;
        if (partsCounterListRes.status === 'fulfilled' && partsCounterListRes.value.ok) {
          const csJson = await partsCounterListRes.value.json();
          const csPage = csJson?.data ?? csJson;
          const csList: PartsCounterSaleSummary[] = Array.isArray(csPage?.content) ? csPage.content : [];
          if (csList.length >= synced.counter.count) {
            counterCovered = true;
            const csDetails = await Promise.allSettled(
              csList.map((s) =>
                fetch(`${gatewayUrl}/api/v1/parts/counter-sales/${encodeURIComponent(s.saleId)}`, { headers }),
              ),
            );
            for (const res of csDetails) {
              if (res.status === 'fulfilled' && res.value.ok) {
                const dJson = await res.value.json();
                const detail = (dJson?.data ?? dJson) as PartsCounterSaleDetail;
                for (const item of detail.items ?? []) {
                  if (item.partId && num(item.quantity) > 0) {
                    partQuantities.set(
                      item.partId,
                      (partQuantities.get(item.partId) ?? 0) + num(item.quantity),
                    );
                  }
                }
              } else {
                counterCovered = false;
              }
            }
          }
        }

        if (counterCovered && partQuantities.size > 0) {
          const partIds = Array.from(partQuantities.keys());
          const partDetails = await Promise.allSettled(
            partIds.map((pid) =>
              fetch(`${gatewayUrl}/api/v1/parts/${encodeURIComponent(pid)}`, { headers }),
            ),
          );
          let totalCost = 0;
          let allHaveCost = true;
          partDetails.forEach((res, idx) => {
            if (res.status === 'fulfilled' && res.value.ok) {
              // async json parsed below
            } else {
              allHaveCost = false;
            }
          });
          if (allHaveCost) {
            const parsedCosts = await Promise.all(
              partDetails.map(async (res) => {
                if (res.status !== 'fulfilled' || !res.value.ok) return null;
                const pJson = await res.value.json();
                const pData = pJson?.data ?? pJson;
                return pData?.unitCost != null ? num(pData.unitCost) : null;
              }),
            );
            parsedCosts.forEach((unitCost, idx) => {
              if (unitCost == null) {
                allHaveCost = false;
              } else {
                totalCost += unitCost * (partQuantities.get(partIds[idx]) ?? 0);
              }
            });
            if (allHaveCost) {
              const preVat = synced.total / 1.08;
              const vatAmount = synced.total - preVat;
              synced.realCostAmount = totalCost;
              synced.realPreVat = preVat;
              synced.realVatAmount = vatAmount;
              synced.realGrossProfit = Math.max(0, preVat - totalCost);
            }
          }
        } else if (counterCovered && synced.total === 0) {
          synced.realCostAmount = 0;
          synced.realPreVat = 0;
          synced.realVatAmount = 0;
          synced.realGrossProfit = 0;
        }
      } catch {
        // Fallback to estimated cost percentage if detail lookup fails
      }

      setPartsData(synced);
    } else if (partsRes.status === 'fulfilled' && partsRes.value.ok) {
      const summaryJson = await partsRes.value.json();
      const summary = (summaryJson?.data ?? summaryJson) as PartsRevenueSummary;
      setPartsData(summarizePartsLikeStaffPortal(summary, [], fromDate, toDate));
      const orderStatus =
        partsOrdersRes.status === 'fulfilled' ? partsOrdersRes.value.status : 'ERR';
      nextErrors.parts = `Không thể tải đơn khách hàng Parts (${orderStatus})`;
    } else {
      const status = partsRes.status === 'fulfilled' ? partsRes.value.status : 'ERR';
      nextErrors.parts = `Không thể tải dữ liệu Parts (${status})`;
    }

    setErrors(nextErrors);
    setLastUpdated(
      new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    );
    setLoading(false);
  }, [fromDate, toDate, session?.accessToken]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      void fetchAll();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, fetchAll]);

  const applyPreset = (key: PresetKey) => {
    const range = getPresetRange(key);
    setPreset(key);
    setFromDate(range.from);
    setToDate(range.to);
  };

  const salesRevenue = num(salesData?.totalPaidAmount);
  const salesContractValue = num(salesData?.totalContractValue);
  const workshopRevenue = num(workshopData?.totalRevenue);
  const partsRevenue = num(partsData?.total);
  const total3SRevenue = salesRevenue + workshopRevenue + partsRevenue;

  const branches = useMemo(
    () => [
      {
        key: 'sales' as const,
        name: 'Sales (Bán xe)',
        revenue: salesRevenue,
        color: BRANCH_COLORS.sales,
        pct: total3SRevenue > 0 ? (salesRevenue / total3SRevenue) * 100 : 0,
      },
      {
        key: 'workshop' as const,
        name: 'Service (Xưởng DV)',
        revenue: workshopRevenue,
        color: BRANCH_COLORS.workshop,
        pct: total3SRevenue > 0 ? (workshopRevenue / total3SRevenue) * 100 : 0,
      },
      {
        key: 'parts' as const,
        name: 'Spare Parts (Phụ tùng)',
        revenue: partsRevenue,
        color: BRANCH_COLORS.parts,
        pct: total3SRevenue > 0 ? (partsRevenue / total3SRevenue) * 100 : 0,
      },
    ],
    [salesRevenue, workshopRevenue, partsRevenue, total3SRevenue],
  );

  const maxBranchRevenue = Math.max(salesRevenue, workshopRevenue, partsRevenue, 1);

  const salesStatusEntries = useMemo(() => {
    const revMap = salesData?.revenueByStatus ?? {};
    const cntMap = salesData?.contractsByStatus ?? {};
    const keys = Array.from(new Set([...Object.keys(cntMap), ...Object.keys(revMap)]));
    const totalPaidForStatuses = keys.reduce((acc, k) => acc + num(revMap[k]), 0);
    return keys.map((status, idx) => {
      const revenue = num(revMap[status]);
      const count = num(cntMap[status]);
      return {
        key: status,
        label: status,
        count,
        value: revenue,
        pct: totalPaidForStatuses > 0 ? (revenue / totalPaidForStatuses) * 100 : 0,
        color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
      };
    });
  }, [salesData]);

  const maxSalesStatusRevenue = Math.max(...salesStatusEntries.map((e) => e.value), 1);

  const partsChannels = useMemo(() => {
    const counter = num(partsData?.counter.amount);
    const pickup = num(partsData?.pickup.amount);
    const service = num(partsData?.service.amount);
    const total = counter + pickup + service;
    return [
      {
        key: 'counter',
        label: `Bán tại quầy (${partsData?.counter.count ?? 0} phiếu)`,
        value: counter,
        pct: total > 0 ? (counter / total) * 100 : 0,
        color: '#2563eb',
      },
      {
        key: 'pickup',
        label: `Khách đến nhận (${partsData?.pickup.count ?? 0} đơn)`,
        value: pickup,
        pct: total > 0 ? (pickup / total) * 100 : 0,
        color: '#059669',
      },
      {
        key: 'service',
        label: `Đơn lắp đặt (${partsData?.service.count ?? 0} đơn)`,
        value: service,
        pct: total > 0 ? (service / total) * 100 : 0,
        color: '#7c3aed',
      },
    ];
  }, [partsData]);

  const maxPartsChannelRevenue = Math.max(...partsChannels.map((c) => c.value), 1);

  const workshopJobStatusEntries = useMemo(() => {
    const entries = Object.entries(workshopData?.jobCardsByStatus ?? {});
    const total = entries.reduce((acc, [, v]) => acc + num(v), 0);
    return entries.map(([status, count], idx) => ({
      key: status,
      label: status,
      value: num(count),
      pct: total > 0 ? (num(count) / total) * 100 : 0,
      color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
    }));
  }, [workshopData]);

  const maxJobCardCount = Math.max(...workshopJobStatusEntries.map((e) => e.value), 1);

  const visibleErrors = useMemo(() => {
    if (branch === 'sales') return [errors.sales].filter(Boolean);
    if (branch === 'workshop') return [errors.workshop].filter(Boolean);
    if (branch === 'parts') return [errors.parts].filter(Boolean);
    return [errors.sales, errors.workshop, errors.parts].filter(Boolean);
  }, [branch, errors]);

  const hasRealSalesMargin = Boolean(salesMargin && salesMargin.confirmedVehicleCount > 0);
  const hasRealPartsProfit = partsData?.realGrossProfit != null;

  const financeBreakdown = useMemo(() => {
    const vatFactor = 1 + Math.max(0, assumptions.vatPercent) / 100;
    const calcEstimated = (gross: number, costPct: number) => {
      const preVat = gross / vatFactor;
      const vatAmount = gross - preVat;
      const costAmount = preVat * (Math.min(100, Math.max(0, costPct)) / 100);
      const grossProfit = Math.max(0, preVat - costAmount);
      const staffCommission =
        grossProfit * (Math.min(100, Math.max(0, assumptions.staffCommissionPercent)) / 100);
      const directNetProfit = grossProfit - staffCommission;
      return { gross, vatAmount, preVat, costAmount, grossProfit, staffCommission, directNetProfit };
    };

    const salesFin =
      hasRealSalesMargin && salesMargin
        ? (() => {
            const preVat = num(salesMargin.vehicleSaleBeforeVat);
            const vatAmount = num(salesMargin.vehicleVatAmount);
            const gross = preVat + vatAmount;
            const costAmount = num(salesMargin.acquisitionCostBeforeVat);
            const grossProfit = Math.max(0, num(salesMargin.vehicleGrossProfit));
            const staffCommission =
              grossProfit * (Math.min(100, Math.max(0, assumptions.staffCommissionPercent)) / 100);
            const directNetProfit = grossProfit - staffCommission;
            return { gross, vatAmount, preVat, costAmount, grossProfit, staffCommission, directNetProfit };
          })()
        : calcEstimated(salesRevenue, assumptions.salesCostPercent);

    const workshopFin = calcEstimated(workshopRevenue, assumptions.workshopCostPercent);
    const partsFin =
      hasRealPartsProfit && partsData
        ? (() => {
            const preVat = num(partsData.realPreVat);
            const vatAmount = num(partsData.realVatAmount);
            const gross = partsRevenue;
            const costAmount = num(partsData.realCostAmount);
            const grossProfit = Math.max(0, num(partsData.realGrossProfit));
            const staffCommission =
              grossProfit * (Math.min(100, Math.max(0, assumptions.staffCommissionPercent)) / 100);
            const directNetProfit = grossProfit - staffCommission;
            return { gross, vatAmount, preVat, costAmount, grossProfit, staffCommission, directNetProfit };
          })()
        : calcEstimated(partsRevenue, assumptions.partsCostPercent);

    if (branch === 'sales') return salesFin;
    if (branch === 'workshop') return workshopFin;
    if (branch === 'parts') return partsFin;

    return {
      gross: salesFin.gross + workshopFin.gross + partsFin.gross,
      vatAmount: salesFin.vatAmount + workshopFin.vatAmount + partsFin.vatAmount,
      preVat: salesFin.preVat + workshopFin.preVat + partsFin.preVat,
      costAmount: salesFin.costAmount + workshopFin.costAmount + partsFin.costAmount,
      grossProfit: salesFin.grossProfit + workshopFin.grossProfit + partsFin.grossProfit,
      staffCommission:
        salesFin.staffCommission + workshopFin.staffCommission + partsFin.staffCommission,
      directNetProfit:
        salesFin.directNetProfit + workshopFin.directNetProfit + partsFin.directNetProfit,
    };
  }, [
    branch,
    salesRevenue,
    workshopRevenue,
    partsRevenue,
    assumptions,
    hasRealSalesMargin,
    salesMargin,
    hasRealPartsProfit,
    partsData,
  ]);

  const netMarginPct =
    financeBreakdown.preVat > 0
      ? (financeBreakdown.directNetProfit / financeBreakdown.preVat) * 100
      : 0;

  return (
    <div className="space-y-5">
      {/* Header & Toolbar matching /admin/business */}
      <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm shadow-slate-200/50">
        <div className="flex flex-col gap-4 border-b border-line p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[11px] font-extrabold tracking-[0.16em] text-brand-600 uppercase">
              Tổng hợp doanh thu 3S · Thời gian thực
            </p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-ink">
              {branch === 'all' && 'Doanh thu & Lợi nhuận toàn hệ thống 3S'}
              {branch === 'sales' && 'Chi tiết Doanh thu nhánh Sales · Bán xe'}
              {branch === 'workshop' && 'Chi tiết Doanh thu nhánh Service · Xưởng dịch vụ'}
              {branch === 'parts' && 'Chi tiết Doanh thu nhánh Spare Parts · Phụ tùng'}
            </h2>
            <p className="mt-1 text-xs text-muted">
              Dữ liệu tổng hợp trực tiếp qua API Gateway (:8080)
              {lastUpdated ? ` · Cập nhật lúc ${lastUpdated}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-line bg-mist p-1">
              {(
                [
                  ['7d', '7 ngày'],
                  ['30d', '30 ngày'],
                  ['90d', '90 ngày'],
                  ['ytd', 'Năm nay'],
                ] as Array<[PresetKey, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    preset === key
                      ? 'bg-white text-brand-700 shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs">
              <CalendarDays size={14} className="text-muted" />
              <input
                type="date"
                value={fromDate}
                max={toDate}
                onChange={(e) => {
                  setPreset('custom');
                  setFromDate(e.target.value);
                }}
                className="font-semibold text-ink outline-none"
                aria-label="Từ ngày"
              />
              <span className="text-muted">→</span>
              <input
                type="date"
                value={toDate}
                min={fromDate}
                onChange={(e) => {
                  setPreset('custom');
                  setToDate(e.target.value);
                }}
                className="font-semibold text-ink outline-none"
                aria-label="Đến ngày"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-mist">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="size-3.5 accent-brand-600"
              />
              Auto 30s
            </label>

            <button
              type="button"
              onClick={() => void fetchAll()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-700 disabled:opacity-60"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Làm mới
            </button>
          </div>
        </div>

        {/* Segmented Branch Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-mist/40 px-5 py-3">
          <div className="inline-flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'Tất cả 3S', TrendingUp],
                ['sales', 'Sales · Bán xe', Car],
                ['workshop', 'Service · Xưởng DV', Wrench],
                ['parts', 'Spare Parts · Phụ tùng', Package],
              ] as Array<[BranchFilter, string, typeof TrendingUp]>
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setBranch(key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  branch === key
                    ? 'bg-white text-brand-700 shadow-xs ring-1 ring-line'
                    : 'text-muted hover:bg-white/60 hover:text-ink'
                }`}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAssumptions((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-mist"
          >
            <SlidersHorizontal size={14} className="text-muted" />
            {showAssumptions ? 'Ẩn cấu hình tỷ lệ' : 'Tỷ lệ VAT / Giá vốn / Hoa hồng'}
          </button>
        </div>

        {showAssumptions && (
          <div className="grid gap-3 border-t border-line bg-mist/30 p-5 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block text-xs">
              <span className="font-semibold text-ink">Thuế VAT (%)</span>
              <input
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={assumptions.vatPercent}
                onChange={(e) =>
                  setAssumptions((prev) => ({ ...prev, vatPercent: num(e.target.value) }))
                }
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-bold text-ink outline-none focus:border-brand-600"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-ink">Giá vốn Sales (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={assumptions.salesCostPercent}
                onChange={(e) =>
                  setAssumptions((prev) => ({ ...prev, salesCostPercent: num(e.target.value) }))
                }
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-bold text-ink outline-none focus:border-brand-600"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-ink">Chi phí Service (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={assumptions.workshopCostPercent}
                onChange={(e) =>
                  setAssumptions((prev) => ({ ...prev, workshopCostPercent: num(e.target.value) }))
                }
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-bold text-ink outline-none focus:border-brand-600"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-ink">Giá vốn Parts (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={assumptions.partsCostPercent}
                onChange={(e) =>
                  setAssumptions((prev) => ({ ...prev, partsCostPercent: num(e.target.value) }))
                }
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-bold text-ink outline-none focus:border-brand-600"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-ink">Hoa hồng NV (% lãi gộp)</span>
              <div className="mt-1 flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={assumptions.staffCommissionPercent}
                  onChange={(e) =>
                    setAssumptions((prev) => ({
                      ...prev,
                      staffCommissionPercent: num(e.target.value),
                    }))
                  }
                  className="h-9 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-bold text-ink outline-none focus:border-brand-600"
                />
                <button
                  type="button"
                  onClick={() => setAssumptions(DEFAULT_ASSUMPTIONS)}
                  className="shrink-0 rounded-xl border border-line bg-white px-3 text-[11px] font-bold text-muted hover:text-ink"
                >
                  Mặc định
                </button>
              </div>
            </label>
          </div>
        )}
      </section>

      {visibleErrors.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {visibleErrors.map((msg) => (
            <div
              key={msg}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
            >
              <AlertCircle size={14} />
              {msg}
            </div>
          ))}
        </div>
      )}

      {/* Financial Summary Strip matching /admin/business KPI cards */}
      <section className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-ink">
              Phân tích Thực thu sau VAT · Hoa hồng · Lợi nhuận trực tiếp
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              {(branch === 'all' || branch === 'sales') && hasRealSalesMargin && salesMargin ? (
                <span className="font-semibold text-emerald-700">
                  Sales: lãi gộp thực tế theo VIN ({salesMargin.confirmedVehicleCount}/
                  {salesMargin.signedContractCount} HĐ)
                </span>
              ) : null}
              {(branch === 'all' || branch === 'parts') && hasRealPartsProfit ? (
                <span className="font-semibold text-emerald-700">
                  {(branch === 'all' && hasRealSalesMargin && salesMargin) ? ' · ' : ''}
                  Parts: giá vốn WAC thực tế (VAT 8%)
                </span>
              ) : null}
              {!((branch === 'all' || branch === 'sales') && hasRealSalesMargin && salesMargin) &&
              !((branch === 'all' || branch === 'parts') && hasRealPartsProfit) ? (
                <span>
                  Áp dụng VAT {assumptions.vatPercent}% · Hoa hồng nhân viên{' '}
                  {assumptions.staffCommissionPercent}% lãi gộp
                </span>
              ) : null}
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
            Biên lợi nhuận ròng: {netMarginPct.toFixed(1)}%
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-line bg-mist/30 p-4">
            <p className="text-xs font-semibold text-muted">Doanh thu (gồm VAT)</p>
            <p className="mt-2 text-xl font-extrabold text-ink">{formatVnd(financeBreakdown.gross)}</p>
            <p className="mt-1 text-[11px] text-muted">
              VAT ({assumptions.vatPercent}%): {formatShortVnd(financeBreakdown.vatAmount)}
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-mist/30 p-4">
            <p className="text-xs font-semibold text-muted">Thực về công ty (sau VAT)</p>
            <p className="mt-2 text-xl font-extrabold text-brand-700">
              {formatVnd(financeBreakdown.preVat)}
            </p>
            <p className="mt-1 text-[11px] text-muted">Doanh thu thuần chưa VAT</p>
          </div>

          <div className="rounded-2xl border border-line bg-mist/30 p-4">
            <p className="text-xs font-semibold text-muted">Giá vốn / Chi phí trực tiếp</p>
            <p className="mt-2 text-xl font-extrabold text-ink">
              {formatVnd(financeBreakdown.costAmount)}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              Lãi gộp: {formatShortVnd(financeBreakdown.grossProfit)}
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-amber-50/40 p-4">
            <p className="text-xs font-semibold text-amber-800">
              Hoa hồng nhân viên ({assumptions.staffCommissionPercent}%)
            </p>
            <p className="mt-2 text-xl font-extrabold text-amber-700">
              {formatVnd(financeBreakdown.staffCommission)}
            </p>
            <p className="mt-1 text-[11px] text-amber-700/80">
              {financeBreakdown.preVat > 0
                ? `${((financeBreakdown.staffCommission / financeBreakdown.preVat) * 100).toFixed(2)}% doanh thu sau VAT`
                : '0.00% doanh thu sau VAT'}
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-emerald-50/50 p-4">
            <p className="text-xs font-semibold text-emerald-800">Lợi nhuận trực tiếp công ty</p>
            <p className="mt-2 text-xl font-extrabold text-emerald-700">
              {formatVnd(financeBreakdown.directNetProfit)}
            </p>
            <p className="mt-1 text-[11px] text-emerald-700/80">Sau trừ VAT, giá vốn & hoa hồng</p>
          </div>
        </div>

        {financeBreakdown.gross > 0 && (
          <div className="mt-4">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-mist">
              <div
                style={{
                  width: `${(financeBreakdown.vatAmount / financeBreakdown.gross) * 100}%`,
                }}
                className="bg-slate-400"
                title={`VAT: ${formatVnd(financeBreakdown.vatAmount)}`}
              />
              <div
                style={{
                  width: `${(financeBreakdown.costAmount / financeBreakdown.gross) * 100}%`,
                }}
                className="bg-slate-700"
                title={`Giá vốn: ${formatVnd(financeBreakdown.costAmount)}`}
              />
              <div
                style={{
                  width: `${(financeBreakdown.staffCommission / financeBreakdown.gross) * 100}%`,
                }}
                className="bg-amber-500"
                title={`Hoa hồng NV: ${formatVnd(financeBreakdown.staffCommission)}`}
              />
              <div
                style={{
                  width: `${(financeBreakdown.directNetProfit / financeBreakdown.gross) * 100}%`,
                }}
                className="bg-emerald-500"
                title={`Lợi nhuận trực tiếp: ${formatVnd(financeBreakdown.directNetProfit)}`}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-slate-400" /> Thuế VAT
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-slate-700" /> Giá vốn / Chi phí
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-amber-500" /> Hoa hồng nhân viên (
                {assumptions.staffCommissionPercent}%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-emerald-500" /> Lợi nhuận trực tiếp về công ty
              </span>
            </div>
          </div>
        )}
      </section>

      {/* VIEW: ALL 3S */}
      {branch === 'all' && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted">Tổng Doanh thu 3S</span>
                <span className="grid size-8 place-items-center rounded-xl bg-violet-50 text-violet-700">
                  <CircleDollarSign size={16} />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-violet-700">
                {formatVnd(total3SRevenue)}
              </p>
              <p className="mt-1 text-xs text-muted">Thực thu Sales + Workshop + Parts</p>
            </div>

            <button
              type="button"
              onClick={() => setBranch('sales')}
              className="rounded-2xl border border-line bg-white p-4 text-left shadow-sm shadow-slate-200/50 transition hover:border-brand-600"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted">1. Sales · Bán xe</span>
                <span className="grid size-8 place-items-center rounded-xl bg-blue-50 text-brand-700">
                  <Car size={16} />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-brand-700">{formatVnd(salesRevenue)}</p>
              <p className="mt-1 text-xs text-muted">
                Giá trị HĐ:{' '}
                <span className="font-semibold text-ink">{formatShortVnd(salesContractValue)}</span>{' '}
                · {salesData?.totalContracts ?? 0} HĐ
              </p>
            </button>

            <button
              type="button"
              onClick={() => setBranch('workshop')}
              className="rounded-2xl border border-line bg-white p-4 text-left shadow-sm shadow-slate-200/50 transition hover:border-emerald-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted">2. Service · Xưởng DV</span>
                <span className="grid size-8 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Wrench size={16} />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-emerald-700">
                {formatVnd(workshopRevenue)}
              </p>
              <p className="mt-1 text-xs text-muted">
                {workshopData?.totalJobCards ?? 0} Job Cards · CSAT{' '}
                <span className="font-semibold text-ink">
                  {(workshopData?.averageCsat ?? 0).toFixed(1)}/5
                </span>
              </p>
            </button>

            <button
              type="button"
              onClick={() => setBranch('parts')}
              className="rounded-2xl border border-line bg-white p-4 text-left shadow-sm shadow-slate-200/50 transition hover:border-amber-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted">3. Spare Parts · Phụ tùng</span>
                <span className="grid size-8 place-items-center rounded-xl bg-amber-50 text-amber-700">
                  <Package size={16} />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-amber-700">{formatVnd(partsRevenue)}</p>
              <p className="mt-1 text-xs text-muted">
                Tại quầy ({partsData?.counter.count ?? 0}) · Đến nhận (
                {partsData?.pickup.count ?? 0}) · Lắp đặt ({partsData?.service.count ?? 0})
              </p>
            </button>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            <section className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
              <h3 className="text-base font-extrabold text-ink">So sánh doanh thu từng nhánh 3S</h3>
              <p className="mt-1 text-xs text-muted">
                Bấm vào từng nhánh để lọc xem chi tiết biểu đồ riêng
              </p>

              <div className="mt-5 space-y-5">
                {branches.map((b) => {
                  const widthPct = b.revenue > 0 ? Math.max((b.revenue / maxBranchRevenue) * 100, 3) : 0;
                  return (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setBranch(b.key)}
                      className="block w-full text-left transition hover:opacity-85"
                    >
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-bold text-ink">{b.name}</span>
                        <span className="font-mono font-bold text-ink">
                          {formatVnd(b.revenue)}{' '}
                          <span className="font-normal text-muted">({b.pct.toFixed(1)}%)</span>
                        </span>
                      </div>
                      <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-mist">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${widthPct}%`, backgroundColor: b.color }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
                <div className="rounded-xl bg-mist/60 p-3">
                  <p className="text-[11px] font-semibold text-muted">Phụ tùng · Bán tại quầy</p>
                  <p className="mt-1 text-sm font-extrabold text-ink">
                    {formatVnd(num(partsData?.counter.amount))}
                  </p>
                </div>
                <div className="rounded-xl bg-mist/60 p-3">
                  <p className="text-[11px] font-semibold text-muted">Phụ tùng · Khách đến nhận</p>
                  <p className="mt-1 text-sm font-extrabold text-ink">
                    {formatVnd(num(partsData?.pickup.amount))}
                  </p>
                </div>
                <div className="rounded-xl bg-mist/60 p-3">
                  <p className="text-[11px] font-semibold text-muted">Phụ tùng · Đơn lắp đặt</p>
                  <p className="mt-1 text-sm font-extrabold text-ink">
                    {formatVnd(num(partsData?.service.amount))}
                  </p>
                </div>
              </div>
            </section>

            <DonutBreakdownCard
              title="Cơ cấu tỷ trọng doanh thu 3S"
              subtitle="Tỷ lệ đóng góp của từng nhánh vào tổng 3S"
              centerLabel="Tổng 3S"
              centerValue={formatShortVnd(total3SRevenue)}
              segments={branches.map((b) => ({
                key: b.key,
                label: b.name,
                value: b.revenue,
                pct: b.pct,
                color: b.color,
              }))}
            />
          </div>
        </>
      )}

      {/* VIEW: SALES BRANCH */}
      {branch === 'sales' && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Thực thu Sales</span>
              <p className="mt-2 text-2xl font-extrabold text-brand-700">{formatVnd(salesRevenue)}</p>
              <p className="mt-1 text-xs text-muted">
                Chiếm {total3SRevenue > 0 ? ((salesRevenue / total3SRevenue) * 100).toFixed(1) : '0.0'}% tổng 3S
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Tổng giá trị Hợp đồng</span>
              <p className="mt-2 text-2xl font-extrabold text-ink">{formatVnd(salesContractValue)}</p>
              <p className="mt-1 text-xs text-muted">Không bao gồm hợp đồng đã hủy</p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Tổng số Hợp đồng</span>
              <p className="mt-2 text-2xl font-extrabold text-emerald-700">
                {salesData?.totalContracts ?? 0}
              </p>
              <p className="mt-1 text-xs text-muted">
                Hoàn tất / Đã thu đủ: <span className="font-bold text-ink">{salesData?.completedContracts ?? 0}</span>
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Tỷ lệ thực thu / Giá trị HĐ</span>
              <p className="mt-2 text-2xl font-extrabold text-violet-700">
                {salesContractValue > 0 ? `${((salesRevenue / salesContractValue) * 100).toFixed(1)}%` : '0.0%'}
              </p>
              <p className="mt-1 text-xs text-muted">
                Còn lại chưa thu: {formatShortVnd(Math.max(salesContractValue - salesRevenue, 0))}
              </p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            <section className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
              <h3 className="text-base font-extrabold text-ink">
                Doanh thu Sales theo trạng thái hợp đồng
              </h3>
              <div className="mt-5 space-y-4">
                {salesStatusEntries.length === 0 ? (
                  <p className="text-xs text-muted">Chưa có hợp đồng trong khoảng thời gian này.</p>
                ) : (
                  salesStatusEntries.map((item) => {
                    const widthPct =
                      item.value > 0 ? Math.max((item.value / maxSalesStatusRevenue) * 100, 3) : 0;
                    return (
                      <div key={item.key}>
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="font-mono font-bold text-ink">
                            {item.label}{' '}
                            <span className="font-sans font-normal text-muted">({item.count} HĐ)</span>
                          </span>
                          <span className="font-mono font-bold text-ink">{formatVnd(item.value)}</span>
                        </div>
                        <div className="mt-1.5 h-3.5 w-full overflow-hidden rounded-full bg-mist">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${widthPct}%`, backgroundColor: item.color }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            <DonutBreakdownCard
              title="Cơ cấu thực thu theo trạng thái"
              subtitle="Phân bổ số tiền đã thu theo từng trạng thái hợp đồng"
              centerLabel="Sales"
              centerValue={formatShortVnd(salesRevenue)}
              segments={salesStatusEntries}
            />
          </div>
        </>
      )}

      {/* VIEW: WORKSHOP / SERVICE BRANCH */}
      {branch === 'workshop' && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Doanh thu Xưởng DV</span>
              <p className="mt-2 text-2xl font-extrabold text-emerald-700">
                {formatVnd(workshopRevenue)}
              </p>
              <p className="mt-1 text-xs text-muted">
                Chiếm {total3SRevenue > 0 ? ((workshopRevenue / total3SRevenue) * 100).toFixed(1) : '0.0'}% tổng 3S
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Tổng Job Cards</span>
              <p className="mt-2 text-2xl font-extrabold text-brand-700">
                {workshopData?.totalJobCards ?? 0}
              </p>
              <p className="mt-1 text-xs text-muted">Trong khoảng ngày đã chọn</p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Điểm CSAT trung bình</span>
              <p className="mt-2 text-2xl font-extrabold text-amber-700">
                {(workshopData?.averageCsat ?? 0).toFixed(2)} / 5
              </p>
              <p className="mt-1 text-xs text-muted">{workshopData?.csatCount ?? 0} lượt đánh giá</p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Doanh thu TB / Job Card</span>
              <p className="mt-2 text-2xl font-extrabold text-ink">
                {formatVnd(
                  (workshopData?.totalJobCards ?? 0) > 0
                    ? workshopRevenue / (workshopData?.totalJobCards ?? 1)
                    : 0,
                )}
              </p>
              <p className="mt-1 text-xs text-muted">Ước tính bình quân mỗi lệnh sửa chữa</p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            <section className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
              <h3 className="text-base font-extrabold text-ink">Phân bổ Job Cards theo trạng thái</h3>
              <div className="mt-5 space-y-4">
                {workshopJobStatusEntries.length === 0 ? (
                  <p className="text-xs text-muted">Chưa có Job Card trong khoảng thời gian này.</p>
                ) : (
                  workshopJobStatusEntries.map((item) => {
                    const widthPct =
                      item.value > 0 ? Math.max((item.value / maxJobCardCount) * 100, 4) : 0;
                    return (
                      <div key={item.key}>
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="font-mono font-bold text-ink">{item.label}</span>
                          <span className="font-mono font-bold text-ink">
                            {item.value}{' '}
                            <span className="font-normal text-muted">({item.pct.toFixed(1)}%)</span>
                          </span>
                        </div>
                        <div className="mt-1.5 h-3.5 w-full overflow-hidden rounded-full bg-mist">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${widthPct}%`, backgroundColor: item.color }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            <DonutBreakdownCard
              title="Tỷ lệ trạng thái Job Cards"
              subtitle="Cơ cấu lệnh sửa chữa trong xưởng"
              centerLabel="Job Cards"
              centerValue={String(workshopData?.totalJobCards ?? 0)}
              segments={workshopJobStatusEntries}
            />
          </div>
        </>
      )}

      {/* VIEW: PARTS BRANCH */}
      {branch === 'parts' && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Tổng Doanh thu Phụ tùng</span>
              <p className="mt-2 text-2xl font-extrabold text-amber-700">{formatVnd(partsRevenue)}</p>
              <p className="mt-1 text-xs text-muted">
                {partsData?.count ?? 0} chứng từ · Chiếm{' '}
                {total3SRevenue > 0 ? ((partsRevenue / total3SRevenue) * 100).toFixed(1) : '0.0'}% tổng 3S
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Bán tại quầy</span>
              <p className="mt-2 text-2xl font-extrabold text-ink">
                {formatVnd(num(partsData?.counter.amount))}
              </p>
              <p className="mt-1 text-xs text-muted">{partsData?.counter.count ?? 0} phiếu bán lẻ</p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Khách đến nhận</span>
              <p className="mt-2 text-2xl font-extrabold text-emerald-700">
                {formatVnd(num(partsData?.pickup.amount))}
              </p>
              <p className="mt-1 text-xs text-muted">{partsData?.pickup.count ?? 0} đơn hoàn tất</p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
              <span className="text-xs font-semibold text-muted">Đơn lắp đặt</span>
              <p className="mt-2 text-2xl font-extrabold text-violet-700">
                {formatVnd(num(partsData?.service.amount))}
              </p>
              <p className="mt-1 text-xs text-muted">{partsData?.service.count ?? 0} đơn hoàn tất</p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            <section className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
              <h3 className="text-base font-extrabold text-ink">So sánh 3 kênh doanh thu Phụ tùng</h3>
              <div className="mt-5 space-y-5">
                {partsChannels.map((ch) => {
                  const widthPct =
                    ch.value > 0 ? Math.max((ch.value / maxPartsChannelRevenue) * 100, 3) : 0;
                  return (
                    <div key={ch.key}>
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-bold text-ink">{ch.label}</span>
                        <span className="font-mono font-bold text-ink">
                          {formatVnd(ch.value)}{' '}
                          <span className="font-normal text-muted">({ch.pct.toFixed(1)}%)</span>
                        </span>
                      </div>
                      <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-mist">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${widthPct}%`, backgroundColor: ch.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <DonutBreakdownCard
              title="Cơ cấu tỷ trọng Phụ tùng"
              subtitle="Tỷ lệ đóng góp theo từng kênh xuất/bán"
              centerLabel="Phụ tùng"
              centerValue={formatShortVnd(partsRevenue)}
              segments={partsChannels}
            />
          </div>
        </>
      )}
    </div>
  );
}
