import type { Tone } from '@mekong/ui';
import type { StaffJobCard, StaffJobTask } from '@mekong/api-client';

/**
 * Luồng "sau tiếp nhận → trước khi giao quản đốc" của cố vấn dịch vụ.
 *
 * BE hiện chưa có trường `requestMode` / `promisedAt` (ghi được) / trạng thái `INSPECTING`
 * và KTV chưa có endpoint ghi kết quả kiểm tra. Vì vậy FE tổ chức luồng bằng:
 *  - hạng mục `DIAGNOSIS` để mở việc kiểm tra cho xưởng;
 *  - khối marker `[WORKSHOP-FLOW]` trong `job_cards.initial_symptoms` để mang
 *    `requestMode`, `promisedAt`, ghi chú bàn giao (tạm thời, đã ghi trong tài liệu BE);
 *  - ghi chú của hạng mục `DIAGNOSIS` để mang kết quả kiểm tra về cố vấn.
 *
 * Khi BE bổ sung field thật, chỉ cần thay phần encode/parse marker, phần còn lại giữ nguyên.
 */

export type RequestMode = 'INSPECT_ONLY' | 'REPAIR_ON_REQUEST' | 'INSPECT_THEN_REPAIR';

export type FlowLane = 'FAST_LANE' | 'INSPECT_FIRST' | 'VERIFY_FIRST';

export const REQUEST_MODE_OPTIONS: { value: RequestMode; label: string; hint: string }[] = [
  {
    value: 'INSPECT_THEN_REPAIR',
    label: 'Kiểm tra rồi báo giá',
    hint: 'Khách chỉ mô tả triệu chứng; xưởng kiểm tra trước, cố vấn báo giá theo kết quả.',
  },
  {
    value: 'REPAIR_ON_REQUEST',
    label: 'Sửa đúng hạng mục khách yêu cầu',
    hint: 'Đã rõ việc và giá (gói bảo dưỡng, hạng mục khách chỉ định) — báo giá ngay.',
  },
  {
    value: 'INSPECT_ONLY',
    label: 'Chỉ kiểm tra, chưa sửa',
    hint: 'Báo phí kiểm tra và trả báo cáo; khách quyết định sửa sau.',
  },
];

export const REQUEST_MODE_LABEL: Record<RequestMode, string> = {
  INSPECT_ONLY: 'Chỉ kiểm tra',
  REPAIR_ON_REQUEST: 'Sửa theo yêu cầu',
  INSPECT_THEN_REPAIR: 'Kiểm tra rồi báo giá',
};

interface LaneMeta {
  label: string;
  tone: Tone;
  summary: string;
  needsInspection: boolean;
}

export const FLOW_LANE_META: Record<FlowLane, LaneMeta> = {
  FAST_LANE: {
    label: 'Làn nhanh',
    tone: 'success',
    summary: 'Phạm vi và giá đã rõ: chốt hạng mục → báo giá → khách duyệt → giao quản đốc.',
    needsInspection: false,
  },
  INSPECT_FIRST: {
    label: 'Kiểm tra rồi báo giá',
    tone: 'brand',
    summary: 'Xưởng kiểm tra trước; cố vấn dựa trên kết quả để lập báo giá rồi mới xin khách duyệt.',
    needsInspection: true,
  },
  VERIFY_FIRST: {
    label: 'Xác minh bảo hành/triệu hồi',
    tone: 'warn',
    summary: 'Đối chiếu VIN/chiến dịch, KTV xác nhận đúng lỗi trước khi lập báo giá 0đ hoặc theo bảo hành.',
    needsInspection: true,
  },
};

/* ------------------------------------------------------------------ */
/* Suy ra làn từ loại đặt lịch + hình thức khách chọn                  */
/* ------------------------------------------------------------------ */

/** Tiền tố note do cổng khách/staff ghi khi đặt lịch (xem AppointmentsPage). */
export function parseBookingMode(note?: string | null): RequestMode | null {
  if (!note) return null;
  const upper = note.toUpperCase();
  if (upper.includes('[CHỈ KIỂM TRA]')) return 'INSPECT_ONLY';
  if (upper.includes('[SỬA CHỮA THEO YÊU CẦU]')) return 'REPAIR_ON_REQUEST';
  return null;
}

export function suggestRequestMode(
  serviceType: string,
  note?: string | null,
  hasRequestedItems = true,
): RequestMode {
  const fromNote = parseBookingMode(note);
  if (fromNote) return fromNote;
  if (serviceType === 'PERIODIC_MAINTENANCE' || serviceType === 'RECALL' || serviceType === 'RECALL_SERVICE') {
    return 'REPAIR_ON_REQUEST';
  }
  return hasRequestedItems ? 'REPAIR_ON_REQUEST' : 'INSPECT_THEN_REPAIR';
}

export function deriveLane(serviceType: string, mode: RequestMode): FlowLane {
  if (serviceType === 'RECALL' || serviceType === 'RECALL_SERVICE' || serviceType === 'WARRANTY_CLAIM') {
    return 'VERIFY_FIRST';
  }
  if (mode === 'INSPECT_ONLY' || mode === 'INSPECT_THEN_REPAIR') return 'INSPECT_FIRST';
  if (serviceType === 'PERIODIC_MAINTENANCE') return 'FAST_LANE';
  return 'FAST_LANE';
}

/* ------------------------------------------------------------------ */
/* Marker [WORKSHOP-FLOW] trong initialSymptoms                        */
/* ------------------------------------------------------------------ */

const META_START = '[WORKSHOP-FLOW]';
const META_END = '[/WORKSHOP-FLOW]';
const META_BLOCK_RE = /\[WORKSHOP-FLOW\]([\s\S]*?)\[\/WORKSHOP-FLOW\]/;
const META_BLOCK_GLOBAL_RE = /\[WORKSHOP-FLOW\][\s\S]*?\[\/WORKSHOP-FLOW\]\s*/g;

export interface FlowMeta {
  requestMode?: RequestMode;
  lane?: FlowLane;
  /** Giờ hẹn trả khách, dạng `YYYY-MM-DDTHH:mm` (datetime-local) — tạm lưu trong marker. */
  promisedAt?: string;
  advisorNote?: string;
  keyReceived?: boolean;
  handedOffAt?: string;
  extraChecks?: string[];
}

const REQUEST_MODES: RequestMode[] = ['INSPECT_ONLY', 'REPAIR_ON_REQUEST', 'INSPECT_THEN_REPAIR'];
const FLOW_LANES: FlowLane[] = ['FAST_LANE', 'INSPECT_FIRST', 'VERIFY_FIRST'];

function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' / ').trim();
}

/** Giữ nguyên phần triệu chứng gốc, thay/thêm đúng một khối marker. */
export function encodeFlowMeta(text: string | null | undefined, meta: FlowMeta): string {
  const body = parseFlowMeta(text).body;
  const lines: string[] = [META_START];
  if (meta.requestMode) lines.push(`requestMode=${meta.requestMode}`);
  if (meta.lane) lines.push(`lane=${meta.lane}`);
  if (meta.promisedAt) lines.push(`promisedAt=${oneLine(meta.promisedAt)}`);
  if (meta.advisorNote?.trim()) lines.push(`advisorNote=${oneLine(meta.advisorNote)}`);
  if (meta.keyReceived != null) lines.push(`keyReceived=${meta.keyReceived ? 'true' : 'false'}`);
  if (meta.handedOffAt) lines.push(`handedOffAt=${oneLine(meta.handedOffAt)}`);
  if (meta.extraChecks?.length) lines.push(`extraChecks=${meta.extraChecks.map(oneLine).join(',')}`);
  lines.push(META_END);
  const block = lines.join('\n');
  return body ? `${body}\n${block}` : block;
}

export function parseFlowMeta(text?: string | null): { meta: FlowMeta; body: string } {
  if (!text) return { meta: {}, body: '' };
  const match = text.match(META_BLOCK_RE);
  const body = text.replace(META_BLOCK_GLOBAL_RE, '').trim();
  if (!match) return { meta: {}, body };

  const meta: FlowMeta = {};
  const checks: string[] = [];
  for (const raw of match[1].split('\n')) {
    const line = raw.trim();
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();
    if (!value) continue;
    if (key === 'requestMode' && REQUEST_MODES.includes(value as RequestMode)) {
      meta.requestMode = value as RequestMode;
    } else if (key === 'lane' && FLOW_LANES.includes(value as FlowLane)) {
      meta.lane = value as FlowLane;
    } else if (key === 'promisedAt') {
      meta.promisedAt = value;
    } else if (key === 'advisorNote') {
      meta.advisorNote = value;
    } else if (key === 'keyReceived') {
      meta.keyReceived = value === 'true';
    } else if (key === 'handedOffAt') {
      meta.handedOffAt = value;
    } else if (key === 'extraChecks') {
      checks.push(...value.split(',').map((entry) => entry.trim()).filter(Boolean));
    }
  }
  if (checks.length) meta.extraChecks = checks;
  return { meta, body };
}

export function promisedAtOf(job: Pick<StaffJobCard, 'promisedAt'>, meta: FlowMeta): string | null {
  return meta.promisedAt ?? job.promisedAt ?? null;
}

/* ------------------------------------------------------------------ */
/* Hạng mục & kết quả kiểm tra                                         */
/* ------------------------------------------------------------------ */

export function isDiagnosisTask(task: Pick<StaffJobTask, 'taskType'>): boolean {
  return (task.taskType ?? '').toUpperCase() === 'DIAGNOSIS';
}

export function diagnosisTasksOf(tasks: StaffJobTask[]): StaffJobTask[] {
  return tasks.filter(
    (task) => isDiagnosisTask(task) && task.status !== 'CANCELLED',
  );
}

export type DiagnosisState = 'NONE' | 'WAITING' | 'DONE';

export function diagnosisStateOf(tasks: StaffJobTask[]): DiagnosisState {
  const diagnosis = diagnosisTasksOf(tasks);
  if (diagnosis.length === 0) return 'NONE';
  if (diagnosis.every((task) => task.status === 'FINISHED')) return 'DONE';
  return 'WAITING';
}

/** Kết quả kiểm tra = ghi chú các hạng mục DIAGNOSIS (cố vấn/quản đốc nhập theo lời KTV). */
export function diagnosisNotes(tasks: StaffJobTask[]): string {
  return diagnosisTasksOf(tasks)
    .map((task) => (task.notes ?? '').trim())
    .filter(Boolean)
    .join('\n');
}

export interface FindingLine {
  name: string;
  hours?: number;
  rate?: number;
  raw: string;
}

/**
 * Mỗi dòng một phát hiện: `Tên hạng mục` hoặc `Tên hạng mục | giờ công | đơn giá`.
 * Giờ công chấp nhận dấu phẩy thập phân; đơn giá bỏ mọi ký tự không phải số.
 */
export function parseFindingLines(text: string): FindingLine[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((raw) => {
      const [namePart = '', hoursPart, ratePart] = raw.split('|').map((part) => part.trim());
      const hours = hoursPart ? Number(hoursPart.replace(',', '.')) : undefined;
      const rate = ratePart ? Number(ratePart.replace(/[^\d]/g, '')) : undefined;
      return {
        name: namePart,
        hours: hours != null && Number.isFinite(hours) && hours > 0 ? hours : undefined,
        rate: rate != null && Number.isFinite(rate) && rate > 0 ? rate : undefined,
        raw,
      };
    })
    .filter((finding) => finding.name.length >= 2);
}

/** Hướng dẫn kiểm tra gửi kèm hạng mục DIAGNOSIS để KTV biết cần tìm gì. */
export function encodeDiagnosisBrief(input: {
  requestMode: RequestMode;
  symptoms?: string | null;
  checks?: string[];
  note?: string | null;
}): string {
  const lines: string[] = [`Hình thức: ${REQUEST_MODE_LABEL[input.requestMode]}`];
  if (input.symptoms?.trim()) lines.push(`Triệu chứng khách khai: ${oneLine(input.symptoms)}`);
  const checks = (input.checks ?? []).filter(Boolean);
  if (checks.length) lines.push(`Chỉ định kiểm tra: ${checks.join(', ')}`);
  if (input.note?.trim()) lines.push(`Dặn dò riêng: ${oneLine(input.note)}`);
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Tiến trình hiển thị (gồm bước kiểm tra ảo khi BE chưa có INSPECTING) */
/* ------------------------------------------------------------------ */

export type FlowStageId =
  | 'INTAKE'
  | 'INSPECTING'
  | 'QUOTED'
  | 'CUSTOMER_APPROVED'
  | 'IN_PROGRESS'
  | 'QC'
  | 'PAYMENT_PENDING'
  | 'HANDOVER';

export interface FlowStage {
  id: FlowStageId;
  label: string;
}

export function flowStages(lane: FlowLane): FlowStage[] {
  const stages: FlowStage[] = [{ id: 'INTAKE', label: 'Tiếp nhận' }];
  if (FLOW_LANE_META[lane].needsInspection) {
    stages.push({ id: 'INSPECTING', label: 'Kiểm tra xe' });
  }
  stages.push(
    { id: 'QUOTED', label: 'Báo giá' },
    { id: 'CUSTOMER_APPROVED', label: 'Khách duyệt' },
    { id: 'IN_PROGRESS', label: 'Thi công' },
    { id: 'QC', label: 'QC' },
    { id: 'PAYMENT_PENDING', label: 'Quyết toán' },
    { id: 'HANDOVER', label: 'Bàn giao' },
  );
  return stages;
}

export function stageIndex(params: {
  status: string;
  lane: FlowLane;
  diagnosisState: DiagnosisState;
}): number {
  const stages = flowStages(params.lane);
  const indexOf = (stage: FlowStageId) => stages.findIndex((item) => item.id === stage);
  switch (params.status) {
    case 'INTAKE':
      if (!FLOW_LANE_META[params.lane].needsInspection) return indexOf('INTAKE');
      return params.diagnosisState === 'DONE' ? indexOf('QUOTED') : indexOf('INSPECTING');
    case 'QUOTED':
      return indexOf('QUOTED');
    case 'CUSTOMER_APPROVED':
      return indexOf('CUSTOMER_APPROVED');
    case 'IN_PROGRESS':
      return indexOf('IN_PROGRESS');
    case 'QC_PENDING':
    case 'QC_PASSED':
      return indexOf('QC');
    case 'PAYMENT_PENDING':
      return indexOf('PAYMENT_PENDING');
    case 'COMPLETED':
    case 'CLOSED':
      return indexOf('HANDOVER');
    default:
      return -1;
  }
}

/* ------------------------------------------------------------------ */
/* Cổng kiểm tra trước khi bàn giao / gửi báo giá                      */
/* ------------------------------------------------------------------ */

export interface FlowCheck {
  id: string;
  label: string;
  ok: boolean;
  detail?: string;
  hint?: string;
}

export function isBillableTask(task: StaffJobTask): boolean {
  return task.status !== 'CANCELLED' && task.approvalStatus !== 'REJECTED';
}

export function tasksNeedingCatalogPrice(tasks: StaffJobTask[]): StaffJobTask[] {
  return tasks.filter(
    (task) =>
      isBillableTask(task) &&
      !isDiagnosisTask(task) &&
      task.status !== 'FINISHED' &&
      Boolean(task.operationCode) &&
      (Number(task.standardLaborHours) <= 0 || Number(task.hourlyRate) <= 0),
  );
}

export function zeroLaborTasks(tasks: StaffJobTask[]): StaffJobTask[] {
  return tasks.filter(
    (task) =>
      isBillableTask(task) &&
      !isDiagnosisTask(task) &&
      (Number(task.standardLaborHours) <= 0 || Number(task.hourlyRate) <= 0),
  );
}

/** Hạng mục thiếu cả giờ công (chưa xác định phạm vi) — chặn gửi báo giá. */
export function tasksMissingHours(tasks: StaffJobTask[]): StaffJobTask[] {
  return tasks.filter(
    (task) => isBillableTask(task) && !isDiagnosisTask(task) && Number(task.standardLaborHours) <= 0,
  );
}

/** Hạng mục có giờ nhưng đơn giá 0 — có thể là dòng bảo hành/triệu hồi 0đ, chỉ cảnh báo. */
export function zeroRateTasks(tasks: StaffJobTask[]): StaffJobTask[] {
  return tasks.filter(
    (task) =>
      isBillableTask(task) && !isDiagnosisTask(task) && Number(task.standardLaborHours) > 0 && Number(task.hourlyRate) <= 0,
  );
}

export interface QuotationGuard {
  blockers: string[];
  warnings: string[];
  zeroLaborTasks: StaffJobTask[];
  pendingApprovalTasks: StaffJobTask[];
}

/** Chặn gửi báo giá khi hạng mục thiếu giờ công; cảnh báo dòng 0đ và hạng mục còn chờ khách duyệt. */
export function quotationSendGuard(tasks: StaffJobTask[]): QuotationGuard {
  const billable = tasks.filter(isBillableTask);
  const zeroLabor = zeroLaborTasks(tasks);
  const missingHours = tasksMissingHours(tasks);
  const zeroRate = zeroRateTasks(tasks);
  const pendingApproval = billable.filter((task) => task.approvalStatus === 'PENDING_APPROVAL');
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (billable.length === 0) {
    blockers.push('Chưa có hạng mục hợp lệ để báo giá.');
  } else if (missingHours.length > 0) {
    blockers.push(
      `${missingHours.length} hạng mục chưa có giờ công (${missingHours
        .slice(0, 3)
        .map((task) => task.taskName)
        .join(', ')}${missingHours.length > 3 ? '…' : ''}). Chọn mã thao tác hoặc nhập giờ công trước khi gửi.`,
    );
  }
  if (pendingApproval.length > 0) {
    warnings.push(
      `${pendingApproval.length} hạng mục còn chờ khách duyệt trên phiếu tiếp nhận — quản đốc sẽ không phân công được cho tới khi khách duyệt.`,
    );
  }
  if (zeroRate.length > 0) {
    warnings.push(
      `${zeroRate.length} hạng mục có đơn giá 0đ (${zeroRate
        .slice(0, 3)
        .map((task) => task.taskName)
        .join(', ')}${zeroRate.length > 3 ? '…' : ''}) — chỉ giữ 0đ nếu là bảo hành/triệu hồi, còn lại bổ sung đơn giá.`,
    );
  }
  return { blockers, warnings, zeroLaborTasks: zeroLabor, pendingApprovalTasks: pendingApproval };
}

export function handoffChecklist(params: {
  job: Pick<
    StaffJobCard,
    'intakeOdometer' | 'fuelLevel' | 'foremanId' | 'serviceAdvisorId' | 'intakePhotos'
  >;
  symptoms: string;
  meta: FlowMeta;
  tasks: StaffJobTask[];
  lane: FlowLane;
}): FlowCheck[] {
  const { job, symptoms, meta, tasks, lane } = params;
  const billable = tasks.filter(isBillableTask);
  const priced = billable.filter((task) => !isDiagnosisTask(task));
  const zeroLabor = zeroLaborTasks(tasks);
  const options = tasks.filter((task) => task.status === 'PENDING' || task.status === 'DISPATCHED');
  const needsInspection = FLOW_LANE_META[lane].needsInspection;
  const statuses = new Set(options.map((task) => task.approvalStatus ?? 'NOT_REQUIRED'));

  return [
    {
      id: 'vehicle',
      label: 'Đủ định danh xe & số km',
      ok: job.intakeOdometer != null && Boolean(job.fuelLevel),
      detail:
        job.intakeOdometer != null
          ? `${job.intakeOdometer.toLocaleString('vi-VN')} km · ${job.fuelLevel ?? '—'}`
          : 'Thiếu số km hoặc mức nhiên liệu',
      hint: 'Sửa ở "Sửa tiếp nhận" nếu thiếu.',
    },
    {
      id: 'symptoms',
      label: 'Có yêu cầu/triệu chứng khách khai',
      ok: symptoms.trim().length > 0,
      detail: symptoms.trim() ? undefined : 'Chưa ghi triệu chứng gốc',
    },
    {
      id: 'photos',
      label: 'Có ảnh hiện trạng',
      ok: (job.intakePhotos ?? []).length > 0,
      detail: `${(job.intakePhotos ?? []).length} ảnh`,
      hint: 'Ảnh giúp tránh tranh chấp khi KTV tháo lắp.',
    },
    {
      id: 'promised',
      label: 'Chốt giờ hẹn trả khách',
      ok: Boolean(meta.promisedAt),
      detail: meta.promisedAt ?? 'Chưa nhập',
      hint: 'Quản đốc dùng để xếp khoang/KTV; BE chưa lưu field này (xem tài liệu BE).',
    },
    {
      id: 'handoffNote',
      label: 'Ghi chú bàn giao (chìa khóa, giấy tờ)',
      ok: Boolean(meta.advisorNote?.trim()) || meta.keyReceived === true,
      detail: meta.keyReceived === true ? 'Đã nhận chìa khóa/giấy tờ' : undefined,
    },
    {
      id: 'priced',
      label: 'Hạng mục đã có giờ công/đơn giá',
      ok: priced.length > 0 && zeroLabor.length === 0,
      detail:
        priced.length === 0
          ? 'Chưa có hạng mục tính tiền'
          : zeroLabor.length > 0
            ? `${zeroLabor.length} hạng mục còn 0 giờ/0đ`
            : `${priced.length} hạng mục`,
      hint: 'Chọn mã thao tác trong danh mục để BE điền giờ công + đơn giá.',
    },
    ...(needsInspection
      ? [
          {
            id: 'inspection',
            label: 'Có việc kiểm tra cho xưởng',
            ok: diagnosisTasksOf(tasks).length > 0,
            detail:
              diagnosisTasksOf(tasks).length > 0
                ? `${diagnosisTasksOf(tasks).length} hạng mục chẩn đoán`
                : 'Chưa tạo hạng mục kiểm tra',
            hint: 'Tạo hạng mục DIAGNOSIS để quản đốc giao KTV kiểm tra trước khi báo giá.',
          },
        ]
      : []),
    {
      id: 'foreman',
      label: 'Đã có quản đốc nhận',
      ok: Boolean(job.foremanId) && Boolean(job.serviceAdvisorId),
      detail: job.foremanId ? 'BE đã gán quản đốc' : 'Chưa gán quản đốc',
    },
    {
      id: 'approval',
      label: 'Hạng mục đã duyệt (không còn chờ khách)',
      ok: options.length === 0 || !statuses.has('PENDING_APPROVAL'),
      detail:
        options.length === 0
          ? 'Không còn hạng mục chờ điều phối'
          : statuses.has('PENDING_APPROVAL')
            ? 'Còn hạng mục PENDING_APPROVAL'
            : 'Tất cả hạng mục đã duyệt/không cần duyệt',
      hint: 'BE chặn phân công hạng mục PENDING_APPROVAL (xem tài liệu BE).',
    },
  ];
}
