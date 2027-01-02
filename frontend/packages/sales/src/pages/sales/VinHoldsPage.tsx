import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { normalizeRole, useAuth } from '@mekong/auth';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useSalesBasePath } from './sales-navigation';
import { VinVehiclePhoto } from './VinVehiclePhoto';
import { isCurrentApprovedQuotation, newContractPath } from './sales-contract-links';
import {
  Ban,
  CarFront,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  History,
  Search,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SearchInput,
  StatCard,
  buttonClass,
  formatDateTime,
} from '@mekong/ui';
import type {
  LeadAssignee,
  LeadListFilters,
  LeadResponse,
} from '../../features/sales/types';
import { listAllLeads, listLeadAssignees } from '../../features/sales/services/leads';
import { listAllSalesContracts } from '../../features/sales/services/customer-sales';
import { isContractDraftReservation } from '../../features/sales/services/contracts';
import { listQuotations } from '../../features/sales/services/quotations';
import { SalesApiError } from '../../features/sales/services/sales-api';
import {
  cancelVinReservation,
  createVinReservation,
  extendVinReservation,
  listVinInventory,
  listVinReservations,
} from '../../features/sales/services/vin-reservations';
import type {
  VinHoldType,
  VinInventoryItem,
  VinReservationResponse,
  VinReservationStatus,
} from '../../features/sales/services/vin-reservations';

type PageTab = 'INVENTORY' | 'RESERVATIONS';
type ReservationFilter = 'ALL' | 'ACTIVE' | 'SOON' | 'EXPIRED' | 'CONVERTED' | 'CANCELLED';
type InventoryStatusFilter =
  | 'ALL'
  | 'IN_WAREHOUSE'
  | 'DISPLAY'
  | 'INCOMING'
  | 'HOLD'
  | 'TEST_DRIVE'
  | 'SOLD'
  | 'DELIVERED';

const INVENTORY_PAGE_SIZE = 5;
const SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

const leadFilters: LeadListFilters = {
  page: 1,
  pageSize: 100,
  q: '',
  status: '',
  source: '',
  priority: '',
  overdue: false,
  sort: 'createdAt,desc',
};

function isActive(hold: VinReservationResponse, now: number): boolean {
  return hold.status === 'LOCKED' ||
    (hold.status === 'PENDING_DEPOSIT' && !isExpired(hold, now));
}

function isExpired(hold: VinReservationResponse, now: number): boolean {
  return hold.status === 'EXPIRED' ||
    (hold.status === 'PENDING_DEPOSIT' && new Date(hold.expiresAt).getTime() <= now);
}

function isExpiringSoon(hold: VinReservationResponse, now: number): boolean {
  const expiry = new Date(hold.expiresAt).getTime();
  return hold.status === 'PENDING_DEPOSIT' && expiry > now && expiry - now <= SOON_WINDOW_MS;
}

function isAwaitingDeposit(hold: VinReservationResponse, now: number): boolean {
  return hold.status === 'PENDING_DEPOSIT' && Date.parse(hold.expiresAt) > now;
}

function DepositGuidance() {
  return (
    <p className="mt-1 text-[10px] leading-4 text-amber-800">
      Có thể lập hợp đồng nháp. Chờ Thu ngân xác nhận cọc tại <code>/staff/finance/sales</code> trước khi xác minh ký.
    </p>
  );
}

function customerName(lead?: LeadResponse): string {
  return lead?.customer?.fullName ?? lead?.contactFullName ?? lead?.leadCode ?? 'Chưa có thông tin khách';
}

function inventoryState(vehicle: VinInventoryItem): {
  label: string;
  tone: 'neutral' | 'warn' | 'success' | 'danger' | 'brand';
} {
  if (vehicle.canReserveStockHold || vehicle.canReservePreOrder) {
    return { label: 'Còn xe', tone: 'success' };
  }
  if (vehicle.hasActiveReservation) return { label: 'Đã giữ', tone: 'warn' };
  if (vehicle.hasContract || vehicle.status === 'SOLD' || vehicle.status === 'DELIVERED') {
    return { label: 'Đã giao dịch', tone: 'neutral' };
  }
  return { label: 'Không khả dụng', tone: 'danger' };
}

function inventoryStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    INCOMING: 'Đang về',
    IN_WAREHOUSE: 'Trong kho',
    DISPLAY: 'Trưng bày',
    HOLD: 'Đang giữ',
    TEST_DRIVE: 'Xe lái thử',
    SOLD: 'Đã bán',
    DELIVERED: 'Đã giao',
  };
  return labels[status] ?? status;
}

function reservationStatus(hold: VinReservationResponse, now: number): {
  label: string;
  tone: 'neutral' | 'warn' | 'success' | 'danger' | 'brand';
} {
  const labels: Record<VinReservationStatus, { label: string; tone: 'neutral' | 'warn' | 'success' | 'danger' | 'brand' }> = {
    PENDING_DEPOSIT: { label: 'Chờ đặt cọc', tone: 'warn' },
    LOCKED: { label: 'Đang giữ', tone: 'success' },
    EXPIRED: { label: 'Hết hạn', tone: 'neutral' },
    CANCELLED: { label: 'Đã giải phóng', tone: 'danger' },
    CONVERTED_CONTRACT: { label: 'Đã chuyển hợp đồng', tone: 'brand' },
  };
  if (hold.status === 'EXPIRED') return labels.EXPIRED;
  if (isExpired(hold, now)) return { label: 'Quá hạn', tone: 'danger' };
  if (isExpiringSoon(hold, now)) return { label: 'Sắp hết hạn', tone: 'warn' };
  return labels[hold.status];
}

function holdTypeLabel(holdType: VinHoldType): string {
  return holdType === 'PRE_ORDER_INCOMING' ? 'Xe đang về' : 'Xe có sẵn';
}

function remainingText(hold: VinReservationResponse, now: number): string {
  if (hold.status === 'LOCKED') return 'Đã khóa cọc';
  const remaining = new Date(hold.expiresAt).getTime() - now;
  if (remaining <= 0) return 'Đã quá hạn';
  const minutes = Math.floor(remaining / 60_000);
  const days = Math.floor(minutes / (24 * 60));
  const hours = Math.floor((minutes % (24 * 60)) / 60);
  const restMinutes = minutes % 60;
  if (days) return `Còn ${days} ngày ${hours} giờ`;
  if (hours) return `Còn ${hours} giờ ${restMinutes} phút`;
  return `Còn ${Math.max(1, restMinutes)} phút`;
}

function errorText(error: unknown, fallback: string): string {
  if (error instanceof SalesApiError) {
    const knownMessages: Record<string, string> = {
      LEAD_NOT_ELIGIBLE_FOR_RESERVATION: 'Lead này chưa đủ điều kiện giữ VIN.',
      QUOTATION_NOT_APPROVED: 'Báo giá chưa được phê duyệt.',
      QUOTATION_EXPIRED: 'Báo giá đã hết hạn.',
      QUOTATION_ALREADY_HAS_ACTIVE_RESERVATION: 'Báo giá đã có lượt giữ VIN đang hoạt động.',
      VIN_ALREADY_RESERVED: 'VIN đã được giữ bởi một lượt khác.',
      VEHICLE_NOT_AVAILABLE_FOR_RESERVATION: 'Xe hiện không đủ điều kiện để giữ VIN.',
      VEHICLE_NOT_FOUND: 'Không tìm thấy xe theo VIN đã chọn.',
      VEHICLE_SERVICE_UNAVAILABLE: 'Không thể xác minh tình trạng xe lúc này.',
      VIN_RESERVATION_LOCK_TIMEOUT: 'VIN đang được xử lý. Vui lòng thử lại.',
      RESERVATION_EXPIRED: 'Lượt giữ VIN đã hết hạn.',
      RESERVATION_EXTENSION_LIMIT_EXCEEDED: 'Thời gian gia hạn vượt quá giới hạn cho phép.',
      RESERVATION_STATUS_TRANSITION_INVALID: 'Lượt giữ VIN không còn ở trạng thái cho phép thao tác.',
      RESERVATION_HAS_CONTRACT: 'Không thể giải phóng VIN đã gắn với hợp đồng.',
      RESERVATION_NOT_FOUND: 'Không tìm thấy lượt giữ VIN.',
      QUOTATION_NOT_FOUND: 'Không tìm thấy báo giá.',
    };
    if (error.code && knownMessages[error.code]) return knownMessages[error.code];
  }
  return error instanceof Error ? error.message : fallback;
}

function VinVehicleSummary({ vehicle }: { vehicle: VinInventoryItem }) {
  const state = inventoryState(vehicle);
  return (
    <div className="space-y-4">
      <div className="grid items-center gap-4 rounded-xl bg-slate-50 p-4 min-[480px]:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
        <VinVehiclePhoto vehicle={vehicle} />
        <div>
          <Badge tone={state.tone}>{state.label}</Badge>
          <h3 className="mt-2 text-base font-extrabold text-ink">{vehicle.modelName}</h3>
          <p className="mt-0.5 text-xs text-muted">{vehicle.variantName}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
        <div>
          <dt className="text-muted">VIN</dt>
          <dd className="mt-1 break-all font-mono font-bold text-ink">{vehicle.vin}</dd>
        </div>
        <div>
          <dt className="text-muted">Màu ngoại thất</dt>
          <dd className="mt-1 font-semibold text-ink">{vehicle.color}</dd>
        </div>
        <div>
          <dt className="text-muted">Trạng thái kho</dt>
          <dd className="mt-1 font-semibold text-ink">{inventoryStatusLabel(vehicle.status)}</dd>
        </div>
        <div>
          <dt className="text-muted">PDI</dt>
          <dd className="mt-1 font-semibold text-ink">{vehicle.pdiStatus}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-muted">Vị trí</dt>
          <dd className="mt-1 font-semibold text-ink">{vehicle.location}</dd>
        </div>
      </dl>
    </div>
  );
}

function ReservationDetails({
  hold,
  lead,
  vehicle,
  staffName,
  canCancel,
  canExtend,
  contractPath,
  now,
  onCancel,
  onExtend,
  onClose,
}: {
  hold: VinReservationResponse;
  lead?: LeadResponse;
  vehicle?: VinInventoryItem;
  staffName: string;
  canCancel: boolean;
  canExtend: boolean;
  contractPath?: string;
  now: number;
  onCancel: () => void;
  onExtend: () => void;
  onClose: () => void;
}) {
  const status = reservationStatus(hold, now);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="vin-reservation-detail-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-wide text-brand-700">
              {hold.id.slice(0, 8)}
            </p>
            <h2 id="vin-reservation-detail-title" className="mt-1 text-[17px] font-extrabold text-ink">
              Chi tiết giữ VIN
            </h2>
          </div>
          <button type="button" aria-label="Đóng" onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-slate-100">
            <X size={18} />
          </button>
        </header>
        <div className="space-y-4 p-5">
          {vehicle && <VinVehicleSummary vehicle={vehicle} />}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
            <div>
              {!vehicle && <p className="break-all font-mono text-[13px] font-extrabold text-ink">{hold.vin}</p>}
              <p className="text-xs font-semibold text-ink">{holdTypeLabel(hold.holdType)}</p>
              {!vehicle && <p className="mt-1 text-[10px] text-muted">Chưa tải được thông tin xe từ kho.</p>}
            </div>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div>
              <dt className="text-[10px] font-semibold text-muted">Khách hàng / Lead</dt>
              <dd className="mt-1 text-[12px] font-bold text-ink">{customerName(lead)}</dd>
              <dd className="mt-0.5 text-[10px] text-muted">{lead?.leadCode ?? hold.leadId}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold text-muted">Nhân viên giữ</dt>
              <dd className="mt-1 text-[12px] font-bold text-ink">{staffName}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold text-muted">Bắt đầu giữ</dt>
              <dd className="mt-1 text-[11px] text-ink">{formatDateTime(hold.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold text-muted">Hết hạn theo backend</dt>
              <dd className="mt-1 text-[11px] font-bold text-ink">{formatDateTime(hold.expiresAt)}</dd>
            </div>
            {hold.quotationId ? (
              <div>
                <dt className="text-[10px] font-semibold text-muted">Mã báo giá liên kết</dt>
                <dd className="mt-1 font-mono text-[11px] text-ink">{hold.quotationId}</dd>
              </div>
            ) : null}
            {hold.note ? (
              <div className="sm:col-span-2">
                <dt className="text-[10px] font-semibold text-muted">Ghi chú</dt>
                <dd className="mt-1 whitespace-pre-wrap text-[11px] text-ink">{hold.note}</dd>
              </div>
            ) : null}
            {hold.releaseReason ? (
              <div className="sm:col-span-2">
                <dt className="text-[10px] font-semibold text-muted">Lý do giải phóng</dt>
                <dd className="mt-1 text-[11px] text-ink">{hold.releaseReason}</dd>
              </div>
            ) : null}
          </dl>
          {isAwaitingDeposit(hold, now) && <DepositGuidance />}
          {canCancel || canExtend || contractPath ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              {contractPath && <Link to={contractPath} className={buttonClass('primary', 'sm')}>Tạo hợp đồng</Link>}
              {canExtend ? (
                <Button type="button" size="sm" variant="outline" onClick={onExtend}>
                  Gia hạn VIN
                </Button>
              ) : null}
              {canCancel ? (
              <Button type="button" size="sm" variant="outline" onClick={onCancel}>
                <Ban size={14} /> Giải phóng VIN
              </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function CancelReservationDialog({
  hold,
  isPending,
  error,
  onClose,
  onConfirm,
}: {
  hold: VinReservationResponse;
  isPending: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="vin-release-dialog-title"
        className="w-full max-w-lg rounded-2xl border border-line bg-white shadow-2xl"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onConfirm(reason.trim());
          }}
        >
          <header className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <p className="font-mono text-[10px] font-bold text-brand-700">{hold.vin}</p>
              <h2 id="vin-release-dialog-title" className="mt-1 text-[16px] font-extrabold text-ink">
                Giải phóng VIN
              </h2>
            </div>
            <button type="button" aria-label="Đóng" onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-slate-100">
              <X size={18} />
            </button>
          </header>
          <div className="space-y-3 p-5">
            {error ? (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                {error}
              </p>
            ) : null}
            <label className="block text-[11px] font-bold text-ink">
              Lý do <span className="font-normal text-muted">(không bắt buộc)</span>
              <textarea
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className="mt-1.5 min-h-24 w-full rounded-xl border border-line px-3 py-2 text-[12px] font-normal text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
            </label>
          </div>
          <footer className="flex justify-end gap-2 border-t border-line px-5 py-4">
            <Button type="button" size="sm" variant="outline" onClick={onClose}>Quay lại</Button>
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? 'Đang xử lý…' : 'Xác nhận giải phóng'}
            </Button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function ExtendReservationDialog({
  hold,
  isPending,
  error,
  onClose,
  onConfirm,
}: {
  hold: VinReservationResponse;
  isPending: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (minutes: number) => void;
}) {
  const [minutes, setMinutes] = useState(60);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="vin-extend-dialog-title"
        className="w-full max-w-lg rounded-2xl border border-line bg-white shadow-2xl"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onConfirm(minutes);
          }}
        >
          <header className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <p className="font-mono text-[10px] font-bold text-brand-700">{hold.vin}</p>
              <h2 id="vin-extend-dialog-title" className="mt-1 text-[16px] font-extrabold text-ink">
                Gia hạn giữ VIN
              </h2>
            </div>
            <button type="button" aria-label="Đóng" onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-slate-100">
              <X size={18} />
            </button>
          </header>
          <div className="space-y-3 p-5">
            {error ? (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                {error}
              </p>
            ) : null}
            <label className="block text-[11px] font-bold text-ink">
              Gia hạn thêm (phút)
              <input
                type="number"
                min={1}
                max={4320}
                step={1}
                required
                value={minutes}
                onChange={(event) => setMinutes(Number(event.target.value))}
                className="mt-1.5 h-11 w-full rounded-xl border border-line px-3 text-[12px] outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
            </label>
            <p className="text-[10px] leading-5 text-muted">
              Backend sẽ xác nhận giới hạn gia hạn và tổng thời gian giữ theo chính sách.
            </p>
          </div>
          <footer className="flex justify-end gap-2 border-t border-line px-5 py-4">
            <Button type="button" size="sm" variant="outline" onClick={onClose}>Quay lại</Button>
            <Button type="submit" size="sm" disabled={isPending || !Number.isInteger(minutes) || minutes < 1 || minutes > 4320}>
              {isPending ? 'Đang gia hạn…' : 'Xác nhận gia hạn'}
            </Button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export function VinHoldsPage() {
  const salesBasePath = useSalesBasePath();
  const { key: locationKey } = useLocation();
  const [searchParams] = useSearchParams();
  const requestedQuotationId = searchParams.get('quotationId');
  const tabsId = useId();
  const handledQuotationLink = useRef<string | null>(null);
  const { session, user } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken ?? '';
  const apiReady = Boolean(accessToken && !accessToken.startsWith('demo.'));
  const roles = (user?.roles ?? []).map(normalizeRole);
  const isManager = roles.includes('SALES_MANAGER');
  const isGeneralManager = roles.includes('GENERAL_MANAGER');
  const canViewTeamDetails = isManager || isGeneralManager;
  const canSeeAll = isManager || roles.includes('GENERAL_MANAGER') || roles.includes('FINANCE_CASHIER');
  const canWrite = roles.includes('CAR_SALES_STAFF') || isManager;

  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState<PageTab>(isManager ? 'RESERVATIONS' : 'INVENTORY');
  const defaultReservationFilter = requestedQuotationId ? 'ALL' : 'ACTIVE';
  const [reservationFilter, setReservationFilter] = useState<ReservationFilter>(defaultReservationFilter);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [managerSearch, setManagerSearch] = useState('');
  const [managerLeadId, setManagerLeadId] = useState('');
  const [managerModelId, setManagerModelId] = useState('');
  const [managerVariantId, setManagerVariantId] = useState('');
  const [managerFromDate, setManagerFromDate] = useState('');
  const [managerToDate, setManagerToDate] = useState('');
  const [inventorySearch, setInventorySearch] = useState('');
  const [modelFilter, setModelFilter] = useState('');
  const [variantFilter, setVariantFilter] = useState('');
  const [inventoryStatusFilter, setInventoryStatusFilter] = useState<InventoryStatusFilter>('ALL');
  const [inventoryPage, setInventoryPage] = useState(1);
  const [expandedVin, setExpandedVin] = useState<string | null>(null);
  const [selectedVin, setSelectedVin] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [selectedQuotationId, setSelectedQuotationId] = useState('');
  const [note, setNote] = useState('');
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createdHold, setCreatedHold] = useState<VinReservationResponse | null>(null);
  const [selectedHoldId, setSelectedHoldId] = useState<string | null>(null);
  const [cancelingHoldId, setCancelingHoldId] = useState<string | null>(null);
  const [extendingHoldId, setExtendingHoldId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [invalidQuotationLink, setInvalidQuotationLink] = useState<string>();

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const inventoryQuery = useQuery({
    queryKey: ['sales', 'vin-inventory', user?.id],
    queryFn: ({ signal }) => listVinInventory(accessToken, signal),
    enabled: apiReady,
    staleTime: 30_000,
  });
  const reservationsQuery = useQuery({
    queryKey: ['sales', 'vin-reservations', user?.id, selectedStaffId],
    queryFn: ({ signal }) =>
      listVinReservations(accessToken, isManager && selectedStaffId ? selectedStaffId : undefined, signal),
    enabled: apiReady,
    staleTime: 20_000,
    refetchInterval: apiReady ? 60_000 : false,
  });
  const leadsQuery = useQuery({
    queryKey: ['sales', 'vin-hold-leads', user?.id],
    queryFn: () => listAllLeads(leadFilters, accessToken),
    enabled: apiReady && (canWrite || isGeneralManager),
    staleTime: 30_000,
  });
  const quotationsQuery = useQuery({
    queryKey: ['sales', 'vin-hold-approved-quotes', user?.id],
    queryFn: ({ signal }) => listQuotations(accessToken, signal),
    enabled: apiReady && canWrite,
    staleTime: 30_000,
  });
  const staffQuery = useQuery({
    queryKey: ['sales', 'vin-hold-staff', user?.id],
    queryFn: () => listLeadAssignees(accessToken),
    enabled: apiReady && canViewTeamDetails,
    staleTime: 5 * 60 * 1000,
  });

  const inventory = useMemo(() => inventoryQuery.data ?? [], [inventoryQuery.data]);
  const reservableVehicles = useMemo(
    () => inventory.filter((vehicle) => vehicle.canReserveStockHold || vehicle.canReservePreOrder),
    [inventory],
  );
  const holds = useMemo(() => reservationsQuery.data?.items ?? [], [reservationsQuery.data]);
  const contractsQuery = useQuery({
    queryKey: ['sales', 'contracts', 'quotation-links', user?.id],
    queryFn: () => listAllSalesContracts(accessToken),
    enabled: apiReady && canWrite && holds.some((hold) => isContractDraftReservation(hold, now)),
  });
  const usedReservations = new Set(contractsQuery.data?.items.map((contract) => contract.reservationId) ?? []);
  const selectedHold = holds.find((hold) => hold.id === selectedHoldId) ?? null;
  const cancelingHold = holds.find((hold) => hold.id === cancelingHoldId) ?? null;
  const extendingHold = holds.find((hold) => hold.id === extendingHoldId) ?? null;
  const leads = useMemo(() => leadsQuery.data?.items ?? [], [leadsQuery.data]);
  const quotations = useMemo(() => quotationsQuery.data?.items ?? [], [quotationsQuery.data]);
  const leadsById = useMemo(() => new Map(leads.map((lead) => [lead.id, lead])), [leads]);
  const inventoryByVin = useMemo(() => new Map(inventory.map((vehicle) => [vehicle.vin, vehicle])), [inventory]);
  const staffNames = useMemo(
    () => new Map((staffQuery.data ?? []).map((staff: LeadAssignee) => [staff.id, staff.name])),
    [staffQuery.data],
  );

  const linkedHolds = requestedQuotationId ? holds.filter((hold) => hold.quotationId === requestedQuotationId) : [];
  const linkedHold = linkedHolds.find((hold) => hold.status === 'LOCKED' && isContractDraftReservation(hold, now))
    ?? linkedHolds.find((hold) => isAwaitingDeposit(hold, now))
    ?? linkedHolds.find((hold) => hold.status === 'LOCKED' || hold.status === 'CONVERTED_CONTRACT');
  const linkedQuotation = requestedQuotationId ? quotations.find((quote) => quote.id === requestedQuotationId && (
    isCurrentApprovedQuotation(quote, now) && (isManager || quote.salesStaffId === user?.id)
  )) : undefined;
  const linkedLead = linkedQuotation ? leadsById.get(linkedQuotation.leadId) : undefined;

  useEffect(() => {
    if (!canWrite || !requestedQuotationId || handledQuotationLink.current === locationKey) return;
    if (selectedStaffId) {
      setSelectedStaffId('');
      return;
    }
    if (!reservationsQuery.isSuccess) return;
    if (linkedHold) {
      handledQuotationLink.current = locationKey;
      setTab('RESERVATIONS');
      setReservationFilter('ALL');
      setCreateDialogOpen(false);
      setSelectedHoldId(linkedHold.id);
      return;
    }
    if (!quotationsQuery.isSuccess || !leadsQuery.isSuccess) return;

    handledQuotationLink.current = locationKey;
    if (!linkedQuotation || !linkedLead || linkedLead.status === 'WON' || linkedLead.status === 'LOST') {
      setInvalidQuotationLink(locationKey);
      return;
    }
    setTab('INVENTORY');
    setSelectedHoldId(null);
    setSelectedVin('');
    setSelectedLeadId(linkedQuotation.leadId);
    setSelectedQuotationId(linkedQuotation.id);
    setNote('');
    setActionError('');
    setCreateDialogOpen(true);
  }, [canWrite, leadsQuery.isSuccess, linkedHold, linkedLead, linkedQuotation, locationKey, quotationsQuery.isSuccess,
    requestedQuotationId, reservationsQuery.isSuccess, selectedStaffId]);

  const filteredInventory = useMemo(() => {
    const needle = inventorySearch.trim().toLocaleLowerCase();
    return inventory.filter((vehicle) => {
      const matchesSearch =
        !needle ||
        vehicle.vin.toLocaleLowerCase().includes(needle) ||
        vehicle.modelName.toLocaleLowerCase().includes(needle) ||
        vehicle.variantName.toLocaleLowerCase().includes(needle) ||
        vehicle.color.toLocaleLowerCase().includes(needle);
      return (
        matchesSearch &&
        (!modelFilter || String(vehicle.modelId) === modelFilter) &&
        (!variantFilter || String(vehicle.variantId) === variantFilter) &&
        (inventoryStatusFilter === 'ALL' || vehicle.status === inventoryStatusFilter)
      );
    });
  }, [inventory, inventorySearch, inventoryStatusFilter, modelFilter, variantFilter]);

  const modelOptions = useMemo(
    () => Array.from(new Map(inventory.map((vehicle) => [vehicle.modelId, vehicle.modelName])).entries())
      .sort((left, right) => left[1].localeCompare(right[1], 'vi')),
    [inventory],
  );
  const variantOptionList = useMemo(() => {
    const variants = new Map<number, string>();
    inventory
      .filter((vehicle) => !modelFilter || String(vehicle.modelId) === modelFilter)
      .forEach((vehicle) => variants.set(vehicle.variantId, vehicle.variantName));
    return Array.from(variants.entries()).sort((left, right) =>
      left[1].localeCompare(right[1], 'vi'),
    );
  }, [inventory, modelFilter]);
  const managerVariantOptions = useMemo(() => {
    const variants = new Map<number, string>();
    inventory
      .filter((vehicle) => !managerModelId || String(vehicle.modelId) === managerModelId)
      .forEach((vehicle) => variants.set(vehicle.variantId, vehicle.variantName));
    return Array.from(variants.entries()).sort((left, right) =>
      left[1].localeCompare(right[1], 'vi'),
    );
  }, [inventory, managerModelId]);
  const safeInventoryPage = Math.min(
    inventoryPage,
    Math.max(1, Math.ceil(filteredInventory.length / INVENTORY_PAGE_SIZE)),
  );
  const visibleInventory = filteredInventory.slice(
    (safeInventoryPage - 1) * INVENTORY_PAGE_SIZE,
    safeInventoryPage * INVENTORY_PAGE_SIZE,
  );
  const expandedVehicle = visibleInventory.find((vehicle) => vehicle.vin === expandedVin);
  const selectedVehicle = inventory.find((vehicle) => vehicle.vin === selectedVin);
  const selectedLead = leads.find((lead) => lead.id === selectedLeadId);
  const approvedQuotesForSelection = quotations.filter((quotation) => {
    return (
      selectedLeadId &&
      quotation.leadId === selectedLeadId &&
      (!selectedVehicle || quotation.variantId === selectedVehicle.variantId) &&
      isCurrentApprovedQuotation(quotation, now)
    );
  });
  const selectedQuotation = approvedQuotesForSelection.find((quotation) => quotation.id === selectedQuotationId);
  const vinOptions = selectedQuotation
    ? reservableVehicles.filter((vehicle) => vehicle.variantId === selectedQuotation.variantId)
    : reservableVehicles;
  const selectableLeads = leads.filter((lead) => lead.status !== 'WON' && lead.status !== 'LOST');
  const availableCount = inventory.filter(
    (vehicle) => vehicle.canReserveStockHold || vehicle.canReservePreOrder,
  ).length;
  const activeCount = holds.filter((hold) => isActive(hold, now)).length;
  const expiringCount = holds.filter((hold) => isExpiringSoon(hold, now)).length;
  const expiredCount = holds.filter((hold) => isExpired(hold, now)).length;
  const convertedCount = holds.filter((hold) => hold.status === 'CONVERTED_CONTRACT').length;
  const filteredHolds = holds.filter((hold) => {
    const matchesStatus = reservationFilter === 'ALL' ||
      (reservationFilter === 'ACTIVE' && isActive(hold, now)) ||
      (reservationFilter === 'SOON' && isExpiringSoon(hold, now)) ||
      (reservationFilter === 'EXPIRED' && isExpired(hold, now)) ||
      (reservationFilter === 'CONVERTED' && hold.status === 'CONVERTED_CONTRACT') ||
      (reservationFilter === 'CANCELLED' && hold.status === 'CANCELLED');
    if (!matchesStatus) return false;
    if (!isManager) return true;

    const lead = leadsById.get(hold.leadId);
    const vehicle = inventoryByVin.get(hold.vin);
    const needle = managerSearch.trim().toLocaleLowerCase();
    const staffName = staffNames.get(hold.salesStaffId) ?? '';
    const searchMatches = !needle || [
      hold.vin,
      customerName(lead),
      lead?.leadCode ?? '',
      staffName,
      vehicle?.modelName ?? '',
      vehicle?.variantName ?? '',
    ].some((value) => value.toLocaleLowerCase().includes(needle));
    const createdAt = new Date(hold.createdAt).getTime();
    const from = managerFromDate ? new Date(`${managerFromDate}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
    const to = managerToDate ? new Date(`${managerToDate}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;
    return searchMatches &&
      (!managerLeadId || hold.leadId === managerLeadId) &&
      (!managerModelId || String(vehicle?.modelId) === managerModelId) &&
      (!managerVariantId || String(vehicle?.variantId) === managerVariantId) &&
      createdAt >= from && createdAt <= to;
  });

  const createMutation = useMutation({
    mutationFn: (request: {
      vin: string;
      leadId: string;
      quotationId: string;
      holdType: VinHoldType;
      note?: string;
    }) => createVinReservation(request, accessToken),
    onSuccess: async (hold) => {
      setActionError('');
      setActionMessage(`Đã giữ VIN ${hold.vin}.`);
      setCreatedHold(hold);
      setCreateDialogOpen(false);
      setSelectedStaffId('');
      setTab('RESERVATIONS');
      setReservationFilter(defaultReservationFilter);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-reservations', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-inventory', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'contract-candidates', user?.id] }),
      ]);
    },
    onError: (error) => {
      setActionMessage('');
      setActionError(errorText(error, 'Không thể giữ VIN.'));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      cancelVinReservation(id, accessToken, reason || undefined),
    onSuccess: async (hold) => {
      setActionError('');
      setActionMessage(`Đã giải phóng VIN ${hold.vin}.`);
      setCreatedHold(null);
      setCancelingHoldId(null);
      setSelectedHoldId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-reservations', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-inventory', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'contract-candidates', user?.id] }),
      ]);
    },
    onError: (error) => {
      setActionMessage('');
      setActionError(errorText(error, 'Không thể giải phóng VIN.'));
    },
  });

  const extendMutation = useMutation({
    mutationFn: ({ id, minutes }: { id: string; minutes: number }) =>
      extendVinReservation(id, minutes, accessToken),
    onSuccess: async (hold) => {
      setActionError('');
      setActionMessage(`Đã gia hạn giữ VIN ${hold.vin}.`);
      setCreatedHold(null);
      setSelectedHoldId(hold.id);
      setExtendingHoldId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-reservations', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'contract-candidates', user?.id] }),
      ]);
    },
    onError: (error) => {
      setActionMessage('');
      setActionError(errorText(error, 'Không thể gia hạn giữ VIN.'));
    },
  });

  const canCancel = (hold: VinReservationResponse) =>
    canWrite &&
    ((hold.status === 'PENDING_DEPOSIT' && (isManager || hold.salesStaffId === user?.id)) ||
      (isManager && hold.status === 'LOCKED'));
  const canExtend = (hold: VinReservationResponse) =>
    isManager && isActive(hold, now) && new Date(hold.expiresAt).getTime() > now;

  const contractPathFor = (hold: VinReservationResponse) => (
    canWrite && (isManager || hold.salesStaffId === user?.id) && isContractDraftReservation(hold, now)
      && quotations.some((quote) => quote.id === hold.quotationId && quote.leadId === hold.leadId
        && isCurrentApprovedQuotation(quote, now))
      && contractsQuery.isSuccess && !usedReservations.has(hold.id)
      ? newContractPath(salesBasePath, hold)
      : undefined
  );

  const closeCreateDialog = () => {
    setCreateDialogOpen(false);
    setActionError('');
    createMutation.reset();
  };
  const closeCancelDialog = () => {
    setCancelingHoldId(null);
    setActionError('');
    cancelMutation.reset();
  };
  const closeExtendDialog = () => {
    setExtendingHoldId(null);
    setActionError('');
    extendMutation.reset();
  };

  const tabs: { id: PageTab; label: string; count?: number }[] = [
    { id: 'INVENTORY', label: 'Tìm xe', count: inventoryQuery.isError ? undefined : inventory.length },
    { id: 'RESERVATIONS', label: isManager ? 'Đội ngũ đang giữ' : 'VIN đã giữ', count: reservationsQuery.isError ? undefined : holds.length },
  ];
  const statusFilters: { id: ReservationFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'Tất cả', count: holds.length },
    { id: 'ACTIVE', label: 'Đang giữ', count: activeCount },
    { id: 'SOON', label: 'Sắp hết hạn', count: expiringCount },
    { id: 'EXPIRED', label: 'Hết hạn', count: expiredCount },
    { id: 'CONVERTED', label: 'Đã lập HĐ', count: convertedCount },
    { id: 'CANCELLED', label: 'Đã giải phóng', count: holds.filter((hold) => hold.status === 'CANCELLED').length },
  ];

  function switchTab(nextTab: PageTab) {
    if (nextTab === tab) return;
    setTab(nextTab);
    setExpandedVin(null);
    if (nextTab === 'RESERVATIONS') setReservationFilter(defaultReservationFilter);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentTab: PageTab) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const nextTab = event.key === 'Home' ? 'INVENTORY'
      : event.key === 'End' ? 'RESERVATIONS'
      : currentTab === 'INVENTORY' ? 'RESERVATIONS' : 'INVENTORY';
    event.preventDefault();
    switchTab(nextTab);
    document.getElementById(`${tabsId}-${nextTab}-tab`)?.focus();
  }

  const resetInventoryPage = () => {
    setInventoryPage(1);
    setExpandedVin(null);
  };

  const openCreateReservation = (vin = '') => {
    handledQuotationLink.current = locationKey;
    setSelectedVin(vin);
    setSelectedLeadId('');
    setSelectedQuotationId('');
    setCreatedHold(null);
    setNote('');
    setActionError('');
    setActionMessage('');
    createMutation.reset();
    setCreateDialogOpen(true);
  };

  const submitHold = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedVehicle || !selectedLead || !selectedQuotation) return;
    if (!selectedVehicle.canReserveStockHold && !selectedVehicle.canReservePreOrder) return;
    const holdType: VinHoldType =
      selectedVehicle.status === 'INCOMING' ? 'PRE_ORDER_INCOMING' : 'STOCK_HOLD';
    setActionError('');
    setActionMessage('');
    createMutation.mutate({
      vin: selectedVehicle.vin,
      leadId: selectedLead.id,
      quotationId: selectedQuotation.id,
      holdType,
      ...(note.trim() ? { note: note.trim() } : {}),
    });
  };

  const inventoryStat = !apiReady || inventoryQuery.isLoading || inventoryQuery.isError
    ? '—'
    : availableCount;
  const activeStat = !apiReady || reservationsQuery.isLoading || reservationsQuery.isError
    ? '—'
    : activeCount;
  const expiringStat = !apiReady || reservationsQuery.isLoading || reservationsQuery.isError
    ? '—'
    : expiringCount;
  const expiredStat = !apiReady || reservationsQuery.isLoading || reservationsQuery.isError
    ? '—'
    : expiredCount;
  const convertedStat = !apiReady || reservationsQuery.isLoading || reservationsQuery.isError
    ? '—'
    : convertedCount;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={isManager ? 'Kinh doanh · Quản lý đội ngũ' : 'Kinh doanh · Sales'}
        title={isManager ? 'Giữ VIN – Quản lý kinh doanh' : 'Giữ VIN'}
        sub={isManager
          ? 'Theo dõi VIN nhân viên đang giữ, khách hàng, thời hạn và tình trạng xử lý của toàn đội.'
          : 'Tra cứu xe trong kho, chọn Lead và tạo lượt giữ VIN theo điều kiện backend.'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isManager ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => switchTab('INVENTORY')}
              >
                <CarFront size={15} /> Tồn kho khả dụng
              </Button>
            ) : canWrite ? (
              <Button
                type="button"
                onClick={() => openCreateReservation()}
              >
                <CarFront size={15} /> Giữ VIN cho khách
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                switchTab('RESERVATIONS');
                setActionError('');
              }}
            >
              <History size={15} /> {isManager ? 'Đội ngũ đang giữ' : 'VIN đã giữ'}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {isManager ? (
          <>
            <StatCard
              label="VIN đang giữ"
              value={activeStat}
              hint={selectedStaffId ? 'Nhân viên đang lọc' : 'Toàn đội'}
              tone="brand"
              icon={<CheckCircle2 size={15} />}
            />
            <StatCard
              label="Sắp hết hạn"
              value={expiringStat}
              hint="Trong 24 giờ tới"
              tone="warn"
              icon={<Clock3 size={15} />}
            />
            <StatCard
              label="Đã quá hạn"
              value={expiredStat}
              hint="Theo hạn backend trả về"
              tone="danger"
              icon={<Ban size={15} />}
            />
            <StatCard
              label="Đã chuyển hợp đồng"
              value={convertedStat}
              hint="Theo trạng thái backend"
              tone="neutral"
              icon={<History size={15} />}
            />
          </>
        ) : (
          <>
            <StatCard
              label="VIN đang có sẵn"
              value={inventoryStat}
              hint="Theo trạng thái kho và lượt giữ"
              tone="success"
              icon={<CarFront size={15} />}
            />
            <StatCard
              label="VIN đã giữ"
              value={activeStat}
              hint={canSeeAll ? 'Trong phạm vi quản lý' : 'Của bạn'}
              tone="brand"
              icon={<CheckCircle2 size={15} />}
            />
            <StatCard
              label="Sắp hết hạn"
              value={expiringStat}
              hint="Hết hạn trong 24 giờ"
              tone="warn"
              icon={<Clock3 size={15} />}
            />
            <StatCard
              label="Đã giao dịch"
              value={convertedStat}
              hint="Đã chuyển thành hợp đồng"
              tone="neutral"
              icon={<History size={15} />}
            />
          </>
        )}
      </div>

      {actionMessage ? (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12px] text-emerald-900">
          <p className="font-bold">{actionMessage}</p>
          {createdHold ? (
            <p className="mt-1">
              Mã giữ {createdHold.id.slice(0, 8)} · Bắt đầu {formatDateTime(createdHold.createdAt)} · Hết hạn {formatDateTime(createdHold.expiresAt)}
            </p>
          ) : null}
        </div>
      ) : null}
      {invalidQuotationLink === locationKey && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] text-amber-900">
          Báo giá trong liên kết không còn đủ điều kiện giữ VIN. Hãy chọn báo giá hợp lệ trong biểu mẫu.
        </p>
      )}
      {requestedQuotationId && canWrite && !selectedHold && !createDialogOpen && (leadsQuery.isError || quotationsQuery.isError) && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 p-3 text-[11px] text-amber-900">
          <p>Chưa tải được báo giá hoặc Lead từ liên kết.</p>
          <Button size="sm" variant="outline" onClick={() => {
            if (leadsQuery.isError) void leadsQuery.refetch();
            if (quotationsQuery.isError) void quotationsQuery.refetch();
          }}>Thử lại</Button>
        </div>
      )}
      {actionError && !cancelingHold && !createDialogOpen && !extendingHold ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          {actionError}
        </div>
      ) : null}
      {!apiReady ? (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          Cần đăng nhập Sales API để tải tồn kho và thông tin giữ VIN.
        </div>
      ) : null}
      {inventoryQuery.isError && !createDialogOpen ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          <span>{errorText(inventoryQuery.error, 'Không thể tải tồn kho VIN.')}</span>
          <Button size="sm" variant="outline" onClick={() => void inventoryQuery.refetch()}>Thử lại</Button>
        </div>
      ) : null}
      {reservationsQuery.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          <span>{errorText(reservationsQuery.error, 'Không thể tải danh sách giữ VIN.')}</span>
          <Button size="sm" variant="outline" onClick={() => void reservationsQuery.refetch()}>Thử lại</Button>
        </div>
      ) : null}
      {tab === 'RESERVATIONS' && contractsQuery.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Chưa kiểm tra được hợp đồng của các lượt giữ VIN. Vui lòng tải lại trước khi lập hợp đồng.
          <Button size="sm" variant="outline" onClick={() => void contractsQuery.refetch()}>Tải lại hợp đồng</Button>
        </div>
      )}

      <div role="tablist" aria-label="Tìm xe và lượt giữ VIN" className="flex gap-5 overflow-x-auto border-b border-line">
        {tabs.map(({ id, label, count }) => (
          <button
            key={id}
            id={`${tabsId}-${id}-tab`}
            type="button"
            role="tab"
            aria-label={count === undefined ? label : `${label}, ${count}`}
            aria-selected={tab === id}
            aria-controls={`${tabsId}-${id}-panel`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => switchTab(id)}
            onKeyDown={(event) => handleTabKeyDown(event, id)}
            className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600
              ${tab === id ? 'border-brand-600 font-bold text-brand-700' : 'border-transparent font-semibold text-muted hover:text-ink'}`}
          >
            {label}
            {count !== undefined && (
              <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${tab === id ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-muted'}`}>
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${tabsId}-INVENTORY-panel`} aria-labelledby={`${tabsId}-INVENTORY-tab`} hidden={tab !== 'INVENTORY'}>{tab === 'INVENTORY' && (
        <section
          aria-label="Tìm xe và giữ VIN"
          className={`grid items-start gap-4 ${expandedVehicle ? 'xl:grid-cols-[minmax(0,1.08fr)_minmax(390px,0.92fr)]' : 'grid-cols-1'}`}
        >
          <div className="flex min-w-0 flex-col gap-4">
            <Card className="p-4">
              <div className="mb-3 flex items-center gap-2">
                <Search size={16} className="text-brand-700" />
                <h2 className="text-[13px] font-extrabold text-ink">Tìm kiếm xe trong kho</h2>
              </div>
              <SearchInput
                value={inventorySearch}
                onChange={(value) => {
                  setInventorySearch(value);
                  resetInventoryPage();
                }}
                placeholder="Nhập VIN, dòng xe, phiên bản hoặc màu..."
                className="w-full"
              />
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <label className="text-[10px] font-bold text-muted">
                  Dòng xe
                  <select
                    value={modelFilter}
                    onChange={(event) => {
                      setModelFilter(event.target.value);
                      setVariantFilter('');
                      resetInventoryPage();
                    }}
                    className="mt-1 block h-10 w-full rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-ink"
                  >
                    <option value="">Tất cả dòng xe</option>
                    {modelOptions.map(([id, name]) => (
                      <option key={id} value={String(id)}>{name}</option>
                    ))}
                  </select>
                </label>
                <label className="text-[10px] font-bold text-muted">
                  Phiên bản
                  <select
                    value={variantFilter}
                    onChange={(event) => {
                      setVariantFilter(event.target.value);
                      resetInventoryPage();
                    }}
                    className="mt-1 block h-10 w-full rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-ink"
                  >
                    <option value="">Tất cả phiên bản</option>
                    {variantOptionList.map(([id, name]) => (
                      <option key={id} value={String(id)}>{name}</option>
                    ))}
                  </select>
                </label>
                <label className="text-[10px] font-bold text-muted">
                  Trạng thái kho
                  <select
                    value={inventoryStatusFilter}
                    onChange={(event) => {
                      setInventoryStatusFilter(event.target.value as InventoryStatusFilter);
                      resetInventoryPage();
                    }}
                    className="mt-1 block h-10 w-full rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-ink"
                  >
                    <option value="ALL">Tất cả trạng thái</option>
                    <option value="IN_WAREHOUSE">Trong kho</option>
                    <option value="DISPLAY">Trưng bày</option>
                    <option value="INCOMING">Đang về</option>
                    <option value="HOLD">Đang giữ</option>
                    <option value="TEST_DRIVE">Xe lái thử</option>
                    <option value="SOLD">Đã bán</option>
                    <option value="DELIVERED">Đã giao</option>
                  </select>
                </label>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="border-b border-line px-4 py-3">
                <h2 className="text-[13px] font-extrabold text-ink">Danh sách xe theo dữ liệu kho</h2>
              </div>
              {inventoryQuery.isLoading ? (
                <p className="px-4 py-10 text-center text-[12px] text-muted">Đang tải VIN từ backend…</p>
              ) : visibleInventory.length ? (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[700px] text-left text-[11px]">
                      <thead className="bg-slate-50 text-[9px] font-bold uppercase tracking-wide text-muted">
                        <tr>
                          <th className="px-3 py-3">VIN</th>
                          <th className="px-3 py-3">Dòng xe</th>
                          <th className="px-3 py-3">Phiên bản</th>
                          <th className="px-3 py-3">Màu</th>
                          <th className="px-3 py-3">Trạng thái</th>
                          <th className="sticky right-0 z-10 bg-slate-50 px-3 py-3 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {visibleInventory.map((vehicle) => {
                          const state = inventoryState(vehicle);
                          const canHold = vehicle.canReserveStockHold || vehicle.canReservePreOrder;
                          const expanded = expandedVin === vehicle.vin;
                          return (
                            <tr key={vehicle.vin} className={expanded ? 'bg-brand-50/60' : undefined}>
                              <td className="px-3 py-3 font-mono text-[10px] font-semibold text-ink">{vehicle.vin}</td>
                              <td className="px-3 py-3 font-semibold text-ink">{vehicle.modelName}</td>
                              <td className="px-3 py-3 text-muted">{vehicle.variantName}</td>
                              <td className="px-3 py-3 text-ink">{vehicle.color}</td>
                              <td className="px-3 py-3">
                                <Badge tone={state.tone}>{state.label}</Badge>
                              </td>
                              <td className={`sticky right-0 z-10 px-3 py-3 ${expanded ? 'bg-brand-50' : 'bg-white'}`}>
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    aria-label={`Chi tiết xe ${vehicle.vin}`}
                                    aria-expanded={expanded}
                                    aria-controls={expanded ? 'vin-inventory-preview' : undefined}
                                    onClick={() => setExpandedVin((current) => current === vehicle.vin ? null : vehicle.vin)}
                                  >
                                    Chi tiết <ChevronDown size={13} className={expanded ? 'rotate-180' : undefined} />
                                  </Button>
                                  {canHold && canWrite && (
                                    <Button size="sm" variant="outline" onClick={() => openCreateReservation(vehicle.vin)}>
                                      Giữ VIN
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[10px] text-muted">
                    <span>
                      Hiển thị {(safeInventoryPage - 1) * INVENTORY_PAGE_SIZE + 1}–
                      {Math.min(safeInventoryPage * INVENTORY_PAGE_SIZE, filteredInventory.length)} / {filteredInventory.length} VIN
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label="Trang trước"
                        disabled={safeInventoryPage <= 1}
                        onClick={() => {
                          setExpandedVin(null);
                          setInventoryPage(safeInventoryPage - 1);
                        }}
                      >
                        <ChevronLeft size={14} />
                      </Button>
                      <span className="px-2 tabular-nums">
                        {safeInventoryPage}/{Math.max(1, Math.ceil(filteredInventory.length / INVENTORY_PAGE_SIZE))}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label="Trang sau"
                        disabled={safeInventoryPage >= Math.ceil(filteredInventory.length / INVENTORY_PAGE_SIZE)}
                        onClick={() => {
                          setExpandedVin(null);
                          setInventoryPage(safeInventoryPage + 1);
                        }}
                      >
                        <ChevronRight size={14} />
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={<CarFront size={20} />}
                  title="Không tìm thấy xe"
                  sub={inventory.length ? 'Thử thay đổi từ khóa hoặc bộ lọc.' : 'Kho chưa có dữ liệu VIN.'}
                />
              )}
            </Card>
          </div>
          {expandedVehicle && (
            <section
              id="vin-inventory-preview"
              aria-label={`Chi tiết xe ${expandedVehicle.vin}`}
              className="min-w-0 xl:sticky xl:top-4"
            >
              <Card className="overflow-hidden">
                <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                  <CarFront size={16} className="text-brand-700" />
                  <h2 className="text-[13px] font-extrabold text-ink">Chi tiết xe được chọn</h2>
                </div>
                <div className="p-4">
                  <VinVehicleSummary key={expandedVehicle.vin} vehicle={expandedVehicle} />
                </div>
              </Card>
            </section>
          )}
        </section>
      )}</div>

      <div role="tabpanel" id={`${tabsId}-RESERVATIONS-panel`} aria-labelledby={`${tabsId}-RESERVATIONS-tab`} hidden={tab !== 'RESERVATIONS'}>{tab === 'RESERVATIONS' && (
        <Card className="overflow-hidden">
          <div className="space-y-3 border-b border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Lọc trạng thái giữ VIN" className="flex flex-wrap gap-1.5">
                {statusFilters.map(({ id, label, count }) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={count > 0 ? `${label}, ${count} lượt` : label}
                    aria-pressed={reservationFilter === id}
                    onClick={() => setReservationFilter(id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-brand-600
                      ${reservationFilter === id ? 'border-brand-200 bg-brand-50 text-brand-700' : 'border-line bg-white text-muted hover:bg-slate-50 hover:text-ink'}`}
                  >
                    {label}
                    {count > 0 && (
                      <span className={`rounded-full px-1.5 tabular-nums ${reservationFilter === id ? 'bg-white' : 'bg-slate-100'}`}>
                        {count}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {isManager ? (
                <label className="flex h-8 items-center gap-2 rounded-xl border border-line bg-white px-2.5 text-xs font-semibold text-muted">
                  Nhân viên
                  <select
                    aria-label="Lọc lượt giữ VIN theo nhân viên"
                    value={selectedStaffId}
                    onChange={(event) => setSelectedStaffId(event.target.value)}
                    className="max-w-48 bg-transparent text-[11px] font-bold text-ink outline-none"
                  >
                    <option value="">Toàn đội</option>
                    {(staffQuery.data ?? []).map((staff) => (
                      <option key={staff.id} value={staff.id}>{staff.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            {canViewTeamDetails && staffQuery.isError ? (
              <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Không tải được danh sách nhân viên để lọc lượt giữ.
              </p>
            ) : null}
            {isManager ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted">{filteredHolds.length} / {holds.length} lượt giữ VIN</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedStaffId('');
                      setManagerSearch('');
                      setManagerLeadId('');
                      setManagerModelId('');
                      setManagerVariantId('');
                      setManagerFromDate('');
                      setManagerToDate('');
                      setReservationFilter('ALL');
                    }}
                  >
                    Xóa bộ lọc
                  </Button>
                </div>
                <SearchInput
                  value={managerSearch}
                  onChange={setManagerSearch}
                  placeholder="Tìm VIN, khách hàng, mã Lead, nhân viên hoặc dòng xe..."
                  className="w-full"
                />
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                  <label className="text-[10px] font-bold text-muted">
                    Khách hàng / Lead
                    <select
                      value={managerLeadId}
                      onChange={(event) => setManagerLeadId(event.target.value)}
                      className="mt-1 block h-10 w-full rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-ink"
                    >
                      <option value="">Tất cả khách hàng</option>
                      {leads.map((lead) => (
                        <option key={lead.id} value={lead.id}>{customerName(lead)} · {lead.leadCode}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[10px] font-bold text-muted">
                    Dòng xe
                    <select
                      value={managerModelId}
                      onChange={(event) => {
                        setManagerModelId(event.target.value);
                        setManagerVariantId('');
                      }}
                      className="mt-1 block h-10 w-full rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-ink"
                    >
                      <option value="">Tất cả dòng xe</option>
                      {modelOptions.map(([id, name]) => (
                        <option key={id} value={String(id)}>{name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[10px] font-bold text-muted">
                    Phiên bản
                    <select
                      value={managerVariantId}
                      onChange={(event) => setManagerVariantId(event.target.value)}
                      className="mt-1 block h-10 w-full rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-ink"
                    >
                      <option value="">Tất cả phiên bản</option>
                      {managerVariantOptions.map(([id, name]) => (
                        <option key={id} value={String(id)}>{name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[10px] font-bold text-muted">
                    Từ ngày
                    <input
                      type="date"
                      value={managerFromDate}
                      onChange={(event) => setManagerFromDate(event.target.value)}
                      className="mt-1 block h-10 w-full rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-ink"
                    />
                  </label>
                  <label className="text-[10px] font-bold text-muted">
                    Đến ngày
                    <input
                      type="date"
                      value={managerToDate}
                      onChange={(event) => setManagerToDate(event.target.value)}
                      className="mt-1 block h-10 w-full rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-ink"
                    />
                  </label>
                </div>
              </>
            ) : null}
          </div>
          <section aria-label="Danh sách giữ VIN">
            {reservationsQuery.isLoading ? (
              <p className="px-4 py-10 text-center text-[12px] text-muted">Đang tải các lượt giữ VIN…</p>
            ) : filteredHolds.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-[11px]">
                  <thead className="bg-slate-50 text-[9px] font-bold uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-4 py-3">Mã giữ VIN</th>
                      <th className="px-4 py-3">VIN</th>
                      <th className="px-4 py-3">Dòng xe / phiên bản</th>
                      <th className="px-4 py-3">Khách hàng</th>
                      <th className="px-4 py-3">Nhân viên</th>
                      <th className="px-4 py-3">Ngày giữ</th>
                      <th className="px-4 py-3">Hết hạn</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredHolds.map((hold) => {
                      const status = reservationStatus(hold, now);
                      const vehicle = inventoryByVin.get(hold.vin);
                      const contractPath = contractPathFor(hold);
                      return (
                        <tr key={hold.id}>
                          <td className="px-4 py-3 font-mono text-[10px] text-muted">{hold.id.slice(0, 8)}</td>
                          <td className="px-4 py-3 font-mono text-[10px] font-bold text-ink">{hold.vin}</td>
                          <td className="px-4 py-3">
                            <span className="font-semibold text-ink">{vehicle?.modelName ?? 'Chưa có thông tin xe'}</span>
                            <span className="mt-0.5 block text-[9px] text-muted">{vehicle?.variantName ?? '—'}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-semibold text-ink">{customerName(leadsById.get(hold.leadId))}</span>
                            <span className="mt-0.5 block text-[9px] text-muted">
                              {leadsById.get(hold.leadId)?.leadCode ?? hold.leadId.slice(0, 8)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-ink">
                            {staffNames.get(hold.salesStaffId) ??
                              (hold.salesStaffId === user?.id ? user.displayName : `NV ${hold.salesStaffId.slice(0, 8)}`)}
                          </td>
                          <td className="px-4 py-3 text-muted">{formatDateTime(hold.createdAt)}</td>
                          <td className="px-4 py-3">
                            <span className="text-ink">{formatDateTime(hold.expiresAt)}</span>
                            {isActive(hold, now) ? (
                              <span className={`mt-0.5 block text-[9px] font-bold ${isExpiringSoon(hold, now) ? 'text-amber-700' : 'text-muted'}`}>
                                {remainingText(hold, now)}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={status.tone}>{status.label}</Badge>
                            {isAwaitingDeposit(hold, now) && <DepositGuidance />}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <Button size="sm" variant="outline" onClick={() => setSelectedHoldId(hold.id)}>
                                <Eye size={13} /> Chi tiết
                              </Button>
                              {contractPath && <Link to={contractPath} className={buttonClass('outline', 'sm')}>Tạo hợp đồng</Link>}
                              {canCancel(hold) ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={cancelMutation.isPending}
                                  onClick={() => {
                                    setActionError('');
                                    cancelMutation.reset();
                                    setCancelingHoldId(hold.id);
                                  }}
                                >
                                  <Ban size={13} /> Giải phóng
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={<CarFront size={20} />}
                title="Không có lượt giữ VIN"
                sub={reservationFilter === 'ALL' ? 'Chưa có lượt giữ VIN nào trong dữ liệu backend.' : 'Không có lượt giữ phù hợp với trạng thái này.'}
              />
            )}
          </section>
        </Card>
      )}</div>

      {createDialogOpen && canWrite ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-vin-reservation-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">
                  Kinh doanh · Giữ xe
                </p>
                <h2 id="create-vin-reservation-title" className="mt-1 text-lg font-extrabold text-ink">
                  Tạo giữ VIN cho khách
                </h2>
                <p className="mt-1 text-[11px] text-muted">
                  Chọn VIN đủ điều kiện, khách hàng/Lead và báo giá đã duyệt.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng biểu mẫu giữ VIN"
                onClick={closeCreateDialog}
                className="rounded-lg p-2 text-muted hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </header>

            <form onSubmit={submitHold} className="space-y-5 p-5">
              {inventoryQuery.isError ? (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[11px] text-red-800">
                  <span>
                    Không tải được VIN khả dụng: {errorText(inventoryQuery.error, 'Sales API từ chối yêu cầu.')}
                  </span>
                  <Button type="button" size="sm" variant="outline" onClick={() => void inventoryQuery.refetch()}>
                    Thử tải lại
                  </Button>
                </div>
              ) : null}

              <label className="block text-[11px] font-bold text-ink">
                VIN / Xe <span className="text-red-600">*</span>
                <select
                  required
                  value={selectedVin}
                  disabled={inventoryQuery.isLoading || inventoryQuery.isError || vinOptions.length === 0}
                  onChange={(event) => {
                    setSelectedVin(event.target.value);
                    if (!selectedQuotation) setSelectedQuotationId('');
                  }}
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 text-[12px] font-semibold outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-50 disabled:text-muted"
                >
                  <option value="">
                    {inventoryQuery.isLoading
                      ? 'Đang tải VIN từ kho…'
                      : vinOptions.length
                        ? 'Chọn VIN đủ điều kiện'
                        : selectedQuotation ? 'Không có VIN khả dụng đúng phiên bản báo giá' : 'Không có VIN khả dụng'}
                  </option>
                  {vinOptions.map((vehicle) => (
                    <option key={vehicle.vin} value={vehicle.vin}>
                      {vehicle.vin} · {vehicle.modelName} · {vehicle.variantName} · {vehicle.color}
                    </option>
                  ))}
                </select>
              </label>

              {selectedVehicle ? (
                <div className="grid gap-3 rounded-xl border border-brand-100 bg-brand-50/60 p-4 text-[11px] sm:grid-cols-2">
                  <div>
                    <p className="text-muted">Xe được chọn</p>
                    <p className="mt-1 font-bold text-ink">{selectedVehicle.modelName} · {selectedVehicle.variantName}</p>
                    <p className="mt-0.5 text-muted">{selectedVehicle.color} · {inventoryStatusLabel(selectedVehicle.status)}</p>
                  </div>
                  <div>
                    <p className="text-muted">Loại giữ</p>
                    <p className="mt-1 font-bold text-ink">
                      {selectedVehicle.status === 'INCOMING' ? 'Đặt trước xe đang về' : 'Giữ xe có sẵn'}
                    </p>
                    <p className="mt-0.5 text-muted">Hạn giữ sẽ do backend xác định.</p>
                  </div>
                </div>
              ) : null}

              <label className="block text-[11px] font-bold text-ink">
                Khách hàng / Lead <span className="text-red-600">*</span>
                <select
                  required
                  value={selectedLeadId}
                  disabled={leadsQuery.isLoading || leadsQuery.isError}
                  onChange={(event) => {
                    setSelectedLeadId(event.target.value);
                    setSelectedQuotationId('');
                  }}
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 text-[12px] font-semibold outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-50 disabled:text-muted"
                >
                  <option value="">{leadsQuery.isLoading ? 'Đang tải danh sách khách hàng…' : 'Chọn khách hàng/Lead đang phụ trách'}</option>
                  {selectableLeads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {customerName(lead)} · {lead.leadCode}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[11px] font-bold text-ink">
                Báo giá đã duyệt <span className="text-red-600">*</span>
                <select
                  required
                  value={selectedQuotationId}
                  disabled={
                    !selectedLeadId ||
                    quotationsQuery.isLoading ||
                    quotationsQuery.isError ||
                    approvedQuotesForSelection.length === 0
                  }
                  onChange={(event) => setSelectedQuotationId(event.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 text-[12px] font-semibold outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-50 disabled:text-muted"
                >
                  <option value="">
                    {!selectedLeadId
                        ? 'Chọn khách hàng/Lead trước'
                        : approvedQuotesForSelection.length
                          ? 'Chọn báo giá phù hợp'
                          : 'Không có báo giá đã duyệt phù hợp với khách và phiên bản xe'}
                  </option>
                  {approvedQuotesForSelection.map((quotation) => (
                    <option key={quotation.id} value={quotation.id}>
                      {quotation.quotationCode} · {new Intl.NumberFormat('vi-VN').format(Number(quotation.totalAmount))} ₫
                    </option>
                  ))}
                </select>
              </label>

              {leadsQuery.isError || quotationsQuery.isError ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                  {leadsQuery.isError
                    ? errorText(leadsQuery.error, 'Không thể tải danh sách khách hàng/Lead.')
                    : errorText(quotationsQuery.error, 'Không thể tải báo giá.')}
                </p>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line bg-slate-50 p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-muted">Nhân viên giữ</p>
                  <p className="mt-1 text-[11px] font-bold text-ink">
                    {selectedQuotation
                      ? staffNames.get(selectedQuotation.salesStaffId) ??
                        (selectedQuotation.salesStaffId === user?.id
                          ? user.displayName
                          : `NV ${selectedQuotation.salesStaffId.slice(0, 8)}`)
                      : user?.displayName ?? 'Tài khoản hiện tại'}
                  </p>
                </div>
                <label className="block text-[10px] font-bold text-ink">
                  Ghi chú <span className="font-normal text-muted">(không bắt buộc)</span>
                  <input
                    maxLength={500}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    className="mt-1 block h-10 w-full rounded-xl border border-line bg-white px-3 text-[11px] font-normal outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    placeholder="Thông tin thêm về khách hàng..."
                  />
                </label>
              </div>

              {createMutation.isError ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                  {errorText(createMutation.error, 'Backend không thể giữ VIN này.')}
                </p>
              ) : actionError ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                  {actionError}
                </p>
              ) : null}

              <footer className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
                <Button type="button" variant="outline" onClick={closeCreateDialog}>
                  Hủy
                </Button>
                <Button
                  type="submit"
                  disabled={
                    createMutation.isPending ||
                    !selectedVehicle ||
                    !selectedVehicle.canReserveStockHold && !selectedVehicle.canReservePreOrder ||
                    !selectedLead ||
                    !selectedQuotation ||
                    inventoryQuery.isLoading ||
                    leadsQuery.isLoading ||
                    quotationsQuery.isLoading
                  }
                >
                  {createMutation.isPending ? 'Đang xác nhận với backend…' : 'Xác nhận giữ VIN cho khách'}
                </Button>
              </footer>
            </form>
          </section>
        </div>
      ) : null}
      {selectedHold ? (
        <ReservationDetails
          key={`details-${selectedHold.id}`}
          hold={selectedHold}
          lead={leadsById.get(selectedHold.leadId)}
          vehicle={inventoryByVin.get(selectedHold.vin)}
          staffName={staffNames.get(selectedHold.salesStaffId) ??
            (selectedHold.salesStaffId === user?.id ? user.displayName : `Nhân viên ${selectedHold.salesStaffId.slice(0, 8)}`)}
          canCancel={canCancel(selectedHold)}
          canExtend={canExtend(selectedHold)}
          contractPath={contractPathFor(selectedHold)}
          now={now}
          onCancel={() => {
            setActionError('');
            cancelMutation.reset();
            setCancelingHoldId(selectedHold.id);
          }}
          onExtend={() => {
            setActionError('');
            extendMutation.reset();
            setExtendingHoldId(selectedHold.id);
          }}
          onClose={() => setSelectedHoldId(null)}
        />
      ) : null}
      {extendingHold ? (
        <ExtendReservationDialog
          key={`extend-${extendingHold.id}`}
          hold={extendingHold}
          isPending={extendMutation.isPending}
          error={extendMutation.isError ? actionError : ''}
          onClose={closeExtendDialog}
          onConfirm={(minutes) => extendMutation.mutate({ id: extendingHold.id, minutes })}
        />
      ) : null}
      {cancelingHold ? (
        <CancelReservationDialog
          key={`cancel-${cancelingHold.id}`}
          hold={cancelingHold}
          isPending={cancelMutation.isPending}
          error={cancelMutation.isError ? actionError : ''}
          onClose={closeCancelDialog}
          onConfirm={(reason) => cancelMutation.mutate({ id: cancelingHold.id, reason })}
        />
      ) : null}
    </div>
  );
}
