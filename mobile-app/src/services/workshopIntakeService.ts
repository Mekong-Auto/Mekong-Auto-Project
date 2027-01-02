import { create, isAxiosError, type AxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';

import type {
  CustomerVehicle,
  JobTaskApprovalStatus,
  JobTaskStatus,
  RecallAlert,
  RecallCompletionStatus,
  RecallRemedyType,
} from '../types/database';
import {
  API_BASE_URL,
  identitySession,
  reportNetworkError,
  reportNetworkSuccess,
  requireSecureStaffUrl,
  USE_IDENTITY_WORKSHOP,
} from './axiosClient';

export const USE_WORKSHOP_INTAKE_API = USE_IDENTITY_WORKSHOP || (__DEV__ &&
  process.env.EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API?.toLowerCase() === 'true');
export const USE_WORKSHOP_APPOINTMENT_INTAKE = USE_IDENTITY_WORKSHOP || (USE_WORKSHOP_INTAKE_API &&
  process.env.EXPO_PUBLIC_USE_WORKSHOP_APPOINTMENT_INTAKE?.toLowerCase() === 'true');

const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;
const UUID_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const PHOTO_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

const client = create({ timeout: 15000 });
let credentials: AxiosRequestConfig['auth'];

export const isWorkshopVin = (vin: string) => VIN_PATTERN.test(vin.trim().toUpperCase());
export const isWorkshopId = (id: string) => UUID_PATTERN.test(id.trim());
export const newIntakeCardNumber = () =>
  `JC-MOB-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`.toUpperCase();

export type IntakeRecall = Pick<
  RecallAlert,
  'campaign_code' | 'title' | 'description' | 'is_serviced' | 'remedy_type' | 'completion_status' | 'labor_hours'
>;

type VehicleResponse = {
  vin: string;
  customerId?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  licensePlate: string;
  brand: string;
  model: string;
  productionYear: number;
  currentMileage: number;
  color?: string;
};

export const WORKSHOP_MODEL_CODES = [
  'COROLLA-CROSS',
  'COROLLA-ALTIS',
  'HILUX',
  'CAMRY',
  'VIOS',
  'FORTUNER',
  'INNOVA-CROSS',
  'VELOZ-CROSS',
] as const;

export type WorkshopModelCode = (typeof WORKSHOP_MODEL_CODES)[number];

export function inferWorkshopModelCode(model?: string | null): WorkshopModelCode | undefined {
  if (!model || typeof model !== 'string') return undefined;
  const upper = model
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/^TOYOTA[\s_-]+/, '')
    .replace(/[_\s]+/g, '-');
  if (!upper) return undefined;
  if (upper.includes('COROLLA-CROSS') || upper === 'CROSS') return 'COROLLA-CROSS';
  if (upper.includes('COROLLA-ALTIS') || upper.includes('ALTIS')) return 'COROLLA-ALTIS';
  if (upper.includes('INNOVA-CROSS') || upper.includes('INNOVA')) return 'INNOVA-CROSS';
  if (upper.includes('VELOZ-CROSS') || upper.includes('VELOZ')) return 'VELOZ-CROSS';
  if (upper.includes('HILUX')) return 'HILUX';
  if (upper.includes('CAMRY')) return 'CAMRY';
  if (upper.includes('FORTUNER')) return 'FORTUNER';
  if (upper.includes('VIOS')) return 'VIOS';
  return undefined;
}

export type WorkshopVehicleDraft = {
  vin: string;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  licensePlate: string;
  brand: string;
  model: string;
  modelCode?: string;
  productionYear: number;
  currentMileage: number;
};

export class WorkshopHttpError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) {
    super(message);
  }
}

const WORKSHOP_ERROR_MESSAGES: Record<string, string> = {
  APPOINTMENT_INVALID_STATE: 'Lịch hẹn chưa ở trạng thái hợp lệ (cần xác nhận và đánh dấu đã đến xưởng).',
  APPOINTMENT_NOT_FOUND: 'Không tìm thấy lịch hẹn trong Workshop.',
  JOB_CARD_INCOMPLETE: 'Phiếu sửa chữa còn thiếu thông tin bắt buộc trước khi phân công.',
  JOB_CARD_QUOTATION_LOCKED: 'Phiếu đang chờ khách hàng duyệt báo giá, tạm khóa chỉnh sửa hạng mục.',
  JOB_CARD_INVALID_STATE: 'Trạng thái phiếu sửa chữa hiện tại không cho phép thao tác này.',
  JOB_TASK_INVALID_STATE: 'Trạng thái hạng mục công việc không cho phép chuyển sang trạng thái yêu cầu.',
  JOB_TASK_ASSIGNMENT_REQUIRED: 'Cần phân công đủ kỹ thuật viên và khoang xưởng trước khi thực hiện hạng mục.',
  DISPATCH_REQUIRED: 'Cần phân công kỹ thuật viên và khoang trước khi bắt đầu thi công.',
  JOB_TASK_APPROVAL_REQUIRED: 'Hạng mục phát sinh cần khách hàng phê duyệt trước khi thực hiện.',
  JOB_TASK_APPROVAL_REJECTED: 'Hạng mục này đã bị khách hàng từ chối, không thể thực hiện.',
  JOB_TASK_PARTS_ALREADY_ISSUED: 'Không thể hủy hạng mục đã xuất kho phụ tùng. Vui lòng hoàn trả phụ tùng hoặc xử lý trên phiếu sửa chữa.',
  JOB_TASK_HAS_ACTIVE_BACKORDER: 'Không thể hủy hạng mục đang có đơn đặt hãng (backorder).',
  PRIOR_QUOTATION_PARTS_ALREADY_ISSUED: 'Báo giá trước đó đã có phụ tùng xuất kho. Cần phối hợp kho phụ tùng xử lý trước khi giữ chỗ báo giá bổ sung.',
  BACKORDER_IN_TRANSIT: 'Không thể hủy phiếu sửa chữa khi đơn đặt hãng backorder đang vận chuyển.',
  BACKORDER_CANCEL_BLOCKED: 'Không thể hủy phiếu sửa chữa do còn đơn đặt hãng backorder chưa xử lý.',
  TECHNICIAN_BUSY: 'Kỹ thuật viên đang được điều phối cho xe khác.',
  RECEPTION_NOT_RECEIVED: 'Chỉ có thể tạo Lệnh sửa chữa từ phiếu tiếp nhận đã chốt bàn giao.',
  RECEPTION_NOT_FOUND: 'Không tìm thấy phiếu tiếp nhận trong Workshop.',
  RECEPTION_INVALID_STATE: 'Chỉ phiếu tiếp nhận đang ở trạng thái Đang kiểm tra mới được chốt bàn giao.',
  RECEPTION_NOT_WAITING: 'Phiếu tiếp nhận không ở trạng thái Đang chờ khoang.',
  RECEPTION_NOT_CHECKING: 'Chỉ phiếu đang kiểm tra mới có thể đưa về trạng thái chờ khoang.',
  RECEPTION_NOT_OPEN: 'Chỉ phiếu tiếp nhận đang mở mới có thể hủy.',
  RECEPTION_ITEM_REQUIRED: 'Cần có ít nhất một hạng mục dịch vụ trước khi chốt bàn giao xe.',
  WORKSHOP_AT_CAPACITY: 'Xưởng hiện đang hết khoang trống; phiếu tiếp tục ở trạng thái chờ.',
  CUSTOMER_ACKNOWLEDGEMENT_REQUIRED: 'Cần xác nhận khách hàng đã đồng ý/ký bàn giao trước khi chốt phiếu.',
  EXTERIOR_CHECKLIST_REQUIRED: 'Cần chọn ít nhất một mục trong checklist kiểm tra ngoại thất.',
  HANDED_OVER_BY_REQUIRED: 'Vui lòng nhập tên người bàn giao xe.',
  SAFETY_NOTE_REQUIRED: 'Cần ghi chú đánh giá khi bật cảnh báo an toàn.',
  CANCEL_REASON_REQUIRED: 'Cần ghi rõ lý do hủy phiếu tiếp nhận.',
  OPEN_JOB_CARD_EXISTS: 'Xe này đã có một Lệnh sửa chữa đang mở trên Workshop.',
  SLOT_FULL: 'Khung giờ lịch hẹn đã đầy sức chứa khoang xưởng.',
  VEHICLE_NOT_FOUND: 'Không tìm thấy hồ sơ xe trong Workshop.',
  SERVICE_OPERATION_INVALID: 'Mã hạng mục dịch vụ không tồn tại hoặc đã ngừng áp dụng.',
  INVALID_FUEL_LEVEL: 'Mức nhiên liệu không hợp lệ.',
  TECHNICIAN_NOTES_ONLY: 'Kỹ thuật viên chỉ được cập nhật ghi chú kết quả kiểm tra.',
  JOB_CARD_FORBIDDEN: 'Bạn không có quyền truy cập phiếu sửa chữa này.',
  QUOTATION_INVALID_STATE: 'Chỉ báo giá ở trạng thái Bản nháp mới được gửi cho khách hàng.',
  QUOTATION_NOT_APPROVED: 'Phiếu sửa chữa cần có báo giá được khách hàng phê duyệt trước khi bắt đầu thi công.',
  INSPECTION_RESULT_REQUIRED: 'Cần hoàn tất kết quả kiểm tra trước khi gửi báo giá cho khách hàng.',
  INSPECTION_RESULTS_REQUIRED: 'Cần hoàn tất kết quả kiểm tra trước khi gửi báo giá cho khách hàng.',
  INSPECTION_REPORT_NOT_ACCEPTED: 'Biên bản kiểm tra chưa được khách hàng hoặc cố vấn chấp nhận.',
  INSPECTION_REPORT_INCOMPLETE: 'Biên bản kiểm tra chưa hoàn thiện đầy đủ hạng mục bắt buộc.',
  INSPECTION_DIAGNOSIS_TASKS_EMPTY: 'Cần có ít nhất một hạng mục chẩn đoán trước khi gửi báo giá.',
  WARRANTY_CLAIM_NOT_APPROVED: 'Hồ sơ bảo hành chưa được duyệt, chưa thể tiếp tục thao tác này.',
  TASK_APPROVAL_PENDING: 'Phiếu vẫn còn hạng mục phát sinh đang chờ khách hàng phê duyệt.',
  STORAGE_UNAVAILABLE: 'Dịch vụ lưu trữ ảnh đang tạm gián đoạn. Vui lòng thử lại sau.',
  IDENTITY_SERVICE_UNAVAILABLE: 'Dịch vụ xác thực đang tạm gián đoạn. Vui lòng thử lại sau.',
  PARTS_UNAVAILABLE: 'Dịch vụ kho phụ tùng đang tạm gián đoạn. Vui lòng thử lại sau.',
  INSPECTION_FEE_UNAVAILABLE: 'Chưa lấy được biểu phí kiểm tra từ Workshop. Vui lòng thử lại sau.',
  VEHICLE_OWNER_MISMATCH: 'Không thể tiếp nhận xe thuộc một khách hàng khác.',
  OPEN_RECEPTION_EXISTS: 'Xe này đã có một phiếu tiếp nhận đang mở trên Workshop.',
  LICENSE_PLATE_IN_USE: 'Biển số xe đã được đăng ký cho một phương tiện khác.',
  ITEM_DESCRIPTION_REQUIRED: 'Cần mô tả hạng mục yêu cầu trước khi lập phiếu tiếp nhận.',
  PRELIMINARY_DIAGNOSIS_REQUIRED: 'Cần ghi chẩn đoán sơ bộ trước khi chốt và lập Lệnh sửa chữa.',
  INVALID_SERVICE_TYPE: 'Loại dịch vụ Workshop không hợp lệ.',
  JOB_CARD_NOT_FOUND: 'Không tìm thấy Lệnh sửa chữa trong Workshop.',
};

function translateKnownEnglishWorkshopMessage(message?: string): string | undefined {
  if (!message) return undefined;
  const lower = message.toLowerCase();
  if (lower.includes('no larger than 5 mb') || lower.includes('must be non-empty')) {
    return 'Ảnh tiếp nhận phải khác rỗng và không vượt quá 5 MB. Hãy chọn ảnh nhỏ hơn.';
  }
  if (lower.includes('jpeg') && lower.includes('png') && lower.includes('webp')) {
    return 'Workshop chỉ hỗ trợ ảnh JPG, PNG hoặc WebP. Hãy chụp hoặc chọn ảnh khác.';
  }
  if (lower.includes('at most 10') || lower.includes('maximum of 10')) {
    return 'Mỗi phiếu chỉ cho phép đính kèm tối đa 10 ảnh tiếp nhận.';
  }
  return undefined;
}

const WORKSHOP_SERVER_DETAIL_FALLBACKS: Record<string, string> = {
  INVALID_RECEPTION_ODOMETER: 'Số km (ODO) tiếp nhận không được nhỏ hơn số km hiện tại của xe hoặc mốc lịch hẹn.',
  JOB_CARD_ODOMETER_INVALID: 'Số km (ODO) trên Lệnh sửa chữa không được nhỏ hơn số km hiện tại của xe hoặc mốc lịch hẹn.',
};

type RecallResponse = {
  recallFound: boolean;
  campaigns: {
    campaignId: string;
    campaignName: string;
    requiredPartCode?: string;
    laborHours?: number;
    remedyType?: RecallRemedyType;
    completionStatus?: RecallCompletionStatus;
  }[];
};

export type WorkshopJobCard = {
  id: string;
  jobCardNumber: string;
  vin: string;
  customerId?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  vehicleModel?: string | null;
  licensePlate?: string | null;
  intakeOdometer?: number;
  fuelLevel?: string;
  initialSymptoms?: string;
  status: string;
  createdAt?: string;
  intakePhotos?: string[];
  bayNumber?: string | null;
  advisorName?: string | null;
  technicianNames?: string[];
  billingMode?: string | null;
};

export type WorkshopJobTask = {
  id: string;
  jobCardId: string;
  taskName: string;
  taskType?: string | null;
  operationCode?: string | null;
  approvalStatus?: JobTaskApprovalStatus;
  notes?: string | null;
  technicianId: string | null;
  technicianName?: string | null;
  bayId: number | null;
  bayNumber?: string | null;
  standardLaborHours: number;
  hourlyRate: number;
  status: JobTaskStatus;
  startedAt?: string | null;
  finishedAt?: string | null;
  vehicleModel?: string | null;
  licensePlate?: string | null;
  vin?: string | null;
  jobCardNumber?: string | null;
  customerName?: string | null;
};

const taskStatuses: readonly JobTaskStatus[] = [
  'PENDING',
  'DISPATCHED',
  'IN_PROGRESS',
  'PAUSED',
  'FINISHED',
  'CANCELLED',
];

export function isWorkshopJobTask(task: WorkshopJobTask | null): task is WorkshopJobTask {
  return typeof task?.id === 'string' && isWorkshopId(task.id) &&
    typeof task.jobCardId === 'string' && isWorkshopId(task.jobCardId) &&
    typeof task.taskName === 'string' && taskStatuses.includes(task.status);
}

type WorkshopQuotationPart = {
  partNumber: string;
  partName?: string;
  quantity: number;
  unitPrice: number;
};

export type WorkshopServiceQuotation = {
  id: string;
  jobCardId: string;
  status: string;
  quotationVersion: number;
  current: boolean;
  totalLaborCost: number;
  totalPartsCost: number;
  totalInspectionFee?: number;
  taxRate?: number;
  taxAmount: number;
  grandTotal: number;
  createdAt?: string | null;
  sentAt?: string | null;
  customerApprovedAt?: string | null;
  customerRejectedAt?: string | null;
  partsReservedAt?: string | null;
  rejectionReason?: string | null;
  parts: WorkshopQuotationPart[] | null;
};

export type WorkshopCustomerDirectoryItem = {
  customerId: string;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  hasPortalAccount?: boolean;
};

export type WorkshopWarrantyPolicy = {
  eligible: boolean;
  endDate?: string | null;
  kmLimit?: number | null;
  currentMileage?: number | null;
  kmRemaining?: number | null;
  reason?: string | null;
};

export type WorkshopVehicleServiceHistoryItem = {
  jobCardId: string;
  jobCardNumber: string;
  status: string;
  completedAt?: string | null;
  totalAmount?: number | null;
  services: string[];
  intakeOdometer?: number | null;
  serviceType?: string | null;
  dealerName?: string | null;
};

export type WorkshopLifecycleEventType =
  | 'SALES_DELIVERY_SYNC'
  | 'PRE_DELIVERY_ACCESSORY'
  | 'OWNERSHIP_TRANSFER'
  | 'APPOINTMENT'
  | 'JOB_CARD'
  | 'RECALL_CAMPAIGN'
  | 'WARRANTY_CLAIM'
  | 'WARRANTY_RETURNED_PART'
  | (string & {});

export type WorkshopVehicleLifecycleEvent = {
  eventType: WorkshopLifecycleEventType;
  occurredAt?: string | null;
  referenceId?: string | null;
  referenceCode?: string | null;
  status?: string | null;
  title: string;
  summary?: string | null;
  metadata?: Record<string, unknown> | null;
  details?: Record<string, unknown> | null;
};

export type WorkshopVehicleLifecycle = {
  generatedAt?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  sortOrder?: string | null;
  totalEvents: number;
  deliveredAt?: string | null;
  events: WorkshopVehicleLifecycleEvent[];
};

type WorkshopQuotationResponse = Omit<WorkshopServiceQuotation, 'parts'> & { partsItems?: unknown };

const validCharge = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const optionalText = (value: unknown) => typeof value === 'string' ? value : undefined;

function readQuotationParts(raw: unknown, totalPartsCost: number): WorkshopQuotationPart[] | null {
  let items: unknown = raw ?? [];
  if (typeof items === 'string') {
    try {
      items = JSON.parse(items);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(items) || (!items.length && totalPartsCost > 0) || items.some((item) =>
    typeof item?.partNumber !== 'string' || !item.partNumber.trim() ||
    !Number.isSafeInteger(item.quantity) || item.quantity <= 0 || !validCharge(item.unitPrice))) {
    return null;
  }
  return items.map(({ partNumber, partName, quantity, unitPrice }) => ({
    partNumber, partName: typeof partName === 'string' ? partName : undefined, quantity, unitPrice,
  }));
}

function mapWorkshopQuotation(row: WorkshopQuotationResponse, jobCardId: string): WorkshopServiceQuotation {
  if (typeof row?.id !== 'string' || !isWorkshopId(row.id) || row.jobCardId !== jobCardId ||
      typeof row.status !== 'string' || !row.status || !Number.isSafeInteger(row.quotationVersion) ||
      row.quotationVersion < 1 || ![row.totalLaborCost, row.totalPartsCost, row.taxAmount, row.grandTotal].every(validCharge)) {
    throw new Error('Workshop trả về báo giá không hợp lệ cho phiếu này.');
  }
  return {
    id: row.id, jobCardId, status: row.status, quotationVersion: row.quotationVersion, current: row.current === true,
    totalLaborCost: row.totalLaborCost, totalPartsCost: row.totalPartsCost,
    totalInspectionFee: validCharge(row.totalInspectionFee) ? row.totalInspectionFee : 0,
    ...(validCharge(row.taxRate) && row.taxRate <= 1 ? { taxRate: row.taxRate } : {}),
    taxAmount: row.taxAmount, grandTotal: row.grandTotal,
    createdAt: optionalText(row.createdAt), sentAt: optionalText(row.sentAt),
    customerApprovedAt: optionalText(row.customerApprovedAt), customerRejectedAt: optionalText(row.customerRejectedAt),
    partsReservedAt: optionalText(row.partsReservedAt), rejectionReason: optionalText(row.rejectionReason),
    parts: readQuotationParts(row.partsItems, row.totalPartsCost),
  };
}

export type IntakeDraft = {
  jobCardNumber: string;
  appointmentId?: string;
  appointmentStatus?: string;
  onAppointmentStatusChange?: (status: 'CONFIRMED' | 'ARRIVED') => void;
  vin: string;
  customerId: string;
  odometer: number;
  fuelLevel: string;
  milestone: number;
  zones: string[];
  symptoms: string;
};

export type WorkshopIntakeAppointment = {
  id: string;
  vin: string;
  customerId: string;
  appointmentCode?: string;
  appointmentDate: string;
  status: string;
  mileageMilestone?: number | null;
  customerName?: string | null;
  customerPhone?: string | null;
  vehicleModel?: string | null;
  note?: string | null;
  estimatedDurationMinutes?: number | null;
  arrivedAt?: string | null;
  earlyMinutes?: number | null;
  lateMinutes?: number | null;
  punctualityStatus?: string | null;
};

export type WorkshopReceptionSummary = {
  id: string;
  receptionNumber: string;
  type: string;
  status: string;
  vin: string;
  licensePlate?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  appointmentId?: string | null;
  itemCount: number;
  createdAt?: string | null;
  checkingStartedAt?: string | null;
  receivedAt?: string | null;
};

export type WorkshopReceptionPhoto = {
  id: string;
  url: string;
  photoUrl?: string;
  contentType?: string | null;
  createdAt?: string | null;
};

export type WorkshopReceptionItem = {
  id: string;
  itemType: string;
  itemCode?: string | null;
  name: string;
  description?: string | null;
  diagnosisStatus?: string | null;
  approvalStatus?: string | null;
  repairAuthorized?: boolean;
};

export type WorkshopReceptionDetail = {
  id: string;
  receptionCode: string;
  receptionType: string;
  appointmentId?: string | null;
  vin: string;
  customerId: string;
  status: string;
  checkInNote?: string | null;
  handedOverBy?: string | null;
  safetyWarningFlag?: boolean;
  safetyNote?: string | null;
  exteriorChecklist?: string[] | null;
  interiorNote?: string | null;
  odometerAtReception?: number | null;
  fuelLevel?: string | null;
  additionalDamageNote?: string | null;
  customerAcknowledged?: boolean;
  receivedAt?: string | null;
  preliminarySymptoms?: string | null;
  preliminaryFindings?: string | null;
  preliminaryChecks?: string[] | null;
  items?: WorkshopReceptionItem[] | null;
  photos?: WorkshopReceptionPhoto[] | null;
};

export type WalkInReceptionDraft = {
  customerId: string;
  vin: string;
  licensePlate: string;
  customerName?: string;
  customerPhone?: string;
  brand?: string;
  model?: string;
  productionYear?: number;
  currentMileage?: number;
  initialItemName: string;
  note?: string;
};

export type FinalizeReceptionDraft = {
  handedOverBy: string;
  odometerAtReception: number;
  fuelLevel: string;
  exteriorChecklist: string[];
  interiorNote?: string;
  additionalDamageNote?: string;
  safetyWarningFlag?: boolean;
  safetyNote?: string;
  customerAcknowledged: boolean;
};

type ReceptionListResponse = {
  data?: WorkshopReceptionSummary[];
  totalElements?: number;
};

export class ExistingAppointmentCard extends Error {
  constructor(readonly card: WorkshopJobCard) {
    super('Lịch hẹn đã có phiếu tiếp nhận.');
  }
}

export type IntakePhoto = {
  uri: string;
  file?: File;
  fileName?: string | null;
  mimeType?: string;
};

export type IntakeUploadProgress = { card: WorkshopJobCard; nextPhoto: number };

export function workshopBaseUrl(): string {
  const iosAddress = __DEV__ && Platform.OS === 'ios'
    ? process.env.EXPO_PUBLIC_WORKSHOP_IOS_SERVICE_URL?.trim()
    : undefined;
  const value = iosAddress || process.env.EXPO_PUBLIC_WORKSHOP_SERVICE_URL?.trim() ||
    (USE_IDENTITY_WORKSHOP ? API_BASE_URL : undefined);
  if (value) {
    try {
      const url = new URL(value);
      if ((url.protocol === 'http:' || url.protocol === 'https:') &&
        url.pathname.replace(/\/+$/, '') === '/api/v1' &&
        !url.username && !url.password && !url.search && !url.hash) {
        return url.href.replace(/\/+$/, '');
      }
    } catch {
      // A missing or invalid workshop address has the same setup instructions.
    }
  }
  const variable = iosAddress ? 'EXPO_PUBLIC_WORKSHOP_IOS_SERVICE_URL' : 'EXPO_PUBLIC_WORKSHOP_SERVICE_URL';
  throw new Error(`Đặt ${variable} thành địa chỉ Workshop có đuôi /api/v1.`);
}

export type WorkshopCredentials = NonNullable<AxiosRequestConfig['auth']>;
export type WorkshopAuth = WorkshopCredentials | { role: 'SERVICE_ADVISOR' | 'TECHNICIAN' };

export async function requestWithWorkshopAuth<T>(
  config: AxiosRequestConfig,
  auth: WorkshopAuth,
  retriedOn401 = false,
): Promise<T> {
  const baseURL = workshopBaseUrl();
  const bearer = 'role' in auth
    ? `Bearer ${await identitySession.accessToken(auth.role)}`
    : undefined;
  try {
    const { data } = await client.request<T>('role' in auth ? {
      ...config, baseURL: requireSecureStaffUrl(baseURL), headers: { ...config.headers, Authorization: bearer },
    } : { ...config, baseURL, auth });
    if (typeof reportNetworkSuccess === 'function') reportNetworkSuccess();
    return data;
  } catch (error) {
    if (!isAxiosError(error)) throw error;
    const status = error.response?.status;
    if (status) {
      if (typeof reportNetworkSuccess === 'function') reportNetworkSuccess();
    }
    const body = error.response?.data as { code?: unknown; message?: unknown } | undefined;
    const code = typeof body?.code === 'string' && body.code.trim() ? body.code.trim() : undefined;
    const serverMessage = typeof body?.message === 'string' && body.message.trim() ? body.message.trim() : undefined;
    const mappedMessage = code && Object.hasOwn(WORKSHOP_ERROR_MESSAGES, code)
      ? WORKSHOP_ERROR_MESSAGES[code]
      : code && Object.hasOwn(WORKSHOP_SERVER_DETAIL_FALLBACKS, code)
      ? (serverMessage ?? WORKSHOP_SERVER_DETAIL_FALLBACKS[code])
      : translateKnownEnglishWorkshopMessage(serverMessage);
    switch (status) {
      case 401:
        if ('role' in auth && bearer && !retriedOn401 && typeof identitySession.refreshAccessToken === 'function') {
          try {
            await identitySession.refreshAccessToken(auth.role, bearer);
            return await requestWithWorkshopAuth<T>(config, auth, true);
          } catch {
            // refreshAccessToken already expires session on 401/403; fall through to auth error.
          }
        }
        if (bearer) identitySession.rejectAccessToken(bearer);
        throw new Error(bearer ? 'Workshop từ chối phiên đăng nhập.' : 'Workshop từ chối tài khoản hoặc mật khẩu.');
      case 403:
        throw new WorkshopHttpError(
          403,
          mappedMessage ?? (code && serverMessage ? serverMessage : 'Tài khoản chưa có quyền thực hiện thao tác này tại Workshop.'),
          code,
        );
      case 404: throw new WorkshopHttpError(404, mappedMessage ?? 'Workshop không tìm thấy hồ sơ yêu cầu.', code);
      case 409:
        throw new WorkshopHttpError(
          409,
          mappedMessage ?? (code && serverMessage ? serverMessage : 'Dữ liệu đã tồn tại trong Workshop.'),
          code,
        );
      case 400:
      case 422:
        throw new WorkshopHttpError(
          status,
          mappedMessage ?? (code && serverMessage ? serverMessage : `Workshop không xử lý được yêu cầu (HTTP ${status}).`),
          code,
        );
      case 413: throw new Error('Ảnh vượt giới hạn của Workshop. Hãy chọn ảnh nhỏ hơn.');
      case 502:
      case 503:
        if (mappedMessage) {
          throw new WorkshopHttpError(status, mappedMessage, code);
        }
        throw new Error(`Workshop không xử lý được yêu cầu (HTTP ${status}).`);
      default: {
        const message = error.response
          ? `Workshop không xử lý được yêu cầu (HTTP ${error.response.status}).`
          : 'Không kết nối được Workshop. Kiểm tra mạng và địa chỉ máy chủ rồi thử lại.';
        if (!error.response && error.code !== 'ERR_CANCELED' && typeof reportNetworkError === 'function') {
          reportNetworkError(message);
        }
        throw new Error(message);
      }
    }
  }
}

function request<T>(config: AxiosRequestConfig, auth: WorkshopAuth | undefined = USE_IDENTITY_WORKSHOP
  ? { role: 'SERVICE_ADVISOR' } : credentials): Promise<T> {
  if (!auth) return Promise.reject(new Error('Vui lòng đăng nhập Cố vấn Workshop.'));
  return requestWithWorkshopAuth<T>(config, auth);
}

function mapVehicle(vehicle: VehicleResponse, vin: string): CustomerVehicle {
  if (vehicle?.vin !== vin || typeof vehicle.model !== 'string' ||
    !Number.isInteger(vehicle.currentMileage)) {
    throw new Error('Workshop trả về hồ sơ VIN không hợp lệ.');
  }
  const customerName = typeof vehicle.customerName === 'string' && vehicle.customerName.trim()
    ? vehicle.customerName.trim()
    : undefined;
  const customerPhone = typeof vehicle.customerPhone === 'string' && vehicle.customerPhone.trim()
    ? vehicle.customerPhone.trim()
    : undefined;
  return {
    vin: vehicle.vin,
    license_plate: vehicle.licensePlate,
    brand: vehicle.brand,
    model: vehicle.model,
    production_year: vehicle.productionYear,
    current_mileage: vehicle.currentMileage,
    color: vehicle.color,
    ...(vehicle.customerId && { customer_id: vehicle.customerId }),
    ...(customerName && { customer_name: customerName }),
    ...(customerPhone && { customer_phone: customerPhone }),
  };
}

function photoMimeType(photo: IntakePhoto): keyof typeof PHOTO_EXTENSIONS {
  const type = (photo.file?.type || photo.mimeType)?.toLowerCase();
  if (type && Object.hasOwn(PHOTO_EXTENSIONS, type)) {
    return type as keyof typeof PHOTO_EXTENSIONS;
  }
  if (!type || type === 'application/octet-stream') {
    const extension = (photo.fileName || photo.uri).split(/[?#]/, 1)[0].split('.').pop()?.toLowerCase();
    if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
    if (extension === 'png') return 'image/png';
    if (extension === 'webp') return 'image/webp';
  }
  throw new Error('Workshop hỗ trợ ảnh JPG, PNG và WebP. Hãy chụp hoặc chọn ảnh khác.');
}

async function createJobCard(draft: IntakeDraft): Promise<WorkshopJobCard> {
  const foremanId = process.env.EXPO_PUBLIC_WORKSHOP_FOREMAN_ID?.trim() ?? '';
  if (!isWorkshopId(foremanId)) {
    throw new Error('Cấu hình UUID Quản đốc đang hoạt động trong Workshop trước khi lập phiếu.');
  }

  const notes = [
    `Mốc bảo dưỡng: ${draft.milestone} km`,
    draft.zones.length ? `Vùng kiểm tra: ${draft.zones.join(', ')}` : '',
    draft.symptoms,
  ].filter(Boolean).join('\n');
  if (draft.appointmentId) {
    if (!isWorkshopId(draft.appointmentId)) throw new Error('Mã lịch hẹn Workshop không hợp lệ.');
    // Backend develop yêu cầu Appointment ở trạng thái ARRIVED trước khi lập Job Card từ lịch hẹn.
    if (draft.appointmentStatus === 'PENDING_CONFIRMATION') {
      await request<WorkshopIntakeAppointment>({
        method: 'PATCH',
        url: `/services/appointments/${draft.appointmentId}/confirm`,
      });
      draft.onAppointmentStatusChange?.('CONFIRMED');
      await request<WorkshopIntakeAppointment>({
        method: 'PATCH',
        url: `/services/appointments/${draft.appointmentId}/arrived`,
      });
      draft.onAppointmentStatusChange?.('ARRIVED');
    } else if (draft.appointmentStatus === 'CONFIRMED') {
      await request<WorkshopIntakeAppointment>({
        method: 'PATCH',
        url: `/services/appointments/${draft.appointmentId}/arrived`,
      });
      draft.onAppointmentStatusChange?.('ARRIVED');
    }
    const card = requireJobCard(await request<WorkshopJobCard>({
      method: 'POST',
      url: `/services/job-cards/from-appointment/${draft.appointmentId}`,
      data: { jobCardNumber: draft.jobCardNumber, foremanId, intakeOdometer: draft.odometer,
        fuelLevel: draft.fuelLevel, initialSymptoms: notes },
    }));
    if (card.vin !== draft.vin || card.customerId?.toLowerCase() !== draft.customerId.trim().toLowerCase()) {
      throw new Error('Hồ sơ lịch hẹn đã thay đổi. Tải lại VIN để kiểm tra phiếu Workshop.');
    }
    if (card.jobCardNumber !== draft.jobCardNumber) throw new ExistingAppointmentCard(card);
    return card;
  }
  const serviceAdvisorId = (USE_IDENTITY_WORKSHOP ? identitySession.userId('SERVICE_ADVISOR')
    : process.env.EXPO_PUBLIC_WORKSHOP_ADVISOR_ID?.trim()) ?? '';
  if (!isWorkshopId(serviceAdvisorId)) {
    throw new Error('Cấu hình UUID Cố vấn Workshop trước khi lập phiếu trực tiếp.');
  }
  try {
    return requireJobCard(await request<WorkshopJobCard>({
      method: 'POST',
      url: '/services/job-cards',
      data: {
        jobCardNumber: draft.jobCardNumber,
        vin: draft.vin,
        customerId: draft.customerId.trim(),
        serviceAdvisorId,
        foremanId,
        intakeOdometer: draft.odometer,
        fuelLevel: draft.fuelLevel,
        initialSymptoms: notes,
        serviceType: 'PERIODIC_MAINTENANCE',
      },
    }));
  } catch (error) {
    // The database enforces unique job card numbers, including after a lost response.
    const cards = await listJobCards(draft.vin).catch(() => []);
    const existing = cards.find((card) => card.jobCardNumber === draft.jobCardNumber);
    if (existing) return requireJobCard(existing);
    throw error;
  }
}

async function listJobCards(vin: string): Promise<WorkshopJobCard[]> {
  const cards = await request<WorkshopJobCard[]>({ url: '/services/job-cards', params: { vin } });
  return cards.filter((card) => card.vin === vin)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

export function workshopPhotoUrls(photos: string[]): string[] {
  const workshopHost = new URL(workshopBaseUrl()).hostname;
  return photos.map((url) =>
    url.replace(/^(https?:\/\/)(?:localhost|127\.0\.0\.1|10\.0\.2\.2)(?=[:/])/i, `$1${workshopHost}`)
  );
}

function requireJobCard(card: WorkshopJobCard, expectedId?: string): WorkshopJobCard {
  if (!card || typeof card.id !== 'string' || !isWorkshopId(card.id) ||
    !card.jobCardNumber || (expectedId && card.id !== expectedId)) {
    throw new Error('Workshop không trả về mã phiếu hợp lệ. Hãy kiểm tra phiếu đã lưu trước khi tạo lại.');
  }
  const intakePhotos = card.intakePhotos && workshopPhotoUrls(card.intakePhotos);
  return { ...card, intakePhotos };
}

function buildPhotoFormData(photo: IntakePhoto): FormData {
  const type = photoMimeType(photo);
  const name = `intake.${PHOTO_EXTENSIONS[type]}`;
  const files = new FormData();
  if (photo.file) {
    const file = photo.file.type === type ? photo.file : new Blob([photo.file], { type });
    files.append('files', file, photo.file.name || name);
  } else {
    // React Native FormData supports file objects backed by a device URI.
    files.append('files', { uri: photo.uri, name, type } as unknown as Blob);
  }
  return files;
}

function normalizeReceptionPhoto(photo: WorkshopReceptionPhoto): WorkshopReceptionPhoto {
  const rawUrl = photo.photoUrl ?? photo.url ?? '';
  const resolved = rawUrl ? (workshopPhotoUrls([rawUrl])[0] ?? rawUrl) : '';
  return { ...photo, url: resolved };
}

function normalizeReceptionDetail(reception: WorkshopReceptionDetail): WorkshopReceptionDetail {
  if (!reception || typeof reception.id !== 'string' || !isWorkshopId(reception.id)) {
    throw new Error('Workshop không trả về phiếu tiếp nhận hợp lệ.');
  }
  const photos = Array.isArray(reception.photos)
    ? reception.photos.map(normalizeReceptionPhoto)
    : reception.photos;
  return { ...reception, photos };
}

async function uploadPhoto(id: string, photo: IntakePhoto): Promise<WorkshopJobCard> {
  const files = buildPhotoFormData(photo);
  return requireJobCard(await request<WorkshopJobCard>({
    method: 'POST',
    url: `/services/job-cards/${id}/intake-photos`,
    data: files,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 45000,
  }), id);
}

export const workshopIntakeService = {
  async verifyIdentityAccess(): Promise<void> {
    await request({ url: '/services/service-bays' }, { role: 'SERVICE_ADVISOR' });
  },

  async signIn(username: string, password: string): Promise<void> {
    const auth = { username, password };
    await request({ url: '/services/service-bays' }, auth);
    credentials = auth;
  },

  lockSession(): void {
    credentials = undefined;
    if (USE_IDENTITY_WORKSHOP) identitySession.lockSession();
  },

  async signOut(): Promise<void> {
    credentials = undefined;
    if (USE_IDENTITY_WORKSHOP) await identitySession.signOut();
  },
  hasSession(): boolean {
    return USE_IDENTITY_WORKSHOP ? Boolean(identitySession.userId('SERVICE_ADVISOR')) : credentials !== undefined;
  },

  async getVehicleByVin(vin: string): Promise<CustomerVehicle> {
    const cleanVin = vin.trim().toUpperCase();
    if (!isWorkshopVin(cleanVin)) throw new Error('VIN Workshop phải có 17 ký tự hợp lệ.');
    const vehicle = await request<VehicleResponse>({ url: `/services/vehicles/${cleanVin}` });
    return mapVehicle(vehicle, cleanVin);
  },

  async createVehicle(draft: WorkshopVehicleDraft): Promise<CustomerVehicle> {
    const vin = draft.vin.trim().toUpperCase();
    const customerId = draft.customerId.trim().toLowerCase();
    const licensePlate = draft.licensePlate.trim().toUpperCase();
    const brand = draft.brand.trim();
    const model = draft.model.trim();
    const { productionYear, currentMileage } = draft;

    if (!isWorkshopVin(vin)) throw new Error('VIN Workshop phải có 17 ký tự hợp lệ.');
    if (!isWorkshopId(customerId)) throw new Error('Nhập đúng UUID của khách hàng.');
    if (!licensePlate || licensePlate.length > 16) throw new Error('Nhập biển số từ 1 đến 16 ký tự.');
    if (!brand || brand.length > 32) throw new Error('Nhập hãng xe từ 1 đến 32 ký tự.');
    if (!model || model.length > 64) throw new Error('Nhập mẫu xe từ 1 đến 64 ký tự.');
    if (!Number.isInteger(productionYear) || productionYear < 1000 || productionYear > 9999) {
      throw new Error('Nhập năm sản xuất gồm 4 chữ số.');
    }
    if (!Number.isInteger(currentMileage) || currentMileage < 0 || currentMileage > 2147483647) {
      throw new Error('Nhập ODO là số nguyên hợp lệ từ 0 km.');
    }

    const customerName = draft.customerName?.trim();
    const customerPhone = draft.customerPhone?.trim();
    const modelCode = draft.modelCode?.trim() || inferWorkshopModelCode(model);

    let saved: VehicleResponse;
    try {
      saved = await request<VehicleResponse>({
        method: 'POST',
        url: '/services/customer-vehicles',
        data: {
          vin,
          customerId,
          ...(customerName ? { customerName } : {}),
          ...(customerPhone ? { customerPhone } : {}),
          licensePlate,
          brand,
          model,
          ...(modelCode ? { modelCode } : {}),
          productionYear,
          currentMileage,
        },
      });
    } catch (error) {
      if (error instanceof WorkshopHttpError && error.status === 409) {
        throw new WorkshopHttpError(409, 'VIN đã có hồ sơ trong Workshop. Hãy tra cứu lại để mở hồ sơ.');
      }
      throw error;
    }

    if (saved?.customerId?.toLowerCase() !== customerId) {
      throw new Error('Workshop chưa xác nhận đúng chủ xe. Hãy tra cứu lại VIN trước khi gửi lại.');
    }
    return mapVehicle(saved, vin);
  },

  async checkRecallByVin(vin: string): Promise<IntakeRecall[]> {
    const result = await request<RecallResponse>({
      url: `/services/recalls/check/${encodeURIComponent(vin)}`,
    });
    return result.recallFound ? result.campaigns.map((campaign) => ({
      campaign_code: campaign.campaignId,
      title: campaign.campaignName,
      description: campaign.requiredPartCode ? `Mã phụ tùng: ${campaign.requiredPartCode}` : '',
      is_serviced: campaign.completionStatus === 'COMPLETED',
      remedy_type: campaign.remedyType,
      completion_status: campaign.completionStatus,
      labor_hours: typeof campaign.laborHours === 'number' && Number.isFinite(campaign.laborHours)
        ? campaign.laborHours : undefined,
    })) : [];
  },

  listJobCards,

  async listIntakeAppointments(vin: string): Promise<WorkshopIntakeAppointment[]> {
    const appointments = await request<WorkshopIntakeAppointment[]>({
      url: '/services/appointments', params: { vin },
    });
    if (!Array.isArray(appointments)) throw new Error('Workshop không trả về danh sách lịch hẹn.');
    const eligibleStatuses = ['PENDING_CONFIRMATION', 'CONFIRMED', 'ARRIVED', 'BOOKED', 'RESCHEDULED'];
    return appointments.filter((item) => item?.vin === vin && eligibleStatuses.includes(item.status) &&
      typeof item.id === 'string' && isWorkshopId(item.id) &&
      typeof item.customerId === 'string' && isWorkshopId(item.customerId) && typeof item.appointmentDate === 'string');
  },

  async confirmAppointment(id: string): Promise<WorkshopIntakeAppointment> {
    if (!isWorkshopId(id)) throw new Error('Mã lịch hẹn Workshop không hợp lệ.');
    return request<WorkshopIntakeAppointment>({
      method: 'PATCH',
      url: `/services/appointments/${id}/confirm`,
    });
  },

  async markAppointmentArrived(id: string): Promise<WorkshopIntakeAppointment> {
    if (!isWorkshopId(id)) throw new Error('Mã lịch hẹn Workshop không hợp lệ.');
    return request<WorkshopIntakeAppointment>({
      method: 'PATCH',
      url: `/services/appointments/${id}/arrived`,
    });
  },

  async listReceptionsByVin(vin: string): Promise<WorkshopReceptionSummary[]> {
    const cleanVin = vin.trim().toUpperCase();
    if (!isWorkshopVin(cleanVin)) return [];
    try {
      const response = await request<ReceptionListResponse | WorkshopReceptionSummary[]>({
        url: '/services/receptions',
        params: { vin: cleanVin, page: 1, size: 20 },
      });
      const rows = Array.isArray(response) ? response : response?.data;
      if (!Array.isArray(rows)) return [];
      return rows.filter((item) =>
        typeof item?.id === 'string' && isWorkshopId(item.id) && item.vin === cleanVin);
    } catch (error) {
      // Tương thích ngược với môi trường Workshop chưa triển khai Reception API.
      if (error instanceof WorkshopHttpError && error.status === 404) return [];
      throw error;
    }
  },

  async createJobCardFromReception(receptionId: string): Promise<WorkshopJobCard> {
    if (!isWorkshopId(receptionId)) throw new Error('Mã phiếu tiếp nhận Workshop không hợp lệ.');
    const foremanId = process.env.EXPO_PUBLIC_WORKSHOP_FOREMAN_ID?.trim() ?? '';
    const data = isWorkshopId(foremanId) ? { foremanId } : undefined;
    return requireJobCard(await request<WorkshopJobCard>({
      method: 'POST',
      url: `/services/job-cards/from-reception/${receptionId}`,
      ...(data ? { data } : {}),
    }));
  },

  async getReception(receptionId: string): Promise<WorkshopReceptionDetail> {
    if (!isWorkshopId(receptionId)) throw new Error('Mã phiếu tiếp nhận Workshop không hợp lệ.');
    return normalizeReceptionDetail(await request<WorkshopReceptionDetail>({
      url: `/services/receptions/${receptionId}`,
    }));
  },

  async checkInAppointmentToReception(appointmentId: string, note?: string): Promise<WorkshopReceptionDetail> {
    if (!isWorkshopId(appointmentId)) throw new Error('Mã lịch hẹn Workshop không hợp lệ.');
    const cleanNote = note?.trim();
    return normalizeReceptionDetail(await request<WorkshopReceptionDetail>({
      method: 'POST',
      url: '/services/receptions/check-in',
      data: { appointmentId, ...(cleanNote ? { note: cleanNote } : {}) },
    }));
  },

  async createWalkInReception(draft: WalkInReceptionDraft): Promise<WorkshopReceptionDetail> {
    const vin = draft.vin.trim().toUpperCase();
    const customerId = draft.customerId.trim().toLowerCase();
    const licensePlate = draft.licensePlate.trim().toUpperCase();
    const itemName = draft.initialItemName.trim();
    if (!isWorkshopVin(vin)) throw new Error('VIN Workshop phải có 17 ký tự hợp lệ.');
    if (!isWorkshopId(customerId)) throw new Error('Nhập đúng UUID của khách hàng.');
    if (!licensePlate || licensePlate.length > 16) throw new Error('Biển số không hợp lệ.');
    if (!itemName) throw new Error('Vui lòng nhập hạng mục tiếp nhận hoặc yêu cầu kiểm tra ban đầu.');
    return normalizeReceptionDetail(await request<WorkshopReceptionDetail>({
      method: 'POST',
      url: '/services/receptions/walk-ins',
      data: {
        customerId,
        vin,
        licensePlate,
        ...(draft.customerName?.trim() ? { customerName: draft.customerName.trim() } : {}),
        ...(draft.customerPhone?.trim() ? { customerPhone: draft.customerPhone.trim() } : {}),
        ...(draft.brand?.trim() ? { brand: draft.brand.trim() } : {}),
        ...(draft.model?.trim() ? { model: draft.model.trim() } : {}),
        ...(draft.productionYear ? { productionYear: draft.productionYear } : {}),
        ...(draft.currentMileage != null ? { currentMileage: draft.currentMileage } : {}),
        items: [{ itemType: 'DIAGNOSTIC', name: itemName, description: itemName }],
        ...(draft.note?.trim() ? { note: draft.note.trim() } : {}),
      },
    }));
  },

  async startReceptionChecking(receptionId: string): Promise<WorkshopReceptionDetail> {
    if (!isWorkshopId(receptionId)) throw new Error('Mã phiếu tiếp nhận Workshop không hợp lệ.');
    return normalizeReceptionDetail(await request<WorkshopReceptionDetail>({
      method: 'POST',
      url: `/services/receptions/${receptionId}/start-checking`,
    }));
  },

  async returnReceptionToWaiting(receptionId: string): Promise<WorkshopReceptionDetail> {
    if (!isWorkshopId(receptionId)) throw new Error('Mã phiếu tiếp nhận Workshop không hợp lệ.');
    return normalizeReceptionDetail(await request<WorkshopReceptionDetail>({
      method: 'POST',
      url: `/services/receptions/${receptionId}/waiting`,
    }));
  },

  async addReceptionItem(
    receptionId: string,
    name: string,
    itemType: 'DIAGNOSTIC' | 'REPAIR' = 'DIAGNOSTIC',
    description?: string,
  ): Promise<WorkshopReceptionDetail> {
    if (!isWorkshopId(receptionId)) throw new Error('Mã phiếu tiếp nhận Workshop không hợp lệ.');
    const cleanName = name.trim();
    if (!cleanName) throw new Error('Vui lòng nhập tên hạng mục dịch vụ.');
    return normalizeReceptionDetail(await request<WorkshopReceptionDetail>({
      method: 'POST',
      url: `/services/receptions/${receptionId}/items`,
      data: {
        itemType,
        name: cleanName,
        description: description?.trim() || cleanName,
      },
    }));
  },

  async updateReceptionPreliminaryDiagnosis(
    receptionId: string,
    payload: { symptoms?: string; findings?: string; checks?: string[] },
  ): Promise<WorkshopReceptionDetail> {
    if (!isWorkshopId(receptionId)) throw new Error('Mã phiếu tiếp nhận Workshop không hợp lệ.');
    const symptoms = payload.symptoms?.trim();
    const findings = payload.findings?.trim();
    const checks = (payload.checks ?? []).map((item) => item.trim()).filter(Boolean).slice(0, 20);
    if (!symptoms && !findings && checks.length === 0) {
      throw new Error('Vui lòng nhập triệu chứng hoặc đánh giá chẩn đoán sơ bộ.');
    }
    return normalizeReceptionDetail(await request<WorkshopReceptionDetail>({
      method: 'PATCH',
      url: `/services/receptions/${receptionId}/preliminary-diagnosis`,
      data: {
        ...(symptoms ? { symptoms } : {}),
        ...(findings ? { findings } : {}),
        ...(checks.length ? { checks } : {}),
      },
    }));
  },

  async uploadReceptionPhoto(receptionId: string, photo: IntakePhoto): Promise<WorkshopReceptionPhoto[]> {
    if (!isWorkshopId(receptionId)) throw new Error('Mã phiếu tiếp nhận Workshop không hợp lệ.');
    const files = buildPhotoFormData(photo);
    const uploaded = await request<WorkshopReceptionPhoto[]>({
      method: 'POST',
      url: `/services/receptions/${receptionId}/intake-images`,
      data: files,
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 45000,
    });
    return Array.isArray(uploaded) ? uploaded.map(normalizeReceptionPhoto) : [];
  },

  async finalizeReception(receptionId: string, draft: FinalizeReceptionDraft): Promise<WorkshopReceptionDetail> {
    if (!isWorkshopId(receptionId)) throw new Error('Mã phiếu tiếp nhận Workshop không hợp lệ.');
    const handedOverBy = draft.handedOverBy.trim();
    const checklist = [...new Set(draft.exteriorChecklist.map((item) => item.trim()).filter(Boolean))];
    if (!handedOverBy) throw new Error('Vui lòng nhập tên người bàn giao xe.');
    if (!Number.isInteger(draft.odometerAtReception) || draft.odometerAtReception < 0) {
      throw new Error('Số ODO tiếp nhận phải là số nguyên không âm.');
    }
    if (!checklist.length) throw new Error('Cần chọn ít nhất một mục kiểm tra ngoại thất.');
    if (draft.safetyWarningFlag && !draft.safetyNote?.trim()) {
      throw new Error('Vui lòng nhập ghi chú cảnh báo an toàn.');
    }
    if (!draft.customerAcknowledged) {
      throw new Error('Cần xác nhận khách hàng đã ký/đồng ý bàn giao xe.');
    }
    return normalizeReceptionDetail(await request<WorkshopReceptionDetail>({
      method: 'POST',
      url: `/services/receptions/${receptionId}/received`,
      data: {
        handedOverBy,
        odometerAtReception: draft.odometerAtReception,
        fuelLevel: draft.fuelLevel,
        exteriorChecklist: checklist,
        ...(draft.interiorNote?.trim() ? { interiorNote: draft.interiorNote.trim() } : {}),
        ...(draft.additionalDamageNote?.trim() ? { additionalDamageNote: draft.additionalDamageNote.trim() } : {}),
        safetyWarningFlag: Boolean(draft.safetyWarningFlag),
        ...(draft.safetyNote?.trim() ? { safetyNote: draft.safetyNote.trim() } : {}),
        customerAcknowledged: true,
      },
    }));
  },

  async cancelReception(receptionId: string, reason: string): Promise<WorkshopReceptionDetail> {
    if (!isWorkshopId(receptionId)) throw new Error('Mã phiếu tiếp nhận Workshop không hợp lệ.');
    const cleanReason = reason.trim();
    if (!cleanReason) throw new Error('Vui lòng nhập lý do hủy phiếu tiếp nhận.');
    return normalizeReceptionDetail(await request<WorkshopReceptionDetail>({
      method: 'POST',
      url: `/services/receptions/${receptionId}/cancel`,
      data: { reason: cleanReason },
    }));
  },

  async searchCustomers(
    query: string,
    signal?: AbortSignal,
  ): Promise<WorkshopCustomerDirectoryItem[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const looksLikePhone = /^[\d+\s().-]{3,}$/.test(trimmed);
    const params = looksLikePhone
      ? { phone: trimmed.replace(/[\s().-]/g, ''), page: 1, size: 10 }
      : { name: trimmed, page: 1, size: 10 };
    const payload = await request<{ data?: WorkshopCustomerDirectoryItem[] }>({
      url: '/services/customers',
      params,
      signal,
    });
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    return rows
      .filter((item) => typeof item?.customerId === 'string' && isWorkshopId(item.customerId))
      .map((item) => ({
        customerId: item.customerId,
        fullName: typeof item.fullName === 'string' && item.fullName.trim() ? item.fullName.trim() : 'Khách hàng',
        phone: optionalText(item.phone) ?? null,
        email: optionalText(item.email) ?? null,
        hasPortalAccount: Boolean(item.hasPortalAccount),
      }));
  },

  async getWarrantyPolicy(vin: string): Promise<WorkshopWarrantyPolicy | null> {
    const cleanVin = vin.trim().toUpperCase();
    if (!isWorkshopVin(cleanVin)) return null;
    try {
      const data = await request<WorkshopWarrantyPolicy>({
        url: `/services/vehicles/${cleanVin}/warranty-policy`,
      });
      if (!data || typeof data.eligible !== 'boolean') return null;
      return {
        eligible: data.eligible,
        endDate: optionalText(data.endDate) ?? null,
        kmLimit: typeof data.kmLimit === 'number' && Number.isFinite(data.kmLimit) ? data.kmLimit : null,
        currentMileage:
          typeof data.currentMileage === 'number' && Number.isFinite(data.currentMileage) ? data.currentMileage : null,
        kmRemaining:
          typeof data.kmRemaining === 'number' && Number.isFinite(data.kmRemaining) ? data.kmRemaining : null,
        reason: optionalText(data.reason) ?? null,
      };
    } catch (error) {
      if (error instanceof WorkshopHttpError && (error.status === 404 || error.status === 400)) return null;
      throw error;
    }
  },

  async getVehicleServiceHistory(vin: string): Promise<WorkshopVehicleServiceHistoryItem[]> {
    const cleanVin = vin.trim().toUpperCase();
    if (!isWorkshopVin(cleanVin)) return [];
    try {
      const rows = await request<WorkshopVehicleServiceHistoryItem[]>({
        url: `/services/vehicles/${cleanVin}/service-history`,
      });
      if (!Array.isArray(rows)) return [];
      return rows
        .filter((item) => typeof item?.jobCardId === 'string' && typeof item?.jobCardNumber === 'string')
        .map((item) => ({
          jobCardId: item.jobCardId,
          jobCardNumber: item.jobCardNumber,
          status: typeof item.status === 'string' ? item.status : 'COMPLETED',
          completedAt: optionalText(item.completedAt) ?? null,
          totalAmount:
            typeof item.totalAmount === 'number' && Number.isFinite(item.totalAmount) ? item.totalAmount : null,
          services: Array.isArray(item.services)
            ? item.services.filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
            : [],
          intakeOdometer:
            typeof item.intakeOdometer === 'number' && Number.isFinite(item.intakeOdometer) ? item.intakeOdometer : null,
          serviceType: optionalText(item.serviceType) ?? null,
          dealerName: optionalText(item.dealerName) ?? null,
        }));
    } catch (error) {
      if (error instanceof WorkshopHttpError && (error.status === 404 || error.status === 400)) return [];
      throw error;
    }
  },

  async getVehicleLifecycle(
    vin: string,
    options?: { fromDate?: string; toDate?: string },
  ): Promise<WorkshopVehicleLifecycle | null> {
    const cleanVin = vin.trim().toUpperCase();
    if (!isWorkshopVin(cleanVin)) return null;
    const params: Record<string, string> = {};
    if (options?.fromDate?.trim()) params.fromDate = options.fromDate.trim();
    if (options?.toDate?.trim()) params.toDate = options.toDate.trim();
    try {
      const data = await request<{
        generatedAt?: unknown;
        fromDate?: unknown;
        toDate?: unknown;
        sortOrder?: unknown;
        totalEvents?: unknown;
        vehicle?: { deliveredAt?: unknown } | null;
        events?: unknown;
      }>({
        url: `/services/vehicles/${cleanVin}/lifecycle`,
        ...(Object.keys(params).length > 0 ? { params } : {}),
      });
      if (!data || typeof data !== 'object' || !Array.isArray(data.events)) return null;
      const toRecordOrNull = (value: unknown): Record<string, unknown> | null =>
        value && typeof value === 'object' && !Array.isArray(value)
          ? (value as Record<string, unknown>)
          : null;
      const events: WorkshopVehicleLifecycleEvent[] = data.events
        .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
        .map((entry) => {
          const eventType = optionalText(entry.eventType) ?? 'OTHER';
          const referenceCode = optionalText(entry.referenceCode) ?? null;
          const title = optionalText(entry.title) ?? referenceCode ?? eventType;
          return {
            eventType,
            occurredAt: optionalText(entry.occurredAt) ?? null,
            referenceId: optionalText(entry.referenceId) ?? null,
            referenceCode,
            status: optionalText(entry.status) ?? null,
            title,
            summary: optionalText(entry.summary) ?? null,
            metadata: toRecordOrNull(entry.metadata),
            details: toRecordOrNull(entry.details),
          };
        });
      const totalEvents =
        typeof data.totalEvents === 'number' && Number.isFinite(data.totalEvents) && data.totalEvents >= 0
          ? Math.round(data.totalEvents)
          : events.length;
      return {
        generatedAt: optionalText(data.generatedAt) ?? null,
        fromDate: optionalText(data.fromDate) ?? null,
        toDate: optionalText(data.toDate) ?? null,
        sortOrder: optionalText(data.sortOrder) ?? 'DESC',
        totalEvents,
        deliveredAt: optionalText(data.vehicle?.deliveredAt) ?? null,
        events,
      };
    } catch (error) {
      if (error instanceof WorkshopHttpError && (error.status === 404 || error.status === 400)) return null;
      throw error;
    }
  },

  async getAppointmentCustomerId(vin: string): Promise<string | undefined> {
    const appointments = await request<{ customerId?: string; status: string }[]>({
      url: '/services/appointments', params: { vin },
    });
    const ids = new Set(appointments
      .filter((item) => !['CANCELLED', 'NO_SHOW'].includes(item.status) && item.customerId && isWorkshopId(item.customerId))
      .map((item) => item.customerId));
    return ids.size === 1 ? [...ids][0] : undefined;
  },

  async getJobCard(id: string): Promise<WorkshopJobCard> {
    if (!isWorkshopId(id)) throw new Error('Mã phiếu Workshop không hợp lệ.');
    return requireJobCard(await request<WorkshopJobCard>({ url: `/services/job-cards/${id}` }), id);
  },

  async getJobCardTasks(id: string): Promise<WorkshopJobTask[]> {
    if (!isWorkshopId(id)) throw new Error('Mã phiếu Workshop không hợp lệ.');
    const work = await request<WorkshopJobTask[]>({ url: `/services/job-cards/${id}/tasks` });
    if (!Array.isArray(work) || work.some((task) => !isWorkshopJobTask(task) || task.jobCardId !== id)) {
      throw new Error('Workshop trả về hạng mục công việc không hợp lệ.');
    }
    return work;
  },

  async getJobCardQuotations(id: string, signal?: AbortSignal): Promise<WorkshopServiceQuotation[]> {
    if (!isWorkshopId(id)) throw new Error('Mã phiếu Workshop không hợp lệ.');
    const quotes = await request<WorkshopQuotationResponse[]>({ url: `/services/job-cards/${id}/quotations`, signal });
    if (!Array.isArray(quotes)) throw new Error('Workshop không trả về danh sách báo giá hợp lệ.');
    return quotes.map((quote) => mapWorkshopQuotation(quote, id)).sort((first, second) =>
      Number(second.current) - Number(first.current) || second.quotationVersion - first.quotationVersion ||
      (second.createdAt ?? '').localeCompare(first.createdAt ?? ''));
  },

  async sendJobCardQuotation(quotationId: string, jobCardId: string): Promise<WorkshopServiceQuotation> {
    if (!isWorkshopId(quotationId) || !isWorkshopId(jobCardId)) {
      throw new Error('Mã báo giá hoặc phiếu sửa chữa Workshop không hợp lệ.');
    }
    const sent = await request<WorkshopQuotationResponse>({
      method: 'PATCH',
      url: `/services/quotations/${quotationId}/send`,
    });
    const mapped = mapWorkshopQuotation(sent, jobCardId);
    if (mapped.id !== quotationId || mapped.status !== 'SENT_TO_CUSTOMER') {
      throw new Error('Workshop chưa xác nhận trạng thái Đã gửi khách cho báo giá này.');
    }
    return mapped;
  },

  async saveReception(
    draft: IntakeDraft,
    photos: IntakePhoto[],
    progress: IntakeUploadProgress | null,
    onProgress: (value: IntakeUploadProgress) => void
  ): Promise<WorkshopJobCard> {
    if (!photos.length) throw new Error('Vui lòng đính kèm ít nhất một ảnh hiện trạng.');
    // Check all pending files before creating a card or starting the next upload.
    photos.slice(progress?.nextPhoto ?? 0).forEach(photoMimeType);

    let current = progress;
    if (!current) {
      current = { card: await createJobCard(draft), nextPhoto: 0 };
      onProgress(current);
    }
    for (let index = current.nextPhoto; index < photos.length; index++) {
      current = { card: await uploadPhoto(current.card.id, photos[index]), nextPhoto: index + 1 };
      onProgress(current);
    }
    return current.card;
  },
};
