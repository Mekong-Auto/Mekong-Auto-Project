import type { Tone } from '@mekong/ui';
import type { StaffJobCard, StaffJobTask } from '@mekong/api-client';
import type {
  InspectionResolution,
  RepairChoice,
  RepairChoiceStatus,
  WorkAuthStatus,
  WorkAuthorization,
} from './inspection';
import { branchTasksOf, isZeroCostTask, type VerifyBranch } from './warranty-recall';

/**
 * Luồng "sau tiếp nhận → trước khi giao quản đốc" của cố vấn dịch vụ.
 *
 * BE đã có trạng thái `INSPECTING` và báo cáo kiểm tra structured; FE vẫn giữ:
 *  - hạng mục `DIAGNOSIS` cho tương thích luồng cũ và hiển thị tiến độ;
 *  - khối marker `[WORKSHOP-FLOW]` trong `job_cards.initial_symptoms` cho phần BE chưa có
 *    field structured (lựa chọn sửa, ủy quyền, override phí, hoãn sửa);
 *  - ghi chú hạng mục `DIAGNOSIS` như fallback cho Job Card legacy không có gói kiểm tra.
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
    summary:
      'Đối chiếu chính sách triệu hồi theo VIN hoặc hạn bảo hành, KTV xác nhận đúng lỗi; việc thuộc chính sách đi 0đ, chỉ phát sinh ngoài chính sách mới báo giá.',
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
  // Sửa chữa chung: khách không biết chính xác cần làm gì — luôn kiểm tra/chẩn đoán trước rồi mới báo giá.
  if (serviceType === 'GENERAL_REPAIR') return 'INSPECT_THEN_REPAIR';
  if (serviceType === 'WARRANTY_CLAIM') return 'REPAIR_ON_REQUEST';
  return hasRequestedItems ? 'REPAIR_ON_REQUEST' : 'INSPECT_THEN_REPAIR';
}

export function deriveLane(serviceType: string, mode: RequestMode): FlowLane {
  if (serviceType === 'RECALL' || serviceType === 'RECALL_SERVICE' || serviceType === 'WARRANTY_CLAIM') {
    return 'VERIFY_FIRST';
  }
  // Sửa chữa chung không có hạng mục/giá chốt trước → không có làn nhanh, luôn kiểm tra trước.
  if (serviceType === 'GENERAL_REPAIR') return 'INSPECT_FIRST';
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
  /** Giờ hẹn trả khách dạng `YYYY-MM-DDTHH:mm` — chỉ fallback cho hồ sơ cũ; ưu tiên JobCard.promisedAt. */
  promisedAt?: string;
  advisorNote?: string;
  keyReceived?: boolean;
  handedOffAt?: string;
  extraChecks?: string[];
  /* ----- Nhánh "Chỉ kiểm tra" (tạm lưu khi BE chưa có cột riêng) ----- */
  /** Quyết định của khách sau khi kiểm tra. */
  resolution?: InspectionResolution;
  resolutionAt?: string;
  /** Mã gói kiểm tra + hệ thống khách chọn. */
  inspectionPackage?: string;
  inspectionSystems?: string[];
  /** Phí kiểm tra phải thu (đã áp miễn/giảm theo quyết định). */
  inspectionFee?: number;
  /** Quản đốc đã nghiệm thu kết quả kỹ thuật. */
  foremanAccepted?: boolean;
  foremanAcceptedAt?: string;
  /** Quyết định đồng ý/từ chối/hẹn sau của khách cho từng hạng mục "Cần xử lý". */
  repairChoices?: RepairChoice[];
  /** Thời điểm đã tạo hạng mục sửa từ các mục khách đồng ý (chống tạo trùng trên FE). */
  repairTasksAt?: string;
  /** Khách hẹn sửa ngày khác — kết thúc nhánh chỉ kiểm tra nhưng giữ khuyến nghị. */
  deferredRepair?: boolean;
  /** Ghi chú khi chốt quyết định (lý do hẹn sau, thỏa thuận riêng…). */
  resolutionNote?: string;
  /** Lý do thu khác chính sách phí kiểm tra (cần quản lý duyệt ở BE). */
  feeOverrideReason?: string;
  /** Các lần xin duyệt phát sinh giữa chừng. */
  workAuth?: WorkAuthorization[];
  /* ----- Nhánh gói bảo dưỡng (khách chọn gói khi đặt lịch) ----- */
  /** Gói bảo dưỡng đã chọn — phần trong gói coi như khách đã duyệt phạm vi/giá. */
  packagePreapproved?: boolean;
  packageName?: string;
  /** Số hạng mục phát sinh ngoài gói tại lúc bàn giao (cần khách duyệt riêng). */
  packageExtras?: number;
  /* ----- Nhánh "Sửa chữa chung" (khách chưa biết cần làm gì) ----- */
  /** Chẩn đoán sơ bộ cố vấn ghi tại quầy trước khi bàn giao. */
  prediagSymptoms?: string;
  prediagFindings?: string;
  prediagChecks?: string[];
  prediagAt?: string;
  /* ----- Nhánh bảo hành / triệu hồi (xác minh theo chính sách) ----- */
  /** Nhánh chính sách đã chọn; chưa có thì phiếu chưa được xác minh. */
  verifyBranch?: VerifyBranch;
  recallCampaignId?: string;
  recallCampaignName?: string;
  recallRemedyType?: string;
  warrantyClaimId?: number;
  /** Snapshot hạn bảo hành lúc xác minh để phiếu in giữ đúng căn cứ. */
  warrantyEndDate?: string;
  verifiedAt?: string;
  verifyNote?: string;
  /** Có hạng mục khách tự trả ngoài chính sách — mới cần báo giá/duyệt/quyết toán. */
  customerPayExtras?: boolean;
}

const REQUEST_MODES: RequestMode[] = ['INSPECT_ONLY', 'REPAIR_ON_REQUEST', 'INSPECT_THEN_REPAIR'];
const FLOW_LANES: FlowLane[] = ['FAST_LANE', 'INSPECT_FIRST', 'VERIFY_FIRST'];
const VERIFY_BRANCHES: VerifyBranch[] = ['WARRANTY', 'RECALL'];
const RESOLUTIONS: InspectionResolution[] = ['PENDING', 'INSPECTION_ONLY', 'REPAIR'];
const WORK_AUTH_STATUSES: WorkAuthStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];
const REPAIR_CHOICE_STATUSES: RepairChoiceStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'DEFERRED'];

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
  if (meta.resolution) lines.push(`resolution=${meta.resolution}`);
  if (meta.resolutionAt) lines.push(`resolutionAt=${oneLine(meta.resolutionAt)}`);
  if (meta.inspectionPackage) lines.push(`inspectionPackage=${oneLine(meta.inspectionPackage).toUpperCase()}`);
  if (meta.inspectionSystems?.length) {
    lines.push(`inspectionSystems=${meta.inspectionSystems.map((code) => code.toUpperCase()).join(',')}`);
  }
  if (meta.inspectionFee != null) lines.push(`inspectionFee=${Math.max(0, Math.round(meta.inspectionFee))}`);
  if (meta.foremanAccepted != null) lines.push(`foremanAccepted=${meta.foremanAccepted ? 'true' : 'false'}`);
  if (meta.foremanAcceptedAt) lines.push(`foremanAcceptedAt=${oneLine(meta.foremanAcceptedAt)}`);
  const safeMeta = (value?: string) => oneLine(value ?? '').replace(/\|/g, '/');
  for (const entry of meta.repairChoices ?? []) {
    if (entry.status === 'PENDING') continue;
    lines.push(
      `repairChoice=${[
        safeMeta(entry.groupCode).toUpperCase(),
        entry.status,
        safeMeta(entry.item),
        safeMeta(entry.decidedAt ?? ''),
      ].join('|')}`,
    );
  }
  if (meta.repairTasksAt) lines.push(`repairTasksAt=${oneLine(meta.repairTasksAt)}`);
  if (meta.deferredRepair != null) lines.push(`deferredRepair=${meta.deferredRepair ? 'true' : 'false'}`);
  if (meta.resolutionNote?.trim()) lines.push(`resolutionNote=${safeMeta(meta.resolutionNote)}`);
  if (meta.feeOverrideReason?.trim()) lines.push(`feeOverrideReason=${safeMeta(meta.feeOverrideReason)}`);
  if (meta.packagePreapproved != null) {
    lines.push(`packagePreapproved=${meta.packagePreapproved ? 'true' : 'false'}`);
  }
  if (meta.packageName?.trim()) lines.push(`packageName=${oneLine(meta.packageName)}`);
  if (meta.packageExtras != null) lines.push(`packageExtras=${Math.max(0, Math.round(meta.packageExtras))}`);
  if (meta.prediagSymptoms?.trim()) lines.push(`prediagSymptoms=${oneLine(meta.prediagSymptoms)}`);
  if (meta.prediagFindings?.trim()) lines.push(`prediagFindings=${oneLine(meta.prediagFindings)}`);
  if (meta.prediagChecks?.length) lines.push(`prediagChecks=${meta.prediagChecks.map(oneLine).join(',')}`);
  if (meta.prediagAt) lines.push(`prediagAt=${oneLine(meta.prediagAt)}`);
  if (meta.verifyBranch) lines.push(`verifyBranch=${meta.verifyBranch}`);
  if (meta.recallCampaignId) lines.push(`recallCampaignId=${safeMeta(meta.recallCampaignId)}`);
  if (meta.recallCampaignName?.trim()) lines.push(`recallCampaignName=${safeMeta(meta.recallCampaignName)}`);
  if (meta.recallRemedyType) lines.push(`recallRemedyType=${oneLine(meta.recallRemedyType)}`);
  if (meta.warrantyClaimId != null) lines.push(`warrantyClaimId=${Math.max(0, Math.round(meta.warrantyClaimId))}`);
  if (meta.warrantyEndDate) lines.push(`warrantyEndDate=${oneLine(meta.warrantyEndDate)}`);
  if (meta.verifiedAt) lines.push(`verifiedAt=${oneLine(meta.verifiedAt)}`);
  if (meta.verifyNote?.trim()) lines.push(`verifyNote=${safeMeta(meta.verifyNote)}`);
  if (meta.customerPayExtras != null) {
    lines.push(`customerPayExtras=${meta.customerPayExtras ? 'true' : 'false'}`);
  }
  for (const entry of meta.workAuth ?? []) {
    const safe = safeMeta;
    lines.push(
      `workAuth=${[
        safe(entry.id),
        entry.status,
        Math.max(0, Math.round(entry.amount)),
        safe(entry.requestedAt),
        safe(entry.decidedAt ?? ''),
        safe(entry.reason),
        safe(entry.note ?? ''),
      ].join('|')}`,
    );
  }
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
  const systems: string[] = [];
  const authorizations: WorkAuthorization[] = [];
  const repairChoices: RepairChoice[] = [];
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
    } else if (key === 'resolution' && RESOLUTIONS.includes(value as InspectionResolution)) {
      meta.resolution = value as InspectionResolution;
    } else if (key === 'resolutionAt') {
      meta.resolutionAt = value;
    } else if (key === 'inspectionPackage') {
      meta.inspectionPackage = value.toUpperCase();
    } else if (key === 'inspectionSystems') {
      systems.push(...value.split(',').map((entry) => entry.trim().toUpperCase()).filter(Boolean));
    } else if (key === 'inspectionFee') {
      const amount = Number(value);
      if (Number.isFinite(amount)) meta.inspectionFee = amount;
    } else if (key === 'foremanAccepted') {
      meta.foremanAccepted = value === 'true';
    } else if (key === 'foremanAcceptedAt') {
      meta.foremanAcceptedAt = value;
    } else if (key === 'repairChoice') {
      const [groupCode = '', choiceStatus = '', item = '', decidedAt = ''] = value.split('|');
      if (
        groupCode &&
        item &&
        REPAIR_CHOICE_STATUSES.includes(choiceStatus as RepairChoiceStatus) &&
        choiceStatus !== 'PENDING'
      ) {
        repairChoices.push({
          groupCode: groupCode.toUpperCase(),
          item,
          status: choiceStatus as RepairChoiceStatus,
          decidedAt: decidedAt || undefined,
        });
      }
    } else if (key === 'repairTasksAt') {
      meta.repairTasksAt = value;
    } else if (key === 'deferredRepair') {
      meta.deferredRepair = value === 'true';
    } else if (key === 'resolutionNote') {
      meta.resolutionNote = value;
    } else if (key === 'feeOverrideReason') {
      meta.feeOverrideReason = value;
    } else if (key === 'packagePreapproved') {
      meta.packagePreapproved = value === 'true';
    } else if (key === 'packageName') {
      meta.packageName = value;
    } else if (key === 'packageExtras') {
      const count = Number(value);
      if (Number.isFinite(count)) meta.packageExtras = Math.max(0, Math.round(count));
    } else if (key === 'prediagSymptoms') {
      meta.prediagSymptoms = value;
    } else if (key === 'prediagFindings') {
      meta.prediagFindings = value;
    } else if (key === 'prediagChecks') {
      meta.prediagChecks = value.split(',').map((entry) => entry.trim()).filter(Boolean);
    } else if (key === 'prediagAt') {
      meta.prediagAt = value;
    } else if (key === 'verifyBranch' && VERIFY_BRANCHES.includes(value as VerifyBranch)) {
      meta.verifyBranch = value as VerifyBranch;
    } else if (key === 'recallCampaignId') {
      meta.recallCampaignId = value;
    } else if (key === 'recallCampaignName') {
      meta.recallCampaignName = value;
    } else if (key === 'recallRemedyType') {
      meta.recallRemedyType = value;
    } else if (key === 'warrantyClaimId') {
      const claimId = Number(value);
      if (Number.isFinite(claimId)) meta.warrantyClaimId = Math.max(0, Math.round(claimId));
    } else if (key === 'warrantyEndDate') {
      meta.warrantyEndDate = value;
    } else if (key === 'verifiedAt') {
      meta.verifiedAt = value;
    } else if (key === 'verifyNote') {
      meta.verifyNote = value;
    } else if (key === 'customerPayExtras') {
      meta.customerPayExtras = value === 'true';
    } else if (key === 'workAuth') {
      const [id = '', status = '', amount = '', requestedAt = '', decidedAt = '', reason = '', note = ''] =
        value.split('|');
      if (id && WORK_AUTH_STATUSES.includes(status as WorkAuthStatus)) {
        authorizations.push({
          id,
          status: status as WorkAuthStatus,
          amount: Number(amount) || 0,
          requestedAt,
          decidedAt: decidedAt || undefined,
          reason,
          note: note || undefined,
        });
      }
    }
  }
  if (checks.length) meta.extraChecks = checks;
  if (systems.length) meta.inspectionSystems = systems;
  if (authorizations.length) meta.workAuth = authorizations;
  if (repairChoices.length) meta.repairChoices = repairChoices;
  return { meta, body };
}

export function promisedAtOf(job: Pick<StaffJobCard, 'promisedAt'>, meta: FlowMeta): string | null {
  return job.promisedAt ?? meta.promisedAt ?? null;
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

/** Hạng mục DIAGNOSIS đang giữ kết quả kiểm tra (ưu tiên hạng mục còn mở). */
export function primaryDiagnosisTask(tasks: StaffJobTask[]): StaffJobTask | null {
  const diagnosis = diagnosisTasksOf(tasks);
  return diagnosis.find((task) => task.status !== 'FINISHED') ?? diagnosis[0] ?? null;
}

/** Mọi hạng mục DIAGNOSIS đều hoàn thành (KTV đã báo kết quả). */
export function allDiagnosisFinished(tasks: StaffJobTask[]): boolean {
  const diagnosis = diagnosisTasksOf(tasks);
  return diagnosis.length > 0 && diagnosis.every((task) => task.status === 'FINISHED');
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
  findings?: string | null;
  checks?: string[];
  note?: string | null;
}): string {
  const lines: string[] = [`Hình thức: ${REQUEST_MODE_LABEL[input.requestMode]}`];
  if (input.symptoms?.trim()) lines.push(`Triệu chứng khách khai: ${oneLine(input.symptoms)}`);
  if (input.findings?.trim()) lines.push(`Chẩn đoán sơ bộ của cố vấn: ${oneLine(input.findings)}`);
  const checks = (input.checks ?? []).filter(Boolean);
  if (checks.length) lines.push(`Chỉ định kiểm tra: ${checks.join(', ')}`);
  if (input.note?.trim()) lines.push(`Dặn dò riêng: ${oneLine(input.note)}`);
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Tiến trình hiển thị */
/* ------------------------------------------------------------------ */

export type FlowStageId =
  | 'INTAKE'
  | 'INSPECTING'
  | 'VERIFY'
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

export interface FlowStageOptions {
  /** Chỉ bảo hành/triệu hồi có phát sinh khách tự trả mới mở bước báo giá/duyệt/quyết toán. */
  customerPayExtras?: boolean;
}

export function flowStages(lane: FlowLane, options: FlowStageOptions = {}): FlowStage[] {
  if (lane === 'VERIFY_FIRST') {
    const customerPay = options.customerPayExtras === true;
    return [
      { id: 'INTAKE', label: 'Tiếp nhận' },
      { id: 'VERIFY', label: 'Xác minh chính sách' },
      ...(customerPay
        ? ([
            { id: 'QUOTED', label: 'Báo giá phát sinh' },
            { id: 'CUSTOMER_APPROVED', label: 'Khách duyệt' },
          ] as FlowStage[])
        : []),
      { id: 'IN_PROGRESS', label: 'Thi công' },
      { id: 'QC', label: 'QC' },
      ...(customerPay ? ([{ id: 'PAYMENT_PENDING', label: 'Quyết toán' }] as FlowStage[]) : []),
      { id: 'HANDOVER', label: 'Bàn giao' },
    ];
  }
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
  customerPayExtras?: boolean;
  verifyStarted?: boolean;
}): number {
  const stages = flowStages(params.lane, { customerPayExtras: params.customerPayExtras });
  const indexOf = (stage: FlowStageId) => stages.findIndex((item) => item.id === stage);
  if (params.lane === 'VERIFY_FIRST') {
    const verifyAt = params.verifyStarted ? indexOf('VERIFY') : indexOf('INTAKE');
    switch (params.status) {
      case 'INTAKE':
        return verifyAt;
      case 'INSPECTING':
        return indexOf('VERIFY') >= 0 ? indexOf('VERIFY') : verifyAt;
      case 'QUOTED':
      case 'CUSTOMER_APPROVED':
        // BE vẫn bắt đi qua chuỗi thương mại; với chính sách 0đ, FE gộp về bước xác minh.
        return verifyAt;
      case 'IN_PROGRESS':
      case 'WAITING_PARTS':
        return indexOf('IN_PROGRESS');
      case 'QC_PENDING':
        return indexOf('QC');
      case 'QC_PASSED':
        // QC đã xong: bước kế tiếp (Quyết toán nếu có thu tiền, ngược lại Bàn giao) là bước hiện tại.
        return Math.min(indexOf('QC') + 1, stages.length - 1);
      case 'PAYMENT_PENDING':
        return indexOf('HANDOVER');
      case 'COMPLETED':
      case 'CLOSED':
        return stages.length;
      case 'INSPECTION_COMPLETED':
        return indexOf('HANDOVER');
      default:
        return -1;
    }
  }
  switch (params.status) {
    case 'INTAKE':
      if (!FLOW_LANE_META[params.lane].needsInspection) return indexOf('INTAKE');
      return params.diagnosisState === 'DONE' ? indexOf('QUOTED') : indexOf('INSPECTING');
    case 'INSPECTING':
      return FLOW_LANE_META[params.lane].needsInspection ? indexOf('INSPECTING') : indexOf('INTAKE');
    case 'QUOTED':
      return indexOf('QUOTED');
    case 'CUSTOMER_APPROVED':
      return indexOf('CUSTOMER_APPROVED');
    case 'IN_PROGRESS':
    case 'WAITING_PARTS':
      return indexOf('IN_PROGRESS');
    case 'QC_PENDING':
      return indexOf('QC');
    case 'QC_PASSED':
      return Math.min(indexOf('QC') + 1, stages.length - 1);
    case 'PAYMENT_PENDING':
      return indexOf('HANDOVER');
    case 'COMPLETED':
    case 'CLOSED':
      return stages.length;
    case 'INSPECTION_COMPLETED':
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

/** Hạng mục khách phải trả — loại dòng bảo hành/triệu hồi 0đ khỏi các cổng báo giá. */
export function customerPayTasks(tasks: StaffJobTask[]): StaffJobTask[] {
  return tasks.filter((task) => isBillableTask(task) && !isZeroCostTask(task));
}

export function tasksNeedingCatalogPrice(tasks: StaffJobTask[]): StaffJobTask[] {
  return tasks.filter(
    (task) =>
      isBillableTask(task) &&
      !isZeroCostTask(task) &&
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
      !isZeroCostTask(task) &&
      !isDiagnosisTask(task) &&
      (Number(task.standardLaborHours) <= 0 || Number(task.hourlyRate) <= 0),
  );
}

/** Hạng mục thiếu cả giờ công (chưa xác định phạm vi) — chặn gửi báo giá. */
export function tasksMissingHours(tasks: StaffJobTask[]): StaffJobTask[] {
  return tasks.filter(
    (task) =>
      isBillableTask(task) &&
      !isZeroCostTask(task) &&
      !isDiagnosisTask(task) &&
      Number(task.standardLaborHours) <= 0,
  );
}

/** Hạng mục có giờ nhưng đơn giá 0 — có thể là dòng bảo hành/triệu hồi 0đ, chỉ cảnh báo. */
export function zeroRateTasks(tasks: StaffJobTask[]): StaffJobTask[] {
  return tasks.filter(
    (task) =>
      isBillableTask(task) &&
      !isZeroCostTask(task) &&
      !isDiagnosisTask(task) &&
      Number(task.standardLaborHours) > 0 &&
      Number(task.hourlyRate) <= 0,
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
  const billable = customerPayTasks(tasks);
  const zeroLabor = zeroLaborTasks(tasks);
  const missingHours = tasksMissingHours(tasks);
  const zeroRate = zeroRateTasks(tasks);
  const pendingApproval = billable.filter((task) => task.approvalStatus === 'PENDING_APPROVAL');
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (billable.length === 0) {
    blockers.push('Chưa có hạng mục khách phải trả để báo giá.');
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
    'intakeOdometer' | 'fuelLevel' | 'foremanId' | 'serviceAdvisorId' | 'intakePhotos' | 'promisedAt'
  >;
  symptoms: string;
  meta: FlowMeta;
  tasks: StaffJobTask[];
  lane: FlowLane;
}): FlowCheck[] {
  const { job, symptoms, meta, tasks, lane } = params;
  const promised = promisedAtOf(job, meta);
  const billable = customerPayTasks(tasks);
  const priced = billable.filter((task) => !isDiagnosisTask(task));
  const zeroLabor = zeroLaborTasks(tasks);
  const options = tasks.filter((task) => task.status === 'PENDING' || task.status === 'DISPATCHED');
  const needsInspection = FLOW_LANE_META[lane].needsInspection;
  const statuses = new Set(options.map((task) => task.approvalStatus ?? 'NOT_REQUIRED'));
  const verify = lane === 'VERIFY_FIRST';
  const branch = meta.verifyBranch;
  const branchTasks = branch ? branchTasksOf(tasks, branch) : [];
  const customerPayExtras = meta.customerPayExtras === true;

  const checks: FlowCheck[] = [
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
      ok: Boolean(promised),
      detail: promised ?? 'Chưa nhập',
      hint: 'Quản đốc dùng để xếp khoang/KTV; cập nhật qua "Sửa bàn giao / hẹn trả".',
    },
    {
      id: 'handoffNote',
      label: 'Ghi chú bàn giao (chìa khóa, giấy tờ)',
      ok: Boolean(meta.advisorNote?.trim()) || meta.keyReceived === true,
      detail: meta.keyReceived === true ? 'Đã nhận chìa khóa/giấy tờ' : undefined,
    },
  ];

  if (verify) {
    checks.push(
      {
        id: 'verifyBranch',
        label: 'Đã chọn nhánh chính sách',
        ok: Boolean(branch),
        detail: branch ? (branch === 'RECALL' ? 'Triệu hồi theo chiến dịch' : 'Bảo hành theo hạn') : 'Chưa chọn',
        hint: 'Chọn bảo hành hoặc triệu hồi ở panel xác minh để mở việc 0đ cho xưởng.',
      },
      {
        id: 'verifyPolicy',
        label: branch === 'RECALL' ? 'Đã đối chiếu chiến dịch theo VIN' : 'Đã xác định hạn bảo hành/claim',
        ok:
          branch === 'RECALL'
            ? Boolean(meta.recallCampaignId)
            : branch === 'WARRANTY'
              ? Boolean(meta.warrantyClaimId)
              : false,
        detail:
          branch === 'RECALL'
            ? meta.recallCampaignName ?? 'Chưa gắn chiến dịch'
            : branch === 'WARRANTY'
              ? meta.warrantyClaimId
                ? `Claim #${meta.warrantyClaimId}`
                : 'Chưa tạo/gắn claim bảo hành'
              : '—',
      },
      {
        id: 'verifyTask',
        label: 'Có hạng mục 0đ cho xưởng xác minh/thi công',
        ok: branchTasks.length > 0,
        detail:
          branchTasks.length > 0
            ? `${branchTasks.length} hạng mục ${branch === 'RECALL' ? 'triệu hồi' : 'bảo hành'}`
            : 'Chưa tạo hạng mục theo chính sách',
        hint: 'Dòng bảo hành/triệu hồi đi 0đ và không chờ khách duyệt giá.',
      },
      {
        id: 'priced',
        label: customerPayExtras ? 'Hạng mục khách trả có giá' : 'Không phát sinh khách phải trả',
        ok: customerPayExtras ? priced.length > 0 && zeroLabor.length === 0 : true,
        detail: customerPayExtras
          ? priced.length === 0
            ? 'Đã bật phát sinh khách trả nhưng chưa có hạng mục'
            : zeroLabor.length > 0
              ? `${zeroLabor.length} hạng mục còn 0 giờ/0đ`
              : `${priced.length} hạng mục`
          : 'Toàn bộ việc thuộc chính sách',
        hint: customerPayExtras
          ? 'Phát sinh ngoài chính sách phải báo giá và khách duyệt trước khi thi công.'
          : undefined,
      },
    );
  } else {
    checks.push({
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
    });
  }

  if (needsInspection) {
    const diagnosis = diagnosisTasksOf(tasks);
    const inspectionOk = verify ? diagnosis.length > 0 || branchTasks.length > 0 : diagnosis.length > 0;
    checks.push({
      id: 'inspection',
      label: verify ? 'Có việc xác minh cho KTV' : 'Có việc kiểm tra cho xưởng',
      ok: inspectionOk,
      detail: verify
        ? branchTasks.length > 0
          ? `${branchTasks.length} hạng mục theo chính sách`
          : diagnosis.length > 0
            ? `${diagnosis.length} hạng mục chẩn đoán`
            : 'Chưa tạo hạng mục xác minh'
        : diagnosis.length > 0
          ? `${diagnosis.length} hạng mục chẩn đoán`
          : 'Chưa tạo hạng mục kiểm tra',
      hint: verify
        ? 'KTV xác nhận đúng lỗi/chiến dịch trước khi thi công.'
        : 'Tạo hạng mục DIAGNOSIS để quản đốc giao KTV kiểm tra trước khi báo giá.',
    });
  }

  checks.push(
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
  );

  return checks;
}
