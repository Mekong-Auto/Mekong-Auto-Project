import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Flame,
  LayoutGrid,
  Power,
  RefreshCw,
  Search,
  Timer,
  UserRound,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  describeWorkshopError,
  getStaffReception,
  getStaffServiceBays,
  getStaffVehicle,
  listStaffJobCards,
  listStaffJobTasks,
  listStaffQuotations,
  listStaffTechnicianTasks,
  listStaffTechnicians,
  setStaffServiceBayActive,
  updateStaffJobCardStatus,
  type StaffJobCard,
  type StaffJobTask,
  type StaffTechnician,
} from '@mekong/api-client';
import { Avatar, Badge, Button, Card, CardHead, Drawer, EmptyState, PageHeader, SearchInput, Segmented } from '@mekong/ui';
import { formatCompact, formatDateTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { DropdownSelect } from '../../shared/components/dropdown-select';
import { FLOW_LANE_META, parseFlowMeta, REQUEST_MODE_LABEL } from '../../features/service/workflow/reception-flow';
import { inspectionPackageOf } from '../../features/service/workflow/inspection';
import { useInspectionCatalog } from '../../features/service/workflow/useInspectionCatalog';
import { cn } from '@mekong/ui';

const DONE_STATUSES = ['PAYMENT_PENDING', 'COMPLETED', 'CLOSED', 'INSPECTION_COMPLETED'];

const COLUMNS: Array<{ id: string; label: string; statuses: string[] }> = [
  // Cố vấn còn giữ hồ sơ tới khi khách duyệt báo giá — quản đốc không kéo các cột này.
  { id: 'advisor', label: 'Cố vấn xử lý', statuses: ['INTAKE', 'INSPECTING', 'QUOTED'] },
  { id: 'queue', label: 'Chờ phân công', statuses: ['CUSTOMER_APPROVED'] },
  { id: 'working', label: 'Đang thi công', statuses: ['IN_PROGRESS'] },
  { id: 'qc', label: 'Chờ QC', statuses: ['QC_PENDING', 'QC_PASSED'] },
  { id: 'done', label: 'Hoàn tất', statuses: DONE_STATUSES },
];

const COLUMN_ACCENT: Record<string, string> = {
  advisor: 'bg-slate-400',
  queue: 'bg-brand-500',
  working: 'bg-amber-500',
  qc: 'bg-emerald-500',
};

type BoardFilter = 'ALL' | 'TODAY' | 'URGENT' | 'MINE';

const STATUS_ACCENT: Record<string, string> = {
  neutral: 'bg-gray-300',
  brand: 'bg-brand-500',
  success: 'bg-emerald-500',
  warn: 'bg-amber-500',
  danger: 'bg-red-500',
  dark: 'bg-ink',
};

const DONE_PREVIEW_COUNT = 5;

function isUrgentJob(job: StaffJobCard): boolean {
  return Boolean(job.promisedAt && new Date(job.promisedAt).getTime() - Date.now() < 2 * 60 * 60 * 1000);
}

function isTodayJob(job: StaffJobCard): boolean {
  if (!job.promisedAt) return false;
  const date = new Date(job.promisedAt);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function isMineJob(job: StaffJobCard, fullName: string): boolean {
  const name = fullName.trim();
  if (!name) return false;
  if (job.advisorName?.trim() === name) return true;
  return (job.technicianNames ?? []).some((technician) => technician.trim() === name);
}

/** Giờ ngắn trên thẻ: hôm nay chỉ HH:mm, khác ngày thêm dd/MM. */
function formatBoardTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const now = new Date();
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) return time;
  return `${time} ${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function jobOwnerLabel(job: StaffJobCard): string {
  const names = job.technicianNames ?? [];
  if (names.length === 0) return job.advisorName ?? 'Chưa phân công';
  if (names.length === 1) return names[0];
  return `${names[0]} +${names.length - 1}`;
}

function formatCountdown(minutes: number): string {
  if (minutes < 1440) return formatDurationMinutes(minutes);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return hours > 0 ? `${days} ngày ${hours} giờ` : `${days} ngày`;
}

function promisedDeadline(job: StaffJobCard): { label: string; tone: 'danger' | 'warn' | 'neutral' } {
  if (!job.promisedAt) return { label: 'Chưa hẹn giờ trả', tone: 'neutral' };
  const promised = new Date(job.promisedAt);
  if (Number.isNaN(promised.getTime())) return { label: 'Chưa hẹn giờ trả', tone: 'neutral' };
  const minutes = Math.round((promised.getTime() - Date.now()) / 60000);
  if (minutes < 0) return { label: `Quá hạn ${formatCountdown(-minutes)}`, tone: 'danger' };
  if (minutes === 0) return { label: 'Đến giờ hẹn trả', tone: 'danger' };
  return { label: `Còn ${formatCountdown(minutes)}`, tone: minutes <= 120 ? 'warn' : 'neutral' };
}

function DoneJobRow({ job, onOpen }: { job: StaffJobCard; onOpen: () => void }) {
  const status = statusOf(job.status);
  const lastHistory = job.statusHistory?.[job.statusHistory.length - 1]?.changedAt;
  const finishedAt = job.endTime ?? job.handedOffAt ?? lastHistory ?? job.promisedAt ?? null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-mist/80"
    >
      <span className={cn('size-2 shrink-0 rounded-full', STATUS_ACCENT[status.tone] ?? 'bg-gray-300')} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-mono text-[11px] font-bold text-ink">{job.jobCardNumber}</span>
          <span className="min-w-0 truncate text-[11.5px]">
            <VehicleLabel vin={job.vin} />
          </span>
        </span>
        <span className="mt-0.5 block truncate text-[10.5px] text-muted">
          {jobOwnerLabel(job)} · {status.label}
        </span>
      </span>
      <span className="shrink-0 text-right text-[10.5px] whitespace-nowrap text-muted tabular-nums">
        {finishedAt ? formatBoardTime(finishedAt) : '—'}
      </span>
    </button>
  );
}

/** BE đi tuần tự từng bước một (JobCardService.validateTransition); COMPLETED phải qua handover. */
const NEXT_STATUS: Record<string, string> = {
  INTAKE: 'QUOTED',
  QUOTED: 'CUSTOMER_APPROVED',
  CUSTOMER_APPROVED: 'IN_PROGRESS',
  IN_PROGRESS: 'QC_PENDING',
  QC_PENDING: 'QC_PASSED',
  QC_PASSED: 'PAYMENT_PENDING',
  PAYMENT_PENDING: 'COMPLETED',
  COMPLETED: 'CLOSED',
};

/** Kanban chỉ kéo bước vận hành vật lý; báo giá/khách duyệt/QC/thu tiền/bàn giao làm ở màn chuyên trách. */
const DRAG_TRANSITIONS: Record<string, string> = {
  CUSTOMER_APPROVED: 'IN_PROGRESS',
  IN_PROGRESS: 'QC_PENDING',
};

const HANDLED_ELSEWHERE: Record<string, string> = {
  INTAKE: 'màn Job Card (kiểm tra, chốt hạng mục)',
  QUOTED: 'màn Báo giá / Job Card',
  CUSTOMER_APPROVED: 'cổng khách hàng',
  QC_PASSED: 'màn QC',
  PAYMENT_PENDING: 'màn Quyết toán (checkout)',
  COMPLETED: 'màn Quyết toán & giao xe',
  CLOSED: 'màn Quyết toán & giao xe',
};

const BAY_TONE: Record<string, string> = {
  BUSY: 'border-brand-200 bg-brand-50 text-brand-700',
  AVAILABLE: 'border-line bg-white text-muted/60',
  INACTIVE: 'border-line bg-mist text-muted/40 line-through',
};

function VehicleLabel({ vin }: { vin: string }) {
  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', vin],
    queryFn: () => getStaffVehicle(vin),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const vehicle = vehicleQuery.data;
  return (
    <>
      <span className="font-bold text-ink-3">{vehicle?.licensePlate ?? vin}</span>
      <span className="text-muted"> · {vehicle?.model ?? 'Xe'}</span>
    </>
  );
}

const SERVICE_TYPE_LABEL: Record<string, string> = {
  PERIODIC_MAINTENANCE: 'Bảo dưỡng định kỳ',
  GENERAL_REPAIR: 'Sửa chữa chung',
  BODY_PAINT: 'Đồng sơn',
  RECALL_SERVICE: 'Triệu hồi',
  WARRANTY_CLAIM: 'Bảo hành',
};

const BILLING_MODE_LABEL: Record<string, string> = {
  CUSTOMER_PAY: 'Khách trả',
  WARRANTY_ONLY: 'Bảo hành',
  RECALL_ONLY: 'Triệu hồi',
  MIXED: 'Khách + chính sách',
};

const FUEL_LEVEL_LABEL: Record<string, string> = {
  FULL: 'Đầy bình',
  THREE_QUARTER: '3/4 bình',
  HALF: '1/2 bình',
  QUARTER: '1/4 bình',
  EMPTY: 'Cạn bình',
};

function formatDurationMinutes(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes} phút`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours} giờ ${minutes} phút` : `${hours} giờ`;
}

const TECHNICIAN_LOAD_CAP_HOURS = 8;
const TECHNICIAN_ACTIVE_TASK_STATUSES = ['DISPATCHED', 'IN_PROGRESS', 'PAUSED'];
const TECHNICIAN_TASK_ORDER: Record<string, number> = { IN_PROGRESS: 0, DISPATCHED: 1, PAUSED: 2 };

type TechnicianLoadFilter = 'ALL' | 'BUSY' | 'AVAILABLE' | 'OVERLOADED';
type TechnicianLoadSortKey = 'name' | 'tasks' | 'hours';

function technicianInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface TechnicianLoadRow {
  technician: StaffTechnician;
  tasks: StaffJobTask[];
  hours: number;
  overloaded: boolean;
}

function buildTechnicianLoadRows(technicians: StaffTechnician[], tasks: StaffJobTask[]): TechnicianLoadRow[] {
  const byTechnician = new Map<string, StaffJobTask[]>();
  for (const task of tasks) {
    if (!task.technicianId || !TECHNICIAN_ACTIVE_TASK_STATUSES.includes(task.status)) continue;
    const list = byTechnician.get(task.technicianId) ?? [];
    list.push(task);
    byTechnician.set(task.technicianId, list);
  }
  return technicians.map((technician) => {
    const activeTasks = [...(byTechnician.get(technician.id) ?? [])].sort(
      (left, right) => (TECHNICIAN_TASK_ORDER[left.status] ?? 9) - (TECHNICIAN_TASK_ORDER[right.status] ?? 9),
    );
    const hours = activeTasks.reduce((sum, task) => sum + (Number(task.standardLaborHours) || 0), 0);
    return { technician, tasks: activeTasks, hours, overloaded: hours > TECHNICIAN_LOAD_CAP_HOURS };
  });
}

const TECH_BUBBLE_STORAGE_KEY = 'mekong.workshop.techBubble.v1';
const TECH_BUBBLE_SIZE = 56;
const TECH_BUBBLE_EDGE_MARGIN = 12;
const TECH_BUBBLE_SNAP_MS = 300;
const TECH_BUBBLE_IDLE_MS = 5000;
/** Thiên vị cạnh phải để bong bóng hay bám vào mép phải thay vì trên/dưới khi kéo gần giữa. */
const TECH_BUBBLE_RIGHT_BIAS = 0.65;

function loadBubblePosition(): { x: number; y: number } | null {
  try {
    const raw = window.localStorage.getItem(TECH_BUBBLE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { x?: unknown; y?: unknown };
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number' && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      return { x: parsed.x, y: parsed.y };
    }
  } catch {
    // localStorage có thể bị chặn hoặc dữ liệu cũ hỏng — dùng vị trí mặc định.
  }
  return null;
}

function saveBubblePosition(position: { x: number; y: number }) {
  try {
    window.localStorage.setItem(TECH_BUBBLE_STORAGE_KEY, JSON.stringify(position));
  } catch {
    // Bỏ qua khi không ghi được localStorage.
  }
}

function getBubbleBounds() {
  const margin = TECH_BUBBLE_EDGE_MARGIN;
  const header = document.querySelector<HTMLElement>('[data-staff-header]');
  const sidebar = document.querySelector<HTMLElement>('[data-staff-sidebar]');
  const headerRect = header?.getBoundingClientRect();
  const sidebarRect = sidebar?.getBoundingClientRect();
  const root = document.documentElement;
  const viewportWidth = root.clientWidth || window.innerWidth;
  const viewportHeight = root.clientHeight || window.innerHeight;
  const minX = Math.max(0, sidebarRect && sidebarRect.width > 0 ? sidebarRect.right : 0) + margin;
  const minY = Math.max(0, headerRect && headerRect.height > 0 ? headerRect.bottom : 0) + margin;
  const maxX = Math.max(minX, viewportWidth - TECH_BUBBLE_SIZE - margin);
  const maxY = Math.max(minY, viewportHeight - TECH_BUBBLE_SIZE - margin);
  return { minX, maxX, minY, maxY };
}

function clampBubblePosition(x: number, y: number) {
  const bounds = getBubbleBounds();
  return {
    x: Math.min(Math.max(bounds.minX, x), bounds.maxX),
    y: Math.min(Math.max(bounds.minY, y), bounds.maxY),
  };
}

function snapBubblePosition(x: number, y: number) {
  const bounds = getBubbleBounds();
  const clamped = clampBubblePosition(x, y);
  const candidates = [
    { x: bounds.minX, y: clamped.y, distance: clamped.x - bounds.minX },
    { x: bounds.maxX, y: clamped.y, distance: (bounds.maxX - clamped.x) * TECH_BUBBLE_RIGHT_BIAS },
    { x: clamped.x, y: bounds.minY, distance: clamped.y - bounds.minY },
    { x: clamped.x, y: bounds.maxY, distance: bounds.maxY - clamped.y },
  ];
  const best = candidates.reduce((left, right) => (right.distance < left.distance ? right : left));
  return { x: best.x, y: best.y };
}

function TechnicianBubble({
  technicians,
  tasks,
  onOpen,
}: {
  technicians: StaffTechnician[];
  tasks: StaffJobTask[];
  onOpen: () => void;
}) {
  const [position, setPosition] = useState<{ x: number; y: number } | null>(loadBubblePosition);
  const [dragging, setDragging] = useState(false);
  const [snapping, setSnapping] = useState(false);
  const [idle, setIdle] = useState(false);
  const bubbleRef = useRef<HTMLButtonElement>(null);
  const latestPositionRef = useRef(position);
  const snapTimerRef = useRef<number | null>(null);
  const snapFrameRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const dragState = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const rows = useMemo(() => buildTechnicianLoadRows(technicians, tasks), [technicians, tasks]);
  const busyCount = rows.filter((row) => row.technician.status === 'BUSY').length;
  const overloadedCount = rows.filter((row) => row.overloaded).length;
  const hasStoredPosition = position !== null;

  const cancelPendingSnap = () => {
    if (snapTimerRef.current != null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    if (snapFrameRef.current != null) {
      window.cancelAnimationFrame(snapFrameRef.current);
      snapFrameRef.current = null;
    }
  };

  const resetIdleTimer = useCallback(() => {
    setIdle(false);
    if (idleTimerRef.current != null) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      setIdle(true);
    }, TECH_BUBBLE_IDLE_MS);
  }, []);

  useEffect(() => cancelPendingSnap, []);

  useEffect(() => {
    resetIdleTimer();
    return () => {
      if (idleTimerRef.current != null) window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    };
  }, [resetIdleTimer]);

  useLayoutEffect(() => {
    if (!hasStoredPosition) return;
    const normalize = () => {
      if (dragState.current) return;
      const current = latestPositionRef.current;
      if (!current) return;
      const next = snapBubblePosition(current.x, current.y);
      latestPositionRef.current = next;
      setPosition(next);
      saveBubblePosition(next);
    };
    normalize();
    window.addEventListener('resize', normalize);
    return () => window.removeEventListener('resize', normalize);
  }, [hasStoredPosition]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    resetIdleTimer();
    const rect = event.currentTarget.getBoundingClientRect();
    cancelPendingSnap();
    setSnapping(false);
    setDragging(true);
    suppressClickRef.current = false;
    dragState.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: rect.left,
      originY: rect.top,
      moved: false,
    };
    const current = { x: rect.left, y: rect.top };
    latestPositionRef.current = current;
    if (snapping || position !== null) setPosition(current);
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Con trỏ không còn hoạt động thì vẫn kéo bằng sự kiện trên phần tử.
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    resetIdleTimer();
    const state = dragState.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - state.startX;
    const deltaY = event.clientY - state.startY;
    if (!state.moved && Math.hypot(deltaX, deltaY) < 5) return;
    state.moved = true;
    const next = clampBubblePosition(state.originX + deltaX, state.originY + deltaY);
    latestPositionRef.current = next;
    setPosition(next);
  };

  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    resetIdleTimer();
    const state = dragState.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dragState.current = null;
    setDragging(false);
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      // Bỏ qua khi pointer capture đã được nhả.
    }
    if (!state.moved) return;
    suppressClickRef.current = true;
    const current = latestPositionRef.current;
    if (!current) return;
    const snapped = snapBubblePosition(current.x, current.y);
    latestPositionRef.current = snapped;
    saveBubblePosition(snapped);
    setSnapping(true);
    cancelPendingSnap();
    snapFrameRef.current = window.requestAnimationFrame(() => {
      snapFrameRef.current = window.requestAnimationFrame(() => {
        snapFrameRef.current = null;
        setPosition(snapped);
      });
    });
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      setSnapping(false);
    }, TECH_BUBBLE_SNAP_MS + 60);
  };

  const handleClick = () => {
    resetIdleTimer();
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onOpen();
  };

  const style = position ? { left: position.x, top: position.y } : undefined;
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  const tooltipOnRight = Boolean(position && position.x < viewportWidth / 2);
  const idleDimmed = idle && !dragging && !snapping;

  return (
    <button
      ref={bubbleRef}
      data-tech-bubble="true"
      type="button"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerEnter={resetIdleTimer}
      onFocus={resetIdleTimer}
      onClick={handleClick}
      aria-label={`Mở bảng kỹ thuật viên (${rows.length} KTV, ${busyCount} đang làm, ${overloadedCount} vượt 8 giờ)`}
      title="Bảng kỹ thuật viên — kéo để di chuyển (tự bám cạnh), bấm để mở"
      style={style}
      className={cn(
        'group fixed z-40 grid size-14 touch-none place-items-center rounded-full bg-ink text-white shadow-xl ring-4 ring-white/70 select-none',
        position ? '' : 'right-6 bottom-6',
        dragging ? 'cursor-grabbing scale-105' : 'cursor-grab',
        snapping
          ? 'transition-[left,top,opacity] duration-300 ease-out'
          : dragging
            ? 'transition-transform duration-150'
            : 'transition-[opacity,transform,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:shadow-2xl active:scale-95',
        idleDimmed ? 'opacity-50 hover:opacity-100' : 'opacity-100',
      )}
    >
      <Users size={22} />
      {overloadedCount > 0 ? (
        <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow">
          {overloadedCount}
        </span>
      ) : busyCount > 0 ? (
        <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-emerald-500" />
      ) : null}
      <span
        className={cn(
          'pointer-events-none absolute top-1/2 hidden -translate-y-1/2 rounded-full bg-ink px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap text-white shadow-lg group-hover:block',
          tooltipOnRight ? 'left-full ml-2' : 'right-full mr-2',
        )}
      >
        {rows.length} KTV · {busyCount} đang làm{overloadedCount > 0 ? ` · ${overloadedCount} vượt tải` : ''}
      </span>
    </button>
  );
}

function TechnicianLoadPanel({
  open,
  onClose,
  technicians,
  tasks,
  jobs,
  isPending,
  isError,
  tasksUnavailable,
  onOpenJobCard,
}: {
  open: boolean;
  onClose: () => void;
  technicians: StaffTechnician[];
  tasks: StaffJobTask[];
  jobs: StaffJobCard[];
  isPending: boolean;
  isError: boolean;
  tasksUnavailable: boolean;
  onOpenJobCard: (jobCardId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TechnicianLoadFilter>('ALL');
  const [sort, setSort] = useState<{ key: TechnicianLoadSortKey; dir: 'asc' | 'desc' }>({
    key: 'hours',
    dir: 'desc',
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [originStyle, setOriginStyle] = useState<CSSProperties>({});

  useEffect(() => {
    if (!open) return;
    setRendered(true);
    setClosing(false);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !rendered) return;
    const bubbleEl = document.querySelector<HTMLElement>('[data-tech-bubble]');
    const overlayEl = overlayRef.current;
    const dialogEl = dialogRef.current;
    if (!bubbleEl || !overlayEl || !dialogEl) return;
    const bubbleRect = bubbleEl.getBoundingClientRect();
    const overlayRect = overlayEl.getBoundingClientRect();
    const dialogWidth = dialogEl.offsetWidth;
    const dialogHeight = dialogEl.offsetHeight;
    if (bubbleRect.width <= 0 || dialogWidth <= 0 || dialogHeight <= 0) return;
    const centerX = overlayRect.left + overlayRect.width / 2;
    const centerY = overlayRect.top + overlayRect.height / 2;
    const dx = bubbleRect.left + bubbleRect.width / 2 - centerX;
    const dy = bubbleRect.top + bubbleRect.height / 2 - centerY;
    const scale = Math.min(bubbleRect.width / dialogWidth, bubbleRect.height / dialogHeight);
    setOriginStyle({
      '--modal-origin-x': `${dx.toFixed(1)}px`,
      '--modal-origin-y': `${dy.toFixed(1)}px`,
      '--modal-origin-scale': String(Math.max(0.05, Math.min(1, Number(scale.toFixed(3))))),
    } as CSSProperties);
  }, [open, rendered]);

  useEffect(() => {
    if (open || !rendered) return;
    setClosing(true);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  const jobsById = useMemo(() => new Map(jobs.map((job) => [job.id, job])), [jobs]);

  const rows = useMemo(() => buildTechnicianLoadRows(technicians, tasks), [technicians, tasks]);

  const counts = useMemo(
    () => ({
      ALL: rows.length,
      BUSY: rows.filter((row) => row.technician.status === 'BUSY').length,
      AVAILABLE: rows.filter((row) => row.technician.status === 'AVAILABLE').length,
      OVERLOADED: rows.filter((row) => row.overloaded).length,
    }),
    [rows],
  );

  const visibleRows = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (filter === 'BUSY' && row.technician.status !== 'BUSY') return false;
      if (filter === 'AVAILABLE' && row.technician.status !== 'AVAILABLE') return false;
      if (filter === 'OVERLOADED' && !row.overloaded) return false;
      if (!keyword) return true;
      if (row.technician.fullName.toLowerCase().includes(keyword)) return true;
      return row.tasks.some((task) => {
        const jobCode = jobsById.get(task.jobCardId)?.jobCardNumber ?? '';
        return task.taskName.toLowerCase().includes(keyword) || jobCode.toLowerCase().includes(keyword);
      });
    });
    const direction = sort.dir === 'asc' ? 1 : -1;
    return [...filtered].sort((left, right) => {
      if (sort.key === 'name') {
        return left.technician.fullName.localeCompare(right.technician.fullName, 'vi') * direction;
      }
      if (sort.key === 'tasks') {
        return (
          (left.tasks.length - right.tasks.length) * direction ||
          left.technician.fullName.localeCompare(right.technician.fullName, 'vi')
        );
      }
      return (
        (left.hours - right.hours) * direction ||
        left.technician.fullName.localeCompare(right.technician.fullName, 'vi')
      );
    });
  }, [rows, query, filter, sort, jobsById]);

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = visibleRows.length === 0 ? 0 : (safePage - 1) * pageSize;
  const pageRows = visibleRows.slice(pageStart, pageStart + pageSize);

  const toggleSort = (key: TechnicianLoadSortKey) => {
    setPage(1);
    setExpandedId(null);
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'name' ? 'asc' : 'desc' },
    );
  };

  const sortIcon = (key: TechnicianLoadSortKey) =>
    sort.key === key ? (
      sort.dir === 'asc' ? (
        <ArrowUp size={11} />
      ) : (
        <ArrowDown size={11} />
      )
    ) : (
      <ArrowUpDown size={11} className="opacity-40" />
    );

  if (!rendered) return null;

  return (
    <div
      ref={overlayRef}
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center p-4',
        closing && 'pointer-events-none',
      )}
    >
      <div
        className={cn(
          'absolute inset-0 bg-ink/25 backdrop-blur-[1px]',
          closing ? 'modal-backdrop-out' : 'modal-backdrop-in',
        )}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="technician-panel-title"
        data-closing={closing ? 'true' : undefined}
        style={originStyle}
        className={cn(
          'relative z-10 flex max-h-[calc(100dvh-2rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-2xl',
          closing ? 'modal-panel-out' : 'modal-panel-in',
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 id="technician-panel-title" className="text-[14px] font-extrabold text-ink">
              Bảng kỹ thuật viên
            </h2>
            <p className="mt-0.5 text-[11px] text-muted">
              Giờ công đang giữ (đã giao, chưa xong) · {counts.ALL} KTV · {counts.BUSY} đang làm ·{' '}
              {counts.OVERLOADED} vượt 8 giờ/ngày
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng kỹ thuật viên"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-line text-muted transition-colors hover:bg-mist hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {isPending ? (
        <p className="flex flex-1 items-center justify-center px-4 py-10 text-center text-[11.5px] text-muted">Đang tải tải kỹ thuật viên…</p>
      ) : isError ? (
        <p className="flex flex-1 items-center justify-center px-4 py-10 text-center text-[11.5px] text-muted">Tài khoản hiện tại không được xem danh sách KTV.</p>
      ) : technicians.length === 0 ? (
        <p className="flex flex-1 items-center justify-center px-4 py-10 text-center text-[11.5px] text-muted">Chưa có kỹ thuật viên trong xưởng.</p>
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-4 py-3">
            <SearchInput
              value={query}
              onChange={(value) => {
                setQuery(value);
                setPage(1);
                setExpandedId(null);
              }}
              placeholder="Tìm KTV, hạng mục, số lệnh…"
              className="w-full min-w-44 flex-1 sm:max-w-72"
            />
            <Segmented
              value={filter}
              onChange={(value) => {
                setFilter(value);
                setPage(1);
                setExpandedId(null);
              }}
              items={[
                { id: 'ALL', label: 'Tất cả', count: counts.ALL },
                { id: 'BUSY', label: 'Đang làm', count: counts.BUSY },
                { id: 'AVAILABLE', label: 'Rảnh', count: counts.AVAILABLE },
                {
                  id: 'OVERLOADED',
                  label: 'Vượt 8 giờ',
                  count: counts.OVERLOADED,
                  tone: counts.OVERLOADED > 0 ? 'danger' : 'default',
                },
              ]}
            />
            <span className="ml-auto text-[10.5px] text-muted">
              Khớp {visibleRows.length}/{rows.length} KTV
            </span>
          </div>
          {tasksUnavailable ? (
            <p className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] font-semibold text-amber-800">
              Không tải được danh sách hạng mục KTV — số hạng mục và giờ công có thể chưa đầy đủ.
            </p>
          ) : null}
          {visibleRows.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
              <p className="text-[12px] font-semibold text-ink">Không có KTV khớp bộ lọc.</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery('');
                  setFilter('ALL');
                  setPage(1);
                  setExpandedId(null);
                }}
              >
                Xoá lọc
              </Button>
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full min-w-[900px] border-collapse text-left">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-line bg-mist">
                    <th className="px-4 py-2.5 text-[10px] font-extrabold tracking-[0.12em] whitespace-nowrap text-muted uppercase">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 tracking-[0.12em] uppercase hover:text-ink"
                      >
                        Kỹ thuật viên {sortIcon('name')}
                      </button>
                    </th>
                    <th className="px-4 py-2.5 text-[10px] font-extrabold tracking-[0.12em] whitespace-nowrap text-muted uppercase">
                      Trạng thái
                    </th>
                    <th className="px-4 py-2.5 text-right text-[10px] font-extrabold tracking-[0.12em] whitespace-nowrap text-muted uppercase">
                      <button
                        type="button"
                        onClick={() => toggleSort('tasks')}
                        className="inline-flex items-center gap-1 tracking-[0.12em] uppercase hover:text-ink"
                      >
                        Hạng mục {sortIcon('tasks')}
                      </button>
                    </th>
                    <th className="px-4 py-2.5 text-[10px] font-extrabold tracking-[0.12em] whitespace-nowrap text-muted uppercase">
                      <button
                        type="button"
                        onClick={() => toggleSort('hours')}
                        className="inline-flex items-center gap-1 tracking-[0.12em] uppercase hover:text-ink"
                      >
                        Tải giờ công {sortIcon('hours')}
                      </button>
                    </th>
                    <th className="px-4 py-2.5 text-[10px] font-extrabold tracking-[0.12em] whitespace-nowrap text-muted uppercase">
                      Mức tải
                    </th>
                    <th className="px-4 py-2.5 text-[10px] font-extrabold tracking-[0.12em] whitespace-nowrap text-muted uppercase">
                      Việc đang giữ
                    </th>
                    <th className="px-4 py-2.5 text-right text-[10px] font-extrabold tracking-[0.12em] whitespace-nowrap text-muted uppercase">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map(({ technician, tasks: activeTasks, hours, overloaded }) => {
                    const expanded = expandedId === technician.id;
                    const loadPct = Math.min(100, Math.round((hours / TECHNICIAN_LOAD_CAP_HOURS) * 100));
                    const inProgress = activeTasks.filter((task) => task.status === 'IN_PROGRESS').length;
                    const loadTone = overloaded ? 'danger' : hours >= 6 ? 'warn' : hours > 0 ? 'brand' : 'neutral';
                    const loadLabel = overloaded
                      ? 'Quá tải'
                      : hours >= 6
                        ? 'Gần đầy'
                        : hours > 0
                          ? 'Trong ca'
                          : 'Chưa có việc';
                    const barColor = overloaded
                      ? 'bg-red-500'
                      : hours >= 6
                        ? 'bg-amber-500'
                        : hours > 0
                          ? 'bg-emerald-500'
                          : 'bg-line';
                    return (
                      <Fragment key={technician.id}>
                        <tr
                          onClick={() => setExpandedId(expanded ? null : technician.id)}
                          className={cn(
                            'cursor-pointer border-b border-line/70 transition-colors',
                            overloaded ? 'bg-red-50/40 hover:bg-red-50/70' : 'hover:bg-mist/50',
                            expanded && 'border-b-0 bg-mist/40',
                          )}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={cn(
                                  'grid size-8 shrink-0 place-items-center rounded-full text-[10.5px] font-extrabold',
                                  overloaded ? 'bg-red-100 text-red-700' : 'bg-brand-50 text-brand-700',
                                )}
                              >
                                {technicianInitials(technician.fullName)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-[12.5px] font-bold text-ink">{technician.fullName}</p>
                                <p className="truncate font-mono text-[10px] text-muted">
                                  KTV · #{technician.id.slice(0, 8)}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {technician.status === 'BUSY' ? (
                              <Badge tone="brand">Đang làm</Badge>
                            ) : technician.status === 'INACTIVE' ? (
                              <Badge tone="neutral">Ngừng</Badge>
                            ) : (
                              <Badge tone="success">Rảnh</Badge>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <p className="text-[13px] font-extrabold tabular-nums text-ink">{activeTasks.length}</p>
                            <p className="text-[10px] text-muted">
                              {inProgress > 0
                                ? `${inProgress} đang thi công`
                                : activeTasks.length > 0
                                  ? 'Chưa bắt đầu'
                                  : 'Chưa giao việc'}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <div className="min-w-[132px]">
                              <p
                                className={cn(
                                  'text-[12px] font-extrabold tabular-nums',
                                  overloaded ? 'text-red-700' : 'text-ink',
                                )}
                              >
                                {hours.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} / {TECHNICIAN_LOAD_CAP_HOURS} giờ
                              </p>
                              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist">
                                <div
                                  className={cn('h-full rounded-full transition-all', barColor)}
                                  style={{ width: `${loadPct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={loadTone}>{loadLabel}</Badge>
                            {overloaded ? (
                              <p className="mt-1 text-[10px] font-semibold text-red-600">
                                Vượt {(Math.round((hours - TECHNICIAN_LOAD_CAP_HOURS) * 10) / 10).toLocaleString('vi-VN')} giờ
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            {activeTasks.length === 0 ? (
                              <span className="text-[11px] text-muted">—</span>
                            ) : (
                              <div className="flex max-w-[260px] flex-col gap-1">
                                {activeTasks.slice(0, 2).map((task) => (
                                  <p key={task.id} className="flex min-w-0 items-center gap-1.5 text-[11px]">
                                    <span className="shrink-0 font-mono text-[10px] font-bold text-brand-700">
                                      {jobsById.get(task.jobCardId)?.jobCardNumber ?? 'JC'}
                                    </span>
                                    <span className="truncate text-muted">{task.taskName}</span>
                                  </p>
                                ))}
                                {activeTasks.length > 2 ? (
                                  <span className="text-[10px] font-semibold text-muted">
                                    +{activeTasks.length - 2} hạng mục khác
                                  </span>
                                ) : null}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right" onClick={(event) => event.stopPropagation()}>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-expanded={expanded}
                              onClick={() => setExpandedId(expanded ? null : technician.id)}
                            >
                              Xem việc{' '}
                              <ChevronDown
                                size={14}
                                className={cn('transition-transform', expanded && 'rotate-180')}
                              />
                            </Button>
                          </td>
                        </tr>
                        {expanded ? (
                          <tr className="border-b border-line/70 bg-mist/40">
                            <td colSpan={7} className="px-4 pt-1 pb-4">
                              <div className="rounded-xl border border-line bg-white">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 px-3 py-2">
                                  <p className="text-[11px] font-extrabold text-ink">
                                    Việc đang giữ · {activeTasks.length} hạng mục ·{' '}
                                    {hours.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giờ công
                                  </p>
                                  {overloaded ? (
                                    <p className="text-[10.5px] font-semibold text-red-600">
                                      Vượt tải ca 8 giờ — cân nhắc chia việc.
                                    </p>
                                  ) : activeTasks.length === 0 ? (
                                    <p className="text-[10.5px] text-muted">KTV đang rảnh, có thể nhận việc mới.</p>
                                  ) : null}
                                </div>
                                {activeTasks.length === 0 ? (
                                  <p className="px-3 py-3 text-[11px] text-muted">
                                    Chưa có hạng mục nào được phân công.
                                  </p>
                                ) : (
                                  <ul className="divide-y divide-line/70">
                                    {activeTasks.map((task) => {
                                      const job = jobsById.get(task.jobCardId);
                                      const bay = task.bayNumber ?? job?.bayNumber ?? null;
                                      return (
                                        <li
                                          key={task.id}
                                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                                        >
                                          <div className="min-w-0 flex-1">
                                            <p className="text-[12px] font-bold text-ink">{task.taskName}</p>
                                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted">
                                              <span className="font-mono font-bold text-brand-700">
                                                {job?.jobCardNumber ?? 'Chưa rõ Job Card'}
                                              </span>
                                              <span>
                                                {(Number(task.standardLaborHours) || 0).toLocaleString('vi-VN', {
                                                  maximumFractionDigits: 1,
                                                })}{' '}
                                                giờ
                                              </span>
                                              {bay ? <span>Khoang {bay}</span> : null}
                                              {task.startedAt ? (
                                                <span>Bắt đầu {formatDateTime(task.startedAt)}</span>
                                              ) : null}
                                            </p>
                                          </div>
                                          <div className="flex items-center gap-2">
                                            <Badge tone={statusOf(task.status).tone}>
                                              {statusOf(task.status).label}
                                            </Badge>
                                            <Button
                                              variant="outline"
                                              size="sm"
                                              onClick={() => onOpenJobCard(task.jobCardId)}
                                            >
                                              Mở Job Card
                                            </Button>
                                          </div>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                )}
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {visibleRows.length > 0 ? (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[11.5px] font-semibold text-muted">
                  Số dòng
                  <DropdownSelect
                    aria-label="Số dòng mỗi trang"
                    value={pageSize}
                    onChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setPage(1);
                      setExpandedId(null);
                    }}
                    className="h-8 rounded-lg border border-line bg-white px-2 text-ink"
                  >
                    {[10, 20, 50].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </DropdownSelect>
                </label>
                <span className="text-[11.5px] text-muted">
                  Hiển thị {pageStart + 1}–{Math.min(pageStart + pageSize, visibleRows.length)} / {visibleRows.length} KTV
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => {
                    setPage(safePage - 1);
                    setExpandedId(null);
                  }}
                >
                  Trước
                </Button>
                <span className="text-[11.5px] font-semibold text-muted">
                  Trang {safePage}/{totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => {
                    setPage(safePage + 1);
                    setExpandedId(null);
                  }}
                >
                  Sau
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
        </div>
        <p className="shrink-0 border-t border-line px-4 py-2.5 text-[10.5px] text-muted">
          Tạm tính ở FE từ hạng mục DISPATCHED/IN_PROGRESS/PAUSED; quỹ giờ ca và công suất thật cần BE (BE-P3-17).
        </p>
      </div>
    </div>
  );
}

function BayDetailPanel({ job, canQuote }: { job: StaffJobCard; canQuote: boolean }) {
  const { catalog } = useInspectionCatalog();
  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', job.vin],
    queryFn: () => getStaffVehicle(job.vin),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const receptionQuery = useQuery({
    queryKey: ['staff-reception-detail-for-job', job.receptionId],
    queryFn: () => getStaffReception(job.receptionId as string),
    enabled: Boolean(job.receptionId),
    retry: false,
    staleTime: 60_000,
  });
  const tasksQuery = useQuery({
    queryKey: ['staff-job-tasks', job.id],
    queryFn: () => listStaffJobTasks(job.id),
    retry: false,
    staleTime: 15_000,
  });
  const quotationsQuery = useQuery({
    queryKey: ['staff-job-quotations', job.id],
    queryFn: () => listStaffQuotations(job.id),
    retry: false,
    staleTime: 15_000,
  });

  const vehicle = vehicleQuery.data;
  const reception = receptionQuery.data;
  const parsedFlow = parseFlowMeta(job.initialSymptoms);
  const flow = parsedFlow.meta;
  const symptoms = parsedFlow.body;
  const inspectionPackage = inspectionPackageOf(
    job.inspectionPackageCode ?? reception?.inspectionPackageCode ?? flow.inspectionPackage,
    catalog,
  );
  const laneMeta = flow.lane ? FLOW_LANE_META[flow.lane] : undefined;

  const tasks = tasksQuery.data ?? [];
  const activeTasks = tasks.filter((task) => task.status !== 'CANCELLED');
  const cancelledCount = tasks.length - activeTasks.length;
  const finishedTasks = activeTasks.filter((task) => task.status === 'FINISHED');
  const totalHours = activeTasks.reduce((sum, task) => sum + (Number(task.standardLaborHours) || 0), 0);
  const doneHours = finishedTasks.reduce((sum, task) => sum + (Number(task.standardLaborHours) || 0), 0);
  const progressPct =
    totalHours > 0
      ? Math.min(100, Math.round((doneHours / totalHours) * 100))
      : activeTasks.length > 0
        ? Math.round((finishedTasks.length / activeTasks.length) * 100)
        : 0;
  const orderedTasks = [...activeTasks].sort(
    (left, right) => Number(left.status === 'FINISHED') - Number(right.status === 'FINISHED'),
  );

  const quotations = (quotationsQuery.data ?? []).filter(
    (quotation) => canQuote || quotation.status !== 'DRAFT',
  );
  const latestQuotation = [...quotations].sort((left, right) => right.quotationVersion - left.quotationVersion)[0];

  const promised = job.promisedAt ? new Date(job.promisedAt) : null;
  const minutesToPromise = promised ? Math.round((promised.getTime() - Date.now()) / 60000) : null;
  const overdue = minutesToPromise != null && minutesToPromise < 0;
  const dueSoon = minutesToPromise != null && !overdue && minutesToPromise <= 120;
  const promiseHint =
    minutesToPromise == null
      ? null
      : overdue
        ? `Quá hạn ${formatDurationMinutes(-minutesToPromise)}`
        : minutesToPromise === 0
          ? 'Đến giờ hẹn'
          : `Còn ${formatDurationMinutes(minutesToPromise)}`;

  const customerPhone = vehicle?.customerPhone ?? null;
  const notes = [
    { label: 'Yêu cầu / triệu chứng khách khai', value: symptoms },
    { label: 'Ghi chú cố vấn', value: flow.advisorNote?.trim() ?? '' },
    {
      label: 'Chẩn đoán sơ bộ',
      value:
        [reception?.preliminaryFindings, reception?.preliminarySymptoms]
          .map((part) => part?.trim())
          .filter(Boolean)
          .join(' · ') ||
        [flow.prediagFindings, flow.prediagSymptoms]
          .map((part) => part?.trim())
          .filter(Boolean)
          .join(' · ') ||
        '',
    },
  ].filter((item) => item.value.length > 0);

  const facts: Array<{ label: string; value: ReactNode }> = [
    {
      label: 'Kỹ thuật viên',
      value:
        job.technicianNames && job.technicianNames.length > 0 ? job.technicianNames.join(', ') : 'Chưa phân công',
    },
    { label: 'Cố vấn', value: job.advisorName ?? '—' },
    {
      label: 'Hứa trả khách',
      value: (
        <span className={cn('tabular-nums', overdue ? 'text-red-600' : dueSoon ? 'text-amber-700' : undefined)}>
          {job.promisedAt ? formatDateTime(job.promisedAt) : '—'}
          {promiseHint ? <span className="block text-[10px] font-semibold">{promiseHint}</span> : null}
        </span>
      ),
    },
    { label: 'Tiếp nhận lúc', value: formatDateTime(job.startTime ?? job.createdAt) },
    {
      label: 'Khách hàng',
      value: (
        <>
          {vehicle?.customerName ?? '—'}
          {customerPhone ? (
            <a href={`tel:${customerPhone}`} className="block text-[10.5px] font-semibold text-brand-600 hover:underline">
              {customerPhone}
            </a>
          ) : null}
        </>
      ),
    },
    {
      label: 'Km / nhiên liệu',
      value:
        job.intakeOdometer != null || job.fuelLevel ? (
          <>
            {job.intakeOdometer != null ? `${job.intakeOdometer.toLocaleString('vi-VN')} km` : '—'}
            {job.fuelLevel ? (
              <span className="block text-[10px] font-semibold text-muted">
                {FUEL_LEVEL_LABEL[job.fuelLevel] ?? job.fuelLevel}
              </span>
            ) : null}
          </>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl bg-mist p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-[10.5px] text-muted">{job.jobCardNumber}</p>
            <p className="mt-0.5 text-[14px] font-extrabold text-ink">
              {vehicle?.licensePlate ?? job.vin}
              {vehicle?.model ? ` · ${vehicle.model}` : ''}
            </p>
            <p className="font-mono text-[10.5px] text-muted">{job.vin}</p>
          </div>
          <Badge tone={statusOf(job.status).tone}>{statusOf(job.status).label}</Badge>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          <Badge tone="neutral">{SERVICE_TYPE_LABEL[job.serviceType] ?? job.serviceType}</Badge>
          {inspectionPackage ? <Badge tone="brand">Gói {inspectionPackage.name}</Badge> : null}
          {flow.requestMode ? <Badge tone="neutral">{REQUEST_MODE_LABEL[flow.requestMode]}</Badge> : null}
          {laneMeta ? <Badge tone={laneMeta.tone}>{laneMeta.label}</Badge> : null}
          {job.billingMode ? (
            <Badge tone={job.billingMode === 'CUSTOMER_PAY' ? 'neutral' : 'warn'}>
              {BILLING_MODE_LABEL[job.billingMode] ?? job.billingMode}
            </Badge>
          ) : null}
          {job.warrantyClaimId != null ? <Badge tone="brand">Hồ sơ bảo hành #{job.warrantyClaimId}</Badge> : null}
          {job.recallCampaignId ? (
            <Badge tone="warn">{flow.recallCampaignName ?? 'Chiến dịch triệu hồi'}</Badge>
          ) : null}
        </div>
        {vehicle ? (
          <p className="mt-2 text-[10.5px] text-muted">
            {[
              vehicle.productionYear ? `Đời ${vehicle.productionYear}` : null,
              vehicle.color,
              vehicle.currentMileage != null ? `${vehicle.currentMileage.toLocaleString('vi-VN')} km` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : vehicleQuery.isError ? (
          <p className="mt-2 text-[10.5px] text-muted">Không tải được hồ sơ xe từ Vehicle service.</p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11.5px]">
        {facts.map((fact) => (
          <div key={fact.label} className="min-w-0 rounded-xl border border-line p-2.5">
            <p className="text-[10px] tracking-wide text-muted uppercase">{fact.label}</p>
            <p className="mt-0.5 break-words font-bold text-ink">{fact.value}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-line p-3 text-[11.5px]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-extrabold text-ink">Tiến độ hạng mục</p>
            <p className="mt-0.5 text-[10.5px] text-muted">
              {finishedTasks.length}/{activeTasks.length} hạng mục xong ·{' '}
              {doneHours.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/
              {totalHours.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giờ công
            </p>
          </div>
          <span className="text-[12px] font-extrabold tabular-nums text-ink">{progressPct}%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mist">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progressPct}%` }} />
        </div>
        <div className="mt-2.5">
          {tasksQuery.isPending ? (
            <p className="py-2 text-center text-[10.5px] text-muted">Đang tải hạng mục…</p>
          ) : tasksQuery.isError ? (
            <p className="py-2 text-center text-[10.5px] text-muted">Không tải được hạng mục của Job Card.</p>
          ) : activeTasks.length === 0 ? (
            <p className="py-2 text-center text-[10.5px] text-muted">Chưa có hạng mục thi công.</p>
          ) : (
            <ul className="flex max-h-[230px] flex-col gap-1.5 overflow-y-auto">
              {orderedTasks.map((task: StaffJobTask) => (
                <li
                  key={task.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-line/70 p-2"
                >
                  <div className="min-w-0">
                    <p className="break-words text-[11px] font-bold text-ink">{task.taskName}</p>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {task.technicianName ?? 'Chưa gán KTV'} ·{' '}
                      {(Number(task.standardLaborHours) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giờ
                      {task.approvalStatus === 'PENDING_APPROVAL' ? ' · Chờ khách duyệt' : ''}
                      {task.billingParty === 'WARRANTY'
                        ? ' · Bảo hành'
                        : task.billingParty === 'RECALL'
                          ? ' · Triệu hồi'
                          : ''}
                    </p>
                  </div>
                  <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                </li>
              ))}
            </ul>
          )}
          {cancelledCount > 0 ? (
            <p className="mt-1.5 text-[10px] text-muted">{cancelledCount} hạng mục đã huỷ không tính vào tiến độ.</p>
          ) : null}
        </div>
      </section>

      <section className="rounded-xl border border-line p-3 text-[11.5px]">
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-ink">Báo giá hiện tại</p>
          {latestQuotation ? (
            <Badge tone={statusOf(latestQuotation.status).tone}>
              {statusOf(latestQuotation.status).label}
            </Badge>
          ) : null}
        </div>
        {quotationsQuery.isPending ? (
          <p className="py-2 text-center text-[10.5px] text-muted">Đang tải báo giá…</p>
        ) : quotationsQuery.isError ? (
          <p className="py-2 text-center text-[10.5px] text-muted">Không tải được báo giá.</p>
        ) : latestQuotation ? (
          <div className="mt-2">
            <p className="text-[14px] font-extrabold text-ink">
              {formatVND(latestQuotation.grandTotal)}
              <span className="ml-1.5 text-[10.5px] font-semibold text-muted">v{latestQuotation.quotationVersion}</span>
            </p>
            <p className="mt-0.5 text-[10.5px] text-muted">
              Lao động {formatCompact(latestQuotation.totalLaborCost)} · Phụ tùng{' '}
              {formatCompact(latestQuotation.totalPartsCost)} · VAT {formatCompact(latestQuotation.taxAmount)}
            </p>
            <p className="mt-1 text-[10px] text-muted">
              {latestQuotation.partsReservedAt
                ? `Đã giữ phụ tùng lúc ${formatDateTime(latestQuotation.partsReservedAt)}`
                : latestQuotation.customerApprovedAt
                  ? `Khách duyệt lúc ${formatDateTime(latestQuotation.customerApprovedAt)}`
                  : latestQuotation.sentAt
                    ? `Đã gửi khách lúc ${formatDateTime(latestQuotation.sentAt)}`
                    : 'Báo giá chưa gửi khách.'}
            </p>
          </div>
        ) : (
          <p className="py-2 text-center text-[10.5px] text-muted">Chưa có báo giá cho Job Card này.</p>
        )}
      </section>

      {notes.length > 0 ? (
        <section className="rounded-xl border border-line p-3 text-[11.5px]">
          <p className="font-extrabold text-ink">Ghi chú tiếp nhận</p>
          <div className="mt-2 flex flex-col gap-2">
            {notes.map((note) => (
              <div key={note.label}>
                <p className="text-[10px] tracking-wide text-muted uppercase">{note.label}</p>
                <p className="mt-0.5 whitespace-pre-line break-words leading-relaxed text-ink-3">{note.value}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function KanbanPage() {
  const { catalog: inspectionCatalog } = useInspectionCatalog();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  // Điều phối khoang (kéo thẻ đổi trạng thái) thuộc quản đốc — vai trò khác chỉ xem.
  const canAssign = user?.permissions.includes('JOB_CARD_ASSIGN') ?? false;
  const canQuote = user?.permissions.includes('QUOTE_CREATE') ?? false;
  const canManageBays =
    user?.roles.some((role) =>
      ['FOREMAN_QC', 'SERVICE_MANAGER', 'ADMIN', 'SYSTEM_ADMIN', 'GENERAL_MANAGER'].includes(
        role.replace(/^ROLE_/i, '').toUpperCase(),
      ),
    ) ?? false;
  const [dragging, setDragging] = useState<string | null>(null);
  const [bayDetail, setBayDetail] = useState<string | null>(null);
  const [technicianPanelOpen, setTechnicianPanelOpen] = useState(false);
  const [filter, setFilter] = useState<BoardFilter>('ALL');
  const [doneOpen, setDoneOpen] = useState(false);
  const [doneExpanded, setDoneExpanded] = useState(false);
  const [doneSearch, setDoneSearch] = useState('');
  const [columnQueries, setColumnQueries] = useState<Record<string, string>>({});
  const [columnUrgentOnly, setColumnUrgentOnly] = useState<Record<string, boolean>>({});
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['staff-job-cards'],
    queryFn: () => listStaffJobCards(),
    staleTime: 15_000,
  });
  const baysQuery = useQuery({
    queryKey: ['staff-service-bays'],
    queryFn: () => getStaffServiceBays(),
    staleTime: 15_000,
    retry: false,
  });
  const techniciansQuery = useQuery({
    queryKey: ['staff-technicians'],
    queryFn: () => listStaffTechnicians(),
    staleTime: 60_000,
    retry: false,
  });
  const technicianTasksQuery = useQuery({
    queryKey: ['staff-technician-tasks'],
    queryFn: () => listStaffTechnicianTasks({ size: 200 }),
    staleTime: 30_000,
    retry: false,
  });

  const jobs = jobsQuery.data ?? [];
  const bays = baysQuery.data ?? [];
  const technicians = techniciansQuery.data ?? [];
  const bayLabel = useMemo(() => new Map(bays.map((bay) => [bay.bayNumber, bay])), [bays]);

  const userName = user?.displayName ?? '';
  const columns = useMemo(() => {
    const matchFilter = (job: StaffJobCard) => {
      if (filter === 'TODAY') return isTodayJob(job);
      if (filter === 'URGENT') return isUrgentJob(job);
      if (filter === 'MINE') return isMineJob(job, userName);
      return true;
    };
    return COLUMNS.map((column) => ({
      ...column,
      jobs: jobs.filter((job) => column.statuses.includes(job.status) && matchFilter(job)),
    }));
  }, [jobs, filter, userName]);

  const activeColumns = useMemo(() => columns.filter((column) => column.id !== 'done'), [columns]);
  const doneJobs = useMemo(() => {
    const done = columns.find((column) => column.id === 'done')?.jobs ?? [];
    return [...done].sort((left, right) => {
      const leftTime = new Date(left.endTime ?? left.handedOffAt ?? left.promisedAt ?? left.createdAt).getTime();
      const rightTime = new Date(right.endTime ?? right.handedOffAt ?? right.promisedAt ?? right.createdAt).getTime();
      return rightTime - leftTime;
    });
  }, [columns]);
  const doneFiltered = useMemo(() => {
    const query = doneSearch.trim().toLowerCase();
    if (!query) return doneJobs;
    return doneJobs.filter((job) =>
      [job.jobCardNumber, job.vin, job.advisorName ?? '', ...(job.technicianNames ?? [])].some((value) =>
        value.toLowerCase().includes(query),
      ),
    );
  }, [doneJobs, doneSearch]);

  const activeJobs = useMemo(
    () => jobs.filter((job) => !DONE_STATUSES.includes(job.status)),
    [jobs],
  );
  const busyBays = bays.filter((bay) => bay.status === 'BUSY').length;
  const urgentCount = activeJobs.filter(isUrgentJob).length;
  const todayCount = activeJobs.filter(isTodayJob).length;
  const mineCount = activeJobs.filter((job) => isMineJob(job, userName)).length;
  const filterItems = [
    { id: 'ALL' as const, label: 'Tất cả' },
    { id: 'TODAY' as const, label: 'Hôm nay', count: todayCount },
    { id: 'URGENT' as const, label: 'Sắp trễ', count: urgentCount },
    ...(mineCount > 0 || filter === 'MINE'
      ? [{ id: 'MINE' as const, label: 'Của tôi', count: mineCount }]
      : []),
  ];

  const notify = (message: string) => {
    setFlash(message);
    setError(null);
    setTimeout(() => setFlash(null), 3200);
  };

  const moveMutation = useMutation({
    mutationFn: ({ job, next }: { job: StaffJobCard; next: string }) => updateStaffJobCardStatus(job.id, next),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-service-bays'] });
      notify(`${updated.jobCardNumber} → ${statusOf(updated.status).label}.`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không chuyển được trạng thái. Tải lại rồi thử lại.'));
      setFlash(null);
    },
  });

  const bayActiveMutation = useMutation({
    mutationFn: ({ bayId, active }: { bayId: number; active: boolean }) =>
      setStaffServiceBayActive(bayId, active),
    onSuccess: (bay) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-service-bays'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      notify(
        `${bay.active ? 'Đã mở lại' : 'Đã tạm đóng'} khoang ${bay.bayNumber.replace('BAY-', '')}.`,
      );
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không cập nhật được trạng thái khoang.'));
      setFlash(null);
    },
  });
  const bayActionError = bayActiveMutation.isError
    ? describeWorkshopError(bayActiveMutation.error, 'Không cập nhật được trạng thái khoang.')
    : null;

  const onDrop = (event: DragEvent, column: (typeof COLUMNS)[number]) => {
    event.preventDefault();
    if (!canAssign) return;
    const id = event.dataTransfer.getData('text/plain') || dragging;
    setDragging(null);
    if (!id) return;
    const job = jobs.find((item) => item.id === id);
    if (!job) return;
    const next = NEXT_STATUS[job.status];
    const draggable = DRAG_TRANSITIONS[job.status];
    if (draggable && column.statuses.includes(draggable)) {
      // BE không chặn vào Thi công khi xe chưa được phân khoang/KTV — FE giữ chốt ở đây.
      if (draggable === 'IN_PROGRESS' && !job.bayNumber && (job.technicianNames?.length ?? 0) === 0) {
        setError(`${job.jobCardNumber}: chưa phân khoang/KTV — mở Job Card phân công trước khi bắt đầu thi công.`);
        setFlash(null);
        return;
      }
      moveMutation.mutate({ job, next: draggable });
      return;
    }
    if (next && !draggable) {
      setError(
        `${job.jobCardNumber}: bước «${statusOf(next).label}» làm ở ${HANDLED_ELSEWHERE[next] ?? 'màn chuyên trách'}, không kéo trên bảng.`,
      );
      return;
    }
    setError(
      next
        ? `${job.jobCardNumber}: bước kế tiếp là "${statusOf(next).label}" — kéo sang cột tương ứng.`
        : `${job.jobCardNumber} không còn bước chuyển trạng thái.`,
    );
  };

  const selectedBay = bayDetail ? bayLabel.get(bayDetail) : undefined;
  const bayJob = useMemo(
    () => (bayDetail ? jobs.find((job) => job.bayNumber === bayDetail) : undefined),
    [jobs, bayDetail],
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ"
        title="Điều phối khoang"
        sub={
          canAssign
            ? 'Kéo thẻ chỉ cho bước vận hành: đã duyệt → thi công → gửi QC. Báo giá, khách duyệt, QC đạt, thu tiền, bàn giao làm ở màn chuyên trách.'
            : 'Theo dõi tiến độ theo khoang. Việc kéo thẻ/điều phối thuộc quản đốc xưởng.'
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented value={filter} onChange={setFilter} items={filterItems} />
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void jobsQuery.refetch();
            void baysQuery.refetch();
            void techniciansQuery.refetch();
            void technicianTasksQuery.refetch();
          }}
          disabled={
            jobsQuery.isFetching ||
            baysQuery.isFetching ||
            techniciansQuery.isFetching ||
            technicianTasksQuery.isFetching
          }
        >
          <RefreshCw
            size={14}
            className={jobsQuery.isFetching || technicianTasksQuery.isFetching ? 'animate-spin' : undefined}
          />{' '}
          Làm mới
        </Button>
      </div>

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}
      {error ? (
        <div className="fade-in rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          {error}
        </div>
      ) : null}

      <Card>
        <CardHead
          title="Sơ đồ khoang"
          sub={`${busyBays}/${bays.length} khoang đang sử dụng · ${technicians.filter((tech) => tech.status === 'BUSY').length}/${technicians.length} KTV đang bận`}
          action={<span className="text-[11px] font-bold text-muted">workshop-service</span>}
        />
        {baysQuery.isError ? (
          <p className="px-4 py-6 text-center text-[11.5px] text-muted">
            Tài khoản hiện tại không được xem sơ đồ khoang.
          </p>
        ) : (
          <div className="grid grid-cols-5 gap-1.5 p-3 sm:grid-cols-10 xl:grid-cols-[repeat(13,minmax(0,1fr))]">
            {bays.map((bay) => {
              const job = jobs.find((item) => item.bayNumber === bay.bayNumber);
              return (
                <button
                  key={bay.id}
                  type="button"
                  onClick={() => {
                    bayActiveMutation.reset();
                    setBayDetail(bay.bayNumber);
                  }}
                  title={job ? `${job.jobCardNumber} · ${job.vin}` : `${bay.bayNumber} · trống`}
                  className={cn(
                    'grid h-10 place-items-center rounded-xl border text-[11px] font-extrabold transition-transform hover:-translate-y-0.5',
                    BAY_TONE[bay.status] ?? BAY_TONE.AVAILABLE,
                  )}
                >
                  {bay.bayNumber.replace('BAY-', '')}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {jobsQuery.isPending ? (
        <Card>
          <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
            <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
            Đang tải Job Card…
          </div>
        </Card>
      ) : jobsQuery.isError ? (
        <Card>
          <EmptyState
            title="Không tải được Job Card"
            sub={describeWorkshopError(jobsQuery.error, 'Workshop-service không phản hồi. Thử lại sau ít phút.')}
            action={
              <Button variant="outline" onClick={() => jobsQuery.refetch()}>
                Thử lại
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid auto-cols-[minmax(260px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
            {activeColumns.map((column) => {
              const query = (columnQueries[column.id] ?? '').trim().toLowerCase();
              const urgentOnly = Boolean(columnUrgentOnly[column.id]);
              const visibleJobs = column.jobs.filter((job) => {
                if (urgentOnly && !isUrgentJob(job)) return false;
                if (!query) return true;
                const haystack = [
                  job.jobCardNumber,
                  job.vin,
                  job.vehicleModel ?? '',
                  job.customerName ?? '',
                  job.licensePlate ?? '',
                  job.advisorName ?? '',
                  ...(job.technicianNames ?? []),
                  jobOwnerLabel(job),
                  SERVICE_TYPE_LABEL[job.serviceType] ?? job.serviceType,
                  job.bayNumber ?? '',
                ]
                  .join(' ')
                  .toLowerCase();
                return haystack.includes(query);
              });
              const filtering = Boolean(query) || urgentOnly;
              return (
              <section
                key={column.id}
                data-kanban-column={column.id}
                onDragOver={(event) => {
                  if (canAssign) event.preventDefault();
                }}
                onDrop={(event) => onDrop(event, column)}
                style={{ maxHeight: 'max(484px, calc(100dvh - 416px))' }}
                className="flex min-h-[484px] flex-col rounded-2xl border border-line/80 bg-mist-2/60 p-2"
              >
                <header className="flex shrink-0 items-center justify-between px-1.5 py-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn('size-2 rounded-full', COLUMN_ACCENT[column.id] ?? 'bg-gray-400')}
                      aria-hidden
                    />
                    <p className="text-[10.5px] font-extrabold tracking-[0.08em] text-ink-3 uppercase">
                      {column.label}
                    </p>
                  </div>
                  <span
                    className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-muted tabular-nums"
                    title={filtering ? `${visibleJobs.length}/${column.jobs.length} thẻ khớp bộ lọc` : undefined}
                  >
                    {filtering ? `${visibleJobs.length}/${column.jobs.length}` : column.jobs.length}
                  </span>
                </header>

                <div className="mb-2 flex shrink-0 items-center gap-1.5 px-0.5">
                  <div className="relative min-w-0 flex-1">
                    <Search
                      size={12}
                      className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted"
                    />
                    <input
                      type="text"
                      value={columnQueries[column.id] ?? ''}
                      onChange={(event) =>
                        setColumnQueries((current) => ({ ...current, [column.id]: event.target.value }))
                      }
                      placeholder="Tìm VIN, mã lệnh…"
                      aria-label={`Tìm trong cột ${column.label}`}
                      className="h-8 w-full rounded-lg border border-line bg-white pr-7 pl-6 text-[11px] text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none"
                    />
                    {query ? (
                      <button
                        type="button"
                        aria-label={`Xóa tìm kiếm cột ${column.label}`}
                        onClick={() =>
                          setColumnQueries((current) => ({ ...current, [column.id]: '' }))
                        }
                        className="absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
                      >
                        <X size={12} />
                      </button>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    aria-pressed={urgentOnly}
                    aria-label={`Chỉ thẻ Gấp trong cột ${column.label}`}
                    title="Chỉ thẻ Gấp"
                    onClick={() =>
                      setColumnUrgentOnly((current) => ({
                        ...current,
                        [column.id]: !current[column.id],
                      }))
                    }
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
                      urgentOnly
                        ? 'border-red-200 bg-red-50 text-red-600'
                        : 'border-line bg-white text-muted hover:border-ink/25 hover:text-ink',
                    )}
                  >
                    <Flame size={13} />
                  </button>
                </div>

                <div
                  data-kanban-cards={column.id}
                  className="thin-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pr-1"
                >
                  {visibleJobs.map((job) => {
                    const status = statusOf(job.status);
                    const urgent = isUrgentJob(job);
                    const technicianNames = job.technicianNames ?? [];
                    const flow = parseFlowMeta(job.initialSymptoms).meta;
                    const inspectionPkg = inspectionPackageOf(
                      job.inspectionPackageCode ?? flow.inspectionPackage,
                      inspectionCatalog,
                    );
                    const inspectionOnly = (job.resolution ?? flow.resolution) === 'INSPECTION_ONLY';
                    const ownerName = technicianNames[0] ?? job.advisorName ?? 'Chưa phân công';
                    const deadline = promisedDeadline(job);
                    return (
                      <article
                        key={job.id}
                        draggable={canAssign}
                        onDragStart={(event) => {
                          if (!canAssign) return;
                          event.dataTransfer.setData('text/plain', job.id);
                          setDragging(job.id);
                        }}
                        onClick={() => navigate(`/staff/service/job-cards/${job.id}`)}
                        title={`${job.jobCardNumber} · VIN ${job.vin}`}
                        className={cn(
                          'group flex h-[192px] shrink-0 flex-col rounded-2xl border border-line bg-white p-3 shadow-[0_1px_2px_rgba(10,12,16,0.05)] transition-all hover:border-brand-200 hover:shadow-md',
                          canAssign && 'cursor-grab active:cursor-grabbing',
                        )}
                      >
                        <div className="flex items-center gap-1.5">
                          <Badge tone={status.tone} className="shrink-0 whitespace-nowrap">
                            {status.label}
                          </Badge>
                          {urgent ? (
                            <Badge tone="danger" className="shrink-0 whitespace-nowrap">
                              Gấp
                            </Badge>
                          ) : null}
                          <span
                            className="min-w-0 flex-1 truncate text-right font-mono text-[10.5px] leading-4 text-muted"
                            title={job.jobCardNumber}
                          >
                            {job.jobCardNumber}
                          </span>
                        </div>

                        <p className="mt-2 truncate text-[14px] leading-5">
                          <VehicleLabel vin={job.vin} />
                        </p>

                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span
                            className="min-w-0 truncate font-mono text-[10.5px] text-muted/80"
                            title={job.vin}
                          >
                            {job.vin}
                          </span>
                          {job.bayNumber ? (
                            <span className="shrink-0 rounded-md bg-brand-50 px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap text-brand-700">
                              Khoang {job.bayNumber.replace('BAY-', '')}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-ink-3">
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <Wrench size={12} className="shrink-0 text-muted" />
                            <span className="truncate">
                              {SERVICE_TYPE_LABEL[job.serviceType] ?? job.serviceType}
                            </span>
                          </span>
                          {inspectionPkg || inspectionOnly ? (
                            <span
                              className={cn(
                                'shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] font-bold whitespace-nowrap',
                                inspectionOnly && flow.deferredRepair
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-brand-50 text-brand-700',
                              )}
                              title={
                                inspectionOnly
                                  ? flow.deferredRepair
                                    ? 'Chỉ kiểm tra — hẹn sửa sau'
                                    : 'Chỉ kiểm tra'
                                  : `Gói ${inspectionPkg?.name ?? 'kiểm tra'}`
                              }
                            >
                              {inspectionOnly
                                ? flow.deferredRepair
                                  ? 'Hẹn sửa sau'
                                  : 'Chỉ kiểm tra'
                                : `Gói ${inspectionPkg?.name ?? 'KT'}`}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-1.5 flex items-center">
                          <span
                            className={cn(
                              'inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] leading-4 font-bold tabular-nums',
                              deadline.tone === 'danger'
                                ? 'bg-red-50 text-red-700'
                                : deadline.tone === 'warn'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-mist text-muted',
                            )}
                            title={
                              job.promisedAt
                                ? `Hứa trả khách: ${formatDateTime(job.promisedAt)}`
                                : 'Chưa có giờ hẹn trả khách'
                            }
                          >
                            <Timer size={11} className="shrink-0" />
                            <span className="truncate">{deadline.label}</span>
                          </span>
                        </div>

                        <div className="mt-auto flex items-center justify-between gap-2 border-t border-line/80 pt-2 text-[11px] text-muted">
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <Avatar name={ownerName} size="md" />
                            <span
                              className="truncate"
                              title={
                                technicianNames.length > 0 ? technicianNames.join(', ') : jobOwnerLabel(job)
                              }
                            >
                              {jobOwnerLabel(job)}
                            </span>
                          </span>
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center gap-1 whitespace-nowrap tabular-nums',
                              urgent && 'font-bold text-red-600',
                            )}
                            title={job.promisedAt ? formatDateTime(job.promisedAt) : 'Chưa có giờ hẹn'}
                          >
                            <Clock3 size={11} className="shrink-0" />
                            {job.promisedAt ? formatBoardTime(job.promisedAt) : '—'}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                  {visibleJobs.length === 0 ? (
                    filtering && column.jobs.length > 0 ? (
                      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line/80 px-2 py-6 text-center text-[11px] text-muted">
                        <span>Không có thẻ khớp trong cột này.</span>
                        <button
                          type="button"
                          onClick={() => {
                            setColumnQueries((current) => ({ ...current, [column.id]: '' }));
                            setColumnUrgentOnly((current) => ({ ...current, [column.id]: false }));
                          }}
                          className="rounded-full border border-line bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink transition-colors hover:border-ink/25"
                        >
                          Xóa lọc
                        </button>
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-line/80 px-2 py-8 text-center text-[11px] text-muted">
                        {column.id === 'advisor'
                          ? 'Cố vấn đang kiểm tra/chốt báo giá'
                          : canAssign
                            ? column.id === 'working' || column.id === 'qc'
                              ? 'Kéo thẻ vào đây'
                              : 'Không nhận kéo thả'
                            : 'Không có xe'}
                      </p>
                    )
                  ) : null}
                </div>
              </section>
              );
            })}
          </div>

          <section data-kanban-done>
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3 py-3 pr-16 pl-4">
                <button
                  type="button"
                  aria-expanded={doneExpanded}
                  onClick={() => setDoneExpanded((value) => !value)}
                  className="flex min-w-0 items-center gap-2.5 text-left"
                >
                  <ChevronDown
                    size={16}
                    className={cn('shrink-0 text-muted transition-transform', !doneExpanded && '-rotate-90')}
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="text-[13.5px] font-extrabold text-ink">Hoàn tất</span>
                      <span className="rounded-full bg-mist px-2 py-0.5 text-[10px] font-extrabold text-muted tabular-nums">
                        {doneJobs.length}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[11.5px] text-muted">
                      Việc đã qua QC/bàn giao — thu gọn khỏi bảng vận hành
                    </span>
                  </span>
                </button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDoneSearch('');
                    setDoneOpen(true);
                  }}
                >
                  Xem tất cả ({doneJobs.length})
                </Button>
              </div>
              {doneExpanded ? (
                <div className="border-t border-line/70 p-2">
                  {doneJobs.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line/80 px-2 py-5 text-center text-[10.5px] text-muted">
                      Không có Job Card hoàn tất phù hợp bộ lọc.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-0.5">
                      {doneJobs.slice(0, DONE_PREVIEW_COUNT).map((job) => (
                        <li key={job.id}>
                          <DoneJobRow
                            job={job}
                            onOpen={() => navigate(`/staff/service/job-cards/${job.id}`)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  {doneJobs.length > DONE_PREVIEW_COUNT ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDoneSearch('');
                        setDoneOpen(true);
                      }}
                      className="mt-1 w-full rounded-xl px-2.5 py-2 text-center text-[11px] font-bold text-brand-600 transition-colors hover:bg-mist/80"
                    >
                      Xem thêm {doneJobs.length - DONE_PREVIEW_COUNT} thẻ hoàn tất
                    </button>
                  ) : null}
                </div>
              ) : null}
            </Card>
          </section>
        </div>
      )}

      <Drawer
        open={Boolean(bayDetail)}
        onClose={() => {
          bayActiveMutation.reset();
          setBayDetail(null);
        }}
        title={bayDetail ? `Khoang ${bayDetail.replace('BAY-', '')}` : ''}
        sub={selectedBay ? (selectedBay.status === 'BUSY' ? 'Đang sử dụng' : selectedBay.status === 'AVAILABLE' ? 'Trống' : 'Ngừng hoạt động') : undefined}
        footer={
          bayJob || (selectedBay && canManageBays) ? (
            <div className="flex w-full flex-col gap-2">
              {bayJob ? (
                <Button className="w-full" onClick={() => navigate(`/staff/service/job-cards/${bayJob.id}`)}>
                  <LayoutGrid size={15} /> Mở Job Card
                </Button>
              ) : null}
              {selectedBay && canManageBays ? (
                <>
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={bayActiveMutation.isPending || selectedBay.status === 'BUSY'}
                    onClick={() =>
                      bayActiveMutation.mutate({
                        bayId: selectedBay.id,
                        active: selectedBay.status === 'INACTIVE',
                      })
                    }
                  >
                    <Power size={15} />{' '}
                    {bayActiveMutation.isPending
                      ? 'Đang cập nhật…'
                      : selectedBay.status === 'INACTIVE'
                        ? 'Mở lại khoang'
                        : 'Tạm đóng khoang'}
                  </Button>
                  {selectedBay.status === 'BUSY' ? (
                    <p className="text-center text-[10.5px] text-muted">
                      Khoang đang có xe nên chưa thể tạm đóng.
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null
        }
      >
        {bayActionError ? (
          <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
            {bayActionError}
          </p>
        ) : null}
        {bayJob ? (
          <BayDetailPanel job={bayJob} canQuote={canQuote} />
        ) : (
          <p className="text-[12px] text-muted">
            {selectedBay?.status === 'INACTIVE'
              ? 'Khoang đang ngừng hoạt động.'
              : 'Khoang đang trống, sẵn sàng nhận xe.'}
          </p>
        )}
      </Drawer>

      <Drawer
        open={doneOpen}
        onClose={() => setDoneOpen(false)}
        title="Job Card hoàn tất"
        sub={`${doneJobs.length} thẻ gần đây${doneSearch.trim() ? ` · ${doneFiltered.length} khớp tìm kiếm` : ''}`}
      >
        <SearchInput
          value={doneSearch}
          onChange={setDoneSearch}
          placeholder="Tìm mã lệnh, VIN, cố vấn/KTV…"
          className="mb-3"
        />
        {doneFiltered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line px-3 py-8 text-center text-[11.5px] text-muted">
            {doneJobs.length === 0 ? 'Chưa có Job Card hoàn tất.' : 'Không tìm thấy Job Card phù hợp.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {doneFiltered.map((job) => (
              <li key={job.id}>
                <DoneJobRow
                  job={job}
                  onOpen={() => {
                    setDoneOpen(false);
                    navigate(`/staff/service/job-cards/${job.id}`);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Drawer>

      <TechnicianBubble
        technicians={technicians}
        tasks={technicianTasksQuery.data ?? []}
        onOpen={() => setTechnicianPanelOpen(true)}
      />
      <TechnicianLoadPanel
        open={technicianPanelOpen}
        onClose={() => setTechnicianPanelOpen(false)}
        technicians={technicians}
        tasks={technicianTasksQuery.data ?? []}
        jobs={jobs}
        isPending={techniciansQuery.isPending || technicianTasksQuery.isPending}
        isError={techniciansQuery.isError}
        tasksUnavailable={technicianTasksQuery.isError}
        onOpenJobCard={(jobCardId) => navigate(`/staff/service/job-cards/${jobCardId}`)}
      />
    </div>
  );
}
