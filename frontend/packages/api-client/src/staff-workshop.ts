import { ApiError, staffWorkshopHttp } from './http-client';

/**
 * Type bám theo DTO/entity của workshop-service (2026-12-01).
 * LocalDateTime được BE serialize kèm offset +07:00 (trừ claimDate dạng local).
 */

export type StaffServiceType =
  | 'PERIODIC_MAINTENANCE'
  | 'GENERAL_REPAIR'
  | 'BODY_PAINT'
  | 'INSPECTION_PACKAGE'
  | 'WARRANTY_CLAIM'
  | 'RECALL_SERVICE'
  | 'RECALL';

export type StaffAppointmentRequestMode = 'INSPECTION' | 'REPAIR_ON_REQUEST';

/** Luồng migration 021: PENDING_CONFIRMATION → CONFIRMED → ARRIVED; nhánh CANCELLED/NO_SHOW. */
export type StaffAppointmentStatus =
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'ARRIVED'
  | 'CANCELLED'
  | 'NO_SHOW';

/** Hạng mục khách chọn khi đặt lịch (gói bảo dưỡng/thao tác); BE tự tính thời lượng. */
export interface StaffAppointmentItem {
  type: string;
  code?: string | null;
  name?: string | null;
  estimatedDurationMinutes?: number | null;
}

export interface StaffAppointment {
  id: string;
  vin: string;
  customerId: string;
  serviceAdvisorId?: string | null;
  appointmentDate: string;
  mileageMilestone?: number | null;
  serviceType: string;
  status: StaffAppointmentStatus;
  note?: string | null;
  licensePlate?: string | null;
  appointmentCode?: string | null;
  checkedInAt?: string | null;
  arrivedAt?: string | null;
  requestMode?: StaffAppointmentRequestMode | string | null;
  inspectionPackageCode?: string | null;
  inspectionSystemCodes?: string[];
  /** BE trả kèm trạng thái đúng giờ; một số bản ghi cũ có thể không có. */
  punctuality?: 'EARLY' | 'ON_TIME' | 'LATE' | 'NO_SHOW' | string | null;
  punctualityStatus?: string | null;
  earlyMinutes?: number | null;
  lateMinutes?: number | null;
  customerName?: string | null;
  customerPhone?: string | null;
  vehicleModel?: string | null;
  estimatedDurationMinutes?: number | null;
  items?: StaffAppointmentItem[];
  noShowGraceMinutes?: number | null;
  arrivalToleranceMinutes?: number | null;
  lastRemindedAt?: string | null;
  lastRemindedBy?: string | null;
  lastReminderResult?: string | null;
  reminderCount?: number | null;
  /** BE tính theo grace 60 phút + mốc đổi giờ; false nghĩa là vừa nhắc nên chưa cần nhắc lại. */
  reminderDue?: boolean | null;
}

export interface StaffAppointmentHistoryEntry {
  id: string;
  eventType: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  previousScheduledTime?: string | null;
  newScheduledTime?: string | null;
  actorIdentifier?: string | null;
  actorRole?: string | null;
  reason?: string | null;
  changedAt: string;
}

/** `status`: AVAILABLE | FULL | UNAVAILABLE; `reason` mã lý do BE trả (SLOT_FULL, VEHICLE_ALREADY_BOOKED, WORKSHOP_NOT_READY…). */
export interface StaffAppointmentAvailability {
  appointmentDate: string;
  estimatedDurationMinutes: number;
  capacity: number;
  occupiedCapacity: number;
  status: 'AVAILABLE' | 'FULL' | 'UNAVAILABLE';
  reason?: string | null;
}

export interface StaffAppointmentAvailabilityPayload {
  vin: string;
  customerId?: string;
  appointmentDate: string;
  items?: { type: string; code: string }[];
}

export interface StaffJobCardStatusHistory {
  status: string;
  changedAt: string;
  changedBy?: string | null;
}

export interface StaffJobCard {
  id: string;
  jobCardNumber: string;
  vin: string;
  customerId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  vehicleModel?: string | null;
  licensePlate?: string | null;
  serviceAdvisorId?: string | null;
  foremanId?: string | null;
  intakeOdometer?: number | null;
  fuelLevel?: string | null;
  intakeImages?: string | null;
  initialSymptoms?: string | null;
  serviceType: string;
  status: string;
  startTime?: string | null;
  endTime?: string | null;
  createdAt: string;
  promisedAt?: string | null;
  bayNumber?: string | null;
  advisorName?: string | null;
  technicianNames?: string[];
  statusHistory?: StaffJobCardStatusHistory[];
  cancelledReason?: string | null;
  advisorPhone?: string | null;
  currentQuotationId?: string | null;
  intakePhotos?: string[];
  receptionId?: string | null;
  vehicleVariantId?: number | null;
  primaryBayId?: number | null;
  leadTechnicianId?: string | null;
  helperTechnicianId?: string | null;
  handedOffAt?: string | null;
  handedOffBy?: string | null;
  resolution?: string | null;
  inspectionPackageCode?: string | null;
  inspectionSystemCodes?: string[] | null;
  inspectionFeeQuoted?: number | null;
  inspectionFeePayable?: number | null;
  inspectionFeeCollectedAt?: string | null;
  /** CUSTOMER_PAY | WARRANTY_ONLY | RECALL_ONLY | MIXED. */
  billingMode?: 'CUSTOMER_PAY' | 'WARRANTY_ONLY' | 'RECALL_ONLY' | 'MIXED' | string | null;
  recallCampaignId?: string | null;
  recallCampaignVinId?: string | null;
  warrantyClaimId?: number | null;
  warrantyPolicy?: StaffWarrantyPolicy | null;
}

export interface StaffWarrantyPolicy {
  eligible: boolean;
  endDate?: string | null;
  kmLimit?: number | null;
  currentMileage?: number | null;
  kmRemaining?: number | null;
  /** ELIGIBLE | WARRANTY_NOT_CONFIGURED | WARRANTY_EXPIRED | CURRENT_MILEAGE_UNAVAILABLE | WARRANTY_KM_EXCEEDED. */
  reason?: string | null;
}

export interface StaffJobTask {
  id: string;
  jobCardId: string;
  bayId?: number | null;
  technicianId?: string | null;
  taskName: string;
  operationCode?: string | null;
  standardLaborHours: number;
  hourlyRate: number;
  status: string;
  /** MAINTENANCE | REPAIR | DIAGNOSIS | RECALL (BE `job_tasks.task_type`). */
  taskType?: string | null;
  /** NOT_REQUIRED | PENDING_APPROVAL | APPROVED | REJECTED. */
  approvalStatus?: string | null;
  approvalReason?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  /** CUSTOMER_PORTAL | STAFF_ON_BEHALF. */
  decisionSource?: string | null;
  /** RECEPTION_REQUEST | DIAGNOSIS_FINDING | ADVISOR_ADDED. */
  sourceType?: string | null;
  sourceRequestItemId?: string | null;
  /** Liên kết hạng mục phụ kiện từ Sales (pre-delivery-accessories); không dùng chung với sourceRequestItemId. */
  sourceSalesItemId?: string | null;
  notes?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  technicianName?: string | null;
  bayNumber?: string | null;
  /** CUSTOMER | WARRANTY | RECALL - hạng mục bảo hành/triệu hồi luôn 0đ. */
  billingParty?: 'CUSTOMER' | 'WARRANTY' | 'RECALL' | string | null;
  approvalOrigin?: string | null;
  vehicleModel?: string | null;
  licensePlate?: string | null;
  vin?: string | null;
  jobCardNumber?: string | null;
  customerName?: string | null;
}

export interface StaffQuotationPart {
  partNumber: string;
  partName: string;
  quantity: number;
  unitPrice: number;
  /** Hạng mục khách phê duyệt; null/rỗng = không gắn task (BE vẫn tính vào tổng). */
  taskId?: string | null;
}

export interface StaffQuotation {
  id: string;
  jobCardId: string;
  totalLaborCost: number;
  totalPartsCost: number;
  /** Phí kiểm tra cộng vào cơ sở tính thuế/tổng (entity BE, không có trong summary). */
  totalInspectionFee?: number | null;
  /** Tỷ lệ thuế thập phân 0..1 (mặc định 0.10), không phải phần trăm. */
  taxRate?: number | null;
  taxAmount: number;
  grandTotal: number;
  customerApprovedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  sentAt?: string | null;
  partsReservedAt?: string | null;
  customerRejectedAt?: string | null;
  current: boolean;
  partsItems: string;
  rejectionReason?: string | null;
  quotationVersion: number;
  status: 'DRAFT' | 'SENT_TO_CUSTOMER' | 'PARTIALLY_APPROVED' | 'APPROVED' | 'REJECTED';
}

/** Dòng của `GET /quotations` — kèm Job Card/VIN/khách để danh sách không phải gọi N+1. */
export interface StaffQuotationSummary {
  quotationId: string;
  jobCardId: string;
  jobCardNumber: string;
  vin: string;
  customerName?: string | null;
  status: StaffQuotation['status'];
  quotationVersion: number;
  isCurrent: boolean;
  totalLaborCost: number;
  totalPartsCost: number;
  taxAmount: number;
  grandTotal: number;
  createdAt?: string | null;
  sentAt?: string | null;
  customerApprovedAt?: string | null;
  customerRejectedAt?: string | null;
  partsReservedAt?: string | null;
  rejectionReason?: string | null;
}

export interface StaffQuotationListParams {
  status?: StaffQuotation['status'];
  jobCardId?: string;
  vin?: string;
  /** LocalDateTime ISO không offset, ví dụ `2026-12-01T00:00:00` (gửi `2026-12-01` bị BE từ chối). */
  from?: string;
  to?: string;
}

export interface StaffMaintenanceReminder {
  vin: string;
  brand?: string | null;
  model?: string | null;
  currentMileage?: number | null;
  expectedMileage?: number | null;
  expectedDate?: string | null;
  status: 'OVERDUE' | 'DUE_SOON' | 'UPCOMING';
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  licensePlate?: string | null;
}

export interface StaffMaintenancePackage {
  id: string;
  code: string;
  name: string;
  mileageMilestone: number;
  description?: string | null;
  estimatedCost: number;
  recommendedItems: string;
  active: boolean;
  createdAt: string;
  /** BE trả kèm thao tác trong gói; truyền `model` để nhận cả thao tác riêng của dòng xe. */
  operations?: StaffServiceOperation[];
}

export interface StaffWarrantyClaim {
  id: number;
  vin: string;
  /** WARRANTY | RECALL (migration 049). */
  claimType?: 'WARRANTY' | 'RECALL' | string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  licensePlate?: string | null;
  vehicleModel?: string | null;
  soldAt?: string | null;
  issueDescription?: string | null;
  status: string;
  statusReason?: string | null;
  statusUpdatedBy?: string | null;
  statusUpdatedAt?: string | null;
  claimDate?: string | null;
  evidenceImages: string;
  /** Mã hồ sơ phía hãng sau khi submit-oem thành công. */
  oemRef?: string | null;
  approvedAmount?: number | null;
  laborAmount?: number | null;
  partsAmount?: number | null;
  claimedAmount?: number | null;
  paidAt?: string | null;
  jobCardId?: string | null;
}

export interface StaffRecallCampaign {
  id: string;
  campaignCode: string;
  title: string;
  description?: string | null;
  defaultTaskName: string;
  status: string;
  createdAt: string;
  requiredPartCode?: string | null;
  laborHours?: number | null;
  issuedAt?: string | null;
  remedyType?: string | null;
}

export interface StaffRecallVin {
  id: string;
  campaignId: string;
  vin: string;
  invited: boolean;
  invitedAt?: string | null;
  resolved: boolean;
  completionStatus?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  licensePlate?: string | null;
  vehicleModel?: string | null;
  soldAt?: string | null;
}

export interface CreateStaffRecallCampaignPayload {
  campaignCode: string;
  title: string;
  description?: string;
  defaultTaskName: string;
  status?: string;
  remedyType?: string;
  vins?: string[];
}

export interface StaffInvoice {
  invoiceNumber: string;
  jobCardId: string;
  quotationId: string | null;
  customerId: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
}

/** `GET /service-bays` — trạng thái tính từ các task DISPATCHED/IN_PROGRESS/PAUSED. */
export interface StaffServiceBay {
  id: number;
  bayNumber: string;
  active: boolean;
  status: 'INACTIVE' | 'BUSY' | 'AVAILABLE';
}

/** `GET /technicians` — BE chỉ trả nhân sự role TECHNICIAN. */
export interface StaffTechnician {
  id: string;
  fullName: string;
  roleCode: string;
  status: 'BUSY' | 'AVAILABLE' | 'INACTIVE';
}

/** Bản ghi `qc_inspections`; `checklistItems` là JSON text. */
export interface StaffQcInspection {
  id: string;
  jobCardId: string;
  inspectorId: string;
  testDriveRequired: boolean;
  checklistItems: string;
  result: 'PASSED' | 'FAILED';
  failureReason?: string | null;
  inspectedAt: string;
}

export interface CreateStaffQcInspectionPayload {
  result: 'PASSED' | 'FAILED';
  /** JSON text (BE map vào cột json) — gửi `JSON.stringify([...])`. */
  checklistItems: string;
  failureReason?: string;
  testDriveRequired?: boolean;
}

export interface StaffVehicleProfile {
  vin: string;
  brand?: string | null;
  model?: string | null;
  variant?: string | null;
  licensePlate?: string | null;
  productionYear?: number | null;
  color?: string | null;
  currentMileage?: number | null;
  warrantyEndDate?: string | null;
  warrantyKmLimit?: number | null;
  deliveredAt?: string | null;
  modelCode?: string | null;
  nextServiceKm?: number | null;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  warrantyPolicy?: StaffWarrantyPolicy | null;
}

export type StaffJobCardServiceType =
  | 'PERIODIC_MAINTENANCE'
  | 'GENERAL_REPAIR'
  | 'BODY_PAINT'
  | 'INSPECTION_PACKAGE'
  | 'RECALL_SERVICE'
  | 'WARRANTY_CLAIM';

/** Cột DB chỉ là varchar(16), dùng đúng bộ giá trị seed để thống nhất hiển thị. */
export type StaffFuelLevel = 'FULL' | 'THREE_QUARTER' | 'HALF' | 'QUARTER' | 'EMPTY';

/** BE bắt buộc 5 trường này khi tạo Job Card (job_cards NOT NULL), kể cả luồng from-appointment. */
export interface CreateStaffJobCardPayload {
  serviceAdvisorId: string;
  foremanId: string;
  intakeOdometer: number;
  fuelLevel: StaffFuelLevel;
  initialSymptoms: string;
  serviceType: StaffJobCardServiceType;
}

/** BE yêu cầu customerId khi cố vấn đặt lịch hộ (staff không có CUSTOMER_ID trong token). */
export interface CreateStaffAppointmentPayload {
  vin: string;
  customerId: string;
  appointmentDate: string;
  serviceType: StaffServiceType;
  licensePlate?: string;
  mileageMilestone?: number;
  note?: string;
  items?: { type: string; code: string }[];
  /** Bắt buộc với GENERAL_REPAIR, cấm với các loại dịch vụ khác. */
  requestMode?: StaffAppointmentRequestMode;
  /** Chỉ dùng cho INSPECTION_PACKAGE; BE tự chuẩn hóa và quote. */
  inspectionPackageCode?: string;
  systemCodes?: string[];
}

/** Lịch hẹn của toàn xưởng (BE tự giới hạn theo customer nếu tài khoản là customer). */
export async function listStaffAppointments(params: { vin?: string } = {}): Promise<StaffAppointment[]> {
  const { data } = await staffWorkshopHttp.get<StaffAppointment[]>('/appointments', { params });
  return data;
}

export async function createStaffAppointment(payload: CreateStaffAppointmentPayload): Promise<StaffAppointment> {
  const { data } = await staffWorkshopHttp.post<StaffAppointment>('/appointments', payload);
  return data;
}

export type StaffReminderChannel = 'PHONE' | 'SMS' | 'ZALO';
export type StaffReminderResult =
  | 'CONFIRMED'
  | 'NO_ANSWER'
  | 'CALLBACK_LATER'
  | 'WRONG_NUMBER';

export interface StaffAppointmentReminderPayload {
  channel: StaffReminderChannel;
  result: StaffReminderResult;
  note?: string;
}

/** Ghi nhận đã nhắc khách; BE chặn nhắc lại trong grace 60 phút → 409 REMINDER_RECENT. */
export async function remindStaffAppointment(
  appointmentId: string,
  payload: StaffAppointmentReminderPayload,
): Promise<StaffAppointment> {
  const { data } = await staffWorkshopHttp.post<StaffAppointment>(
    `/appointments/${appointmentId}/remind`,
    payload,
  );
  return data;
}

/** Kiểm tra khung giờ trước khi đặt/đổi lịch; BE trả capacity, thời lượng dự kiến và lý do nếu không khả dụng. */
export async function checkStaffAppointmentAvailability(
  payload: StaffAppointmentAvailabilityPayload,
): Promise<StaffAppointmentAvailability> {
  const { data } = await staffWorkshopHttp.post<StaffAppointmentAvailability>(
    '/appointments/availability',
    payload,
  );
  return data;
}

/** Duyệt lịch khách tự đặt: PENDING_CONFIRMATION → CONFIRMED. */
export async function confirmStaffAppointment(appointmentId: string): Promise<StaffAppointment> {
  const { data } = await staffWorkshopHttp.patch<StaffAppointment>(`/appointments/${appointmentId}/confirm`);
  return data;
}

/** Đánh dấu xe đã đến: CONFIRMED → ARRIVED (thường dùng khi bỏ qua bước tiếp nhận). */
export async function markStaffAppointmentArrived(appointmentId: string): Promise<StaffAppointment> {
  const { data } = await staffWorkshopHttp.patch<StaffAppointment>(`/appointments/${appointmentId}/arrived`);
  return data;
}

/** Chỉ CONFIRMED và sau giờ hẹn ≥ 15 phút; lý do bắt buộc. */
export async function markStaffAppointmentNoShow(
  appointmentId: string,
  reason: string,
): Promise<StaffAppointment> {
  const { data } = await staffWorkshopHttp.patch<StaffAppointment>(`/appointments/${appointmentId}/no-show`, {
    reason,
  });
  return data;
}

/** BE bắt buộc reason không rỗng dù body optional; FE gửi lý do mặc định khi bỏ trống. */
export async function cancelStaffAppointment(
  appointmentId: string,
  reason?: string,
): Promise<StaffAppointment> {
  const { data } = await staffWorkshopHttp.patch<StaffAppointment>(
    `/appointments/${appointmentId}/cancel`,
    { reason: reason?.trim() || 'Cố vấn huỷ lịch hẹn' },
  );
  return data;
}

/** Đổi giờ hẹn — BE chỉ nhận phút :00/:30, kiểm capacity và giữ appointmentCode. */
export async function rescheduleStaffAppointment(
  appointmentId: string,
  appointmentDate: string,
  reason?: string,
): Promise<StaffAppointment> {
  const { data } = await staffWorkshopHttp.patch<StaffAppointment>(`/appointments/${appointmentId}/schedule`, {
    appointmentDate,
    ...(reason?.trim() ? { reason: reason.trim() } : {}),
  });
  return data;
}

export async function getStaffAppointmentHistory(
  appointmentId: string,
): Promise<StaffAppointmentHistoryEntry[]> {
  const { data } = await staffWorkshopHttp.get<StaffAppointmentHistoryEntry[]>(
    `/appointments/${appointmentId}/history`,
  );
  return data;
}

export async function getStaffVehicle(vin: string): Promise<StaffVehicleProfile> {
  const { data } = await staffWorkshopHttp.get<StaffVehicleProfile>(`/vehicles/${encodeURIComponent(vin)}`);
  return data;
}

export async function createStaffJobCardFromAppointment(
  appointmentId: string,
  payload: CreateStaffJobCardPayload,
): Promise<StaffJobCard> {
  const { data } = await staffWorkshopHttp.post<StaffJobCard>(
    `/job-cards/from-appointment/${appointmentId}`,
    payload,
  );
  return data;
}

export interface StaffJobCardListParams {
  vin?: string;
  status?: string;
  /** 0-based (BE workshop-service). */
  page?: number;
  /** Mặc định 50, tối đa 200. */
  size?: number;
  /** yyyy-MM-dd, lọc theo ngày tạo Job Card (bao gồm hai đầu). */
  fromDate?: string;
  toDate?: string;
  includeHistorical?: boolean;
}

export interface StaffPaginationMeta {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface StaffListPage<T> {
  data: T[];
  meta: StaffPaginationMeta;
}

function readPaginationMeta(headers: unknown, itemCount: number): StaffPaginationMeta {
  const source = (headers ?? {}) as Record<string, unknown>;
  const read = (key: string) => {
    if (typeof source[key] === 'string' || typeof source[key] === 'number') return String(source[key]);
    const match = Object.keys(source).find((candidate) => candidate.toLowerCase() === key.toLowerCase());
    const value = match ? source[match] : undefined;
    return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
  };
  const total = Number(read('X-Total-Count') ?? itemCount) || 0;
  const page = Number(read('X-Page') ?? 0) || 0;
  const pageSize = Number(read('X-Page-Size') ?? itemCount) || 0;
  const totalPages = Number(read('X-Total-Pages') ?? (pageSize > 0 ? Math.ceil(total / pageSize) : 0)) || 0;
  return { total, page, pageSize, totalPages };
}

export async function listStaffJobCards(params: StaffJobCardListParams = {}): Promise<StaffJobCard[]> {
  const { data } = await staffWorkshopHttp.get<StaffJobCard[]>('/job-cards', { params });
  return data;
}

/** Danh sách kèm meta phân trang đọc từ header `X-Total-Count`, `X-Page`, `X-Page-Size`, `X-Total-Pages`. */
export async function listStaffJobCardsPage(
  params: StaffJobCardListParams = {},
): Promise<StaffListPage<StaffJobCard>> {
  const response = await staffWorkshopHttp.get<StaffJobCard[]>('/job-cards', { params });
  return { data: response.data, meta: readPaginationMeta(response.headers, response.data.length) };
}

export interface UpdateStaffJobCardInspectionSelectionPayload {
  inspectionPackageCode: string;
  systemCodes: string[];
}

/**
 * Đổi gói/hệ thống kiểm tra nguyên tử (BE tự huỷ/mở lại task DIAGNOSIS, reset báo cáo, tính lại phí).
 * Chỉ SERVICE_ADVISOR/FOREMAN_QC; Job Card INTAKE/INSPECTING; 409 INSPECTION_PACKAGE_LOCKED khi đã khoá.
 */
export async function updateStaffJobCardInspectionSelection(
  jobCardId: string,
  payload: UpdateStaffJobCardInspectionSelectionPayload,
): Promise<StaffJobCard> {
  const { data } = await staffWorkshopHttp.patch<StaffJobCard>(
    `/job-cards/${jobCardId}/inspection-selection`,
    payload,
  );
  return data;
}

/** BE chỉ cho chuyển theo cạnh INTAKE → QUOTED → CUSTOMER_APPROVED → … (xem JobCardService). */
export async function updateStaffJobCardStatus(jobCardId: string, status: string): Promise<StaffJobCard> {
  const { data } = await staffWorkshopHttp.patch<StaffJobCard>(`/job-cards/${jobCardId}/status`, null, {
    params: { status },
  });
  return data;
}

export interface CreateStaffJobTaskPayload {
  taskName: string;
  standardLaborHours: number;
  hourlyRate: number;
  /** Khi chọn từ danh mục: BE tự điền lại tên/giờ/giá theo `service_operations`. */
  operationCode?: string;
  taskType?: 'MAINTENANCE' | 'REPAIR' | 'DIAGNOSIS' | 'RECALL';
  approvalStatus?: 'NOT_REQUIRED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  sourceType?: 'RECEPTION_REQUEST' | 'DIAGNOSIS_FINDING' | 'ADVISOR_ADDED' | 'INSPECTION_PACKAGE';
  /** Ghi chú/hướng dẫn cho KTV; BE lưu nguyên vào `job_tasks.notes`. */
  notes?: string;
  /** Bắt buộc với `DIAGNOSIS_FINDING`: id dòng báo cáo kiểm tra để BE chống trùng hạng mục. */
  reportItemId?: string;
  approvalOrigin?: 'RECEPTION_ADDON' | 'INSPECTION_FINDING' | 'EXTRA_WORK' | 'IN_PACKAGE';
  billingParty?: 'CUSTOMER' | 'WARRANTY' | 'RECALL';
  /** Liên kết hạng mục tiếp nhận (Reception) — không dùng cho phụ kiện Sales. */
  sourceRequestItemId?: string | null;
  /** Bắt buộc truyền salesItemId khi tạo task lắp phụ kiện từ yêu cầu bên Sales. */
  sourceSalesItemId?: string | null;
}

export type StaffInspectionReportItemStatus = 'PASS' | 'NEEDS_WORK' | 'NOT_CHECKED';

export interface StaffInspectionReportItem {
  id: string;
  systemGroupCode: string;
  itemCode: string;
  itemName: string;
  status: StaffInspectionReportItemStatus | string;
  findings?: string | null;
  measurements?: Record<string, unknown> | null;
  assignedTechnicianId?: string | null;
  submittedBy?: string | null;
  submittedAt?: string | null;
}

export interface StaffInspectionReport {
  id: string;
  jobCardId: string;
  inspectionPackageCode?: string | null;
  status: string;
  submittedBy?: string | null;
  submittedAt?: string | null;
  foremanAcceptedBy?: string | null;
  foremanAcceptedAt?: string | null;
  items: StaffInspectionReportItem[];
  /** Cờ năng lực BE tính theo vai trò + phân công thực tế; ưu tiên hơn suy đoán từ role. */
  editable?: boolean;
  technicianAssigned?: boolean;
  canUpdateItems?: boolean;
  canForemanAccept?: boolean;
  canGenerateRepairTasks?: boolean;
  canCheckout?: boolean;
}

/** Lấy hoặc tạo mới báo cáo kiểm tra DRAFT theo gói/hệ thống đã lưu trên Job Card. */
export async function getStaffInspectionReport(jobCardId: string): Promise<StaffInspectionReport> {
  const { data } = await staffWorkshopHttp.get<StaffInspectionReport>(
    `/job-cards/${jobCardId}/inspection-reports`,
  );
  return data;
}

export interface UpdateStaffInspectionReportItemPayload {
  status: StaffInspectionReportItemStatus;
  findings?: string;
  measurements?: Record<string, unknown>;
  assignedTechnicianId?: string | null;
}

export async function updateStaffInspectionReportItem(
  jobCardId: string,
  reportId: string,
  itemId: string,
  payload: UpdateStaffInspectionReportItemPayload,
): Promise<StaffInspectionReportItem> {
  const { data } = await staffWorkshopHttp.patch<StaffInspectionReportItem>(
    `/job-cards/${jobCardId}/inspection-reports/${reportId}/items/${itemId}`,
    payload,
  );
  return data;
}

/** Quản đốc xác nhận báo cáo; BE yêu cầu mọi dòng không còn NOT_CHECKED. */
export async function foremanAcceptStaffInspectionReport(
  jobCardId: string,
  reportId: string,
): Promise<StaffInspectionReport> {
  const { data } = await staffWorkshopHttp.patch<StaffInspectionReport>(
    `/job-cards/${jobCardId}/inspection-reports/${reportId}/foreman-accept`,
  );
  return data;
}

/** BE tạo task cho toàn bộ dòng NEEDS_WORK với giờ/đơn giá 0 — không thay thế lựa chọn khách hàng ở FE. */
export async function generateStaffInspectionRepairTasks(
  jobCardId: string,
  reportId: string,
): Promise<StaffJobTask[]> {
  const { data } = await staffWorkshopHttp.post<StaffJobTask[]>(
    `/job-cards/${jobCardId}/inspection-reports/${reportId}/generate-repair-tasks`,
  );
  return data;
}

/** Hạng mục do cố vấn/quản đốc ghi nhận; BE luôn tạo ở PENDING và chưa gán kỹ thuật viên. */
export async function createStaffJobTask(
  jobCardId: string,
  payload: CreateStaffJobTaskPayload,
): Promise<StaffJobTask> {
  const { data } = await staffWorkshopHttp.post<StaffJobTask>(`/job-cards/${jobCardId}/tasks`, payload);
  return data;
}

export interface StaffServiceOperation {
  id: string;
  operationCode: string;
  name: string;
  category: string;
  standardLaborHours: number;
  defaultHourlyRate: number;
  model?: string | null;
  active: boolean;
  createdAt: string;
}

/** Danh mục thao tác: BE trả thao tác chung + thao tác riêng của model khi truyền `model`. */
export async function listStaffServiceOperations(
  params: { model?: string; category?: string } = {},
): Promise<StaffServiceOperation[]> {
  const { data } = await staffWorkshopHttp.get<StaffServiceOperation[]>('/service-operations', { params });
  return data;
}

export interface StaffIntakeImage {
  id: string;
  url: string;
  takenAt: string;
}

/** Ảnh hiện trạng: jpg/png, ≤5MB/ảnh, tối đa 10 ảnh mỗi Job Card (BE kiểm lại). */
export async function uploadStaffIntakeImages(jobCardId: string, files: File[]): Promise<StaffIntakeImage[]> {
  const form = new FormData();
  files.forEach((file) => form.append('files', file));
  const { data } = await staffWorkshopHttp.post<StaffIntakeImage[]>(
    `/job-cards/${jobCardId}/intake-images`,
    form,
  );
  return data;
}

export async function listStaffIntakeImages(jobCardId: string): Promise<StaffIntakeImage[]> {
  const { data } = await staffWorkshopHttp.get<StaffIntakeImage[]>(`/job-cards/${jobCardId}/intake-images`);
  return data;
}

export async function getStaffJobCard(jobCardId: string): Promise<StaffJobCard> {
  const { data } = await staffWorkshopHttp.get<StaffJobCard>(`/job-cards/${jobCardId}`);
  return data;
}

/**
 * Hoàn tất (checkout) chỉ chạy từ QC_PASSED, cần báo giá APPROVED và QC mới nhất PASSED;
 * BE chuyển Job Card sang PAYMENT_PENDING và trả hóa đơn quyết toán.
 */
export async function checkoutStaffJobCard(jobCardId: string): Promise<StaffInvoice> {
  const { data } = await staffWorkshopHttp.post<StaffInvoice>(`/job-cards/${jobCardId}/checkout`);
  return data;
}

/** Đọc lại hóa đơn BE đã lập cho Job Card (không phụ thuộc state phiên). */
export async function getStaffJobCardInvoice(jobCardId: string): Promise<StaffInvoice> {
  const { data } = await staffWorkshopHttp.get<StaffInvoice>(`/job-cards/${jobCardId}/invoice`);
  return data;
}

/** Bàn giao chỉ chạy từ PAYMENT_PENDING → COMPLETED (updateStatus từ chối COMPLETED). */
export async function handoverStaffJobCard(jobCardId: string): Promise<StaffJobCard> {
  const { data } = await staffWorkshopHttp.patch<StaffJobCard>(`/job-cards/${jobCardId}/handover`);
  return data;
}

export async function getStaffServiceBays(jobCardId?: string): Promise<StaffServiceBay[]> {
  const { data } = await staffWorkshopHttp.get<StaffServiceBay[]>('/service-bays', {
    params: jobCardId ? { jobCardId } : {},
  });
  return data;
}

/** Bản ghi admin `PATCH /admin/service-bays/{id}/active` (BE cho FOREMAN_QC/SERVICE_MANAGER/ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER). */
export interface StaffServiceBayRecord {
  id: number;
  bayNumber: string;
  active: boolean;
}

export async function setStaffServiceBayActive(bayId: number, active: boolean): Promise<StaffServiceBayRecord> {
  const { data } = await staffWorkshopHttp.patch<StaffServiceBayRecord>(`/admin/service-bays/${bayId}/active`, {
    active,
  });
  return data;
}

export async function listStaffTechnicians(jobCardId?: string): Promise<StaffTechnician[]> {
  const { data } = await staffWorkshopHttp.get<StaffTechnician[]>('/technicians', {
    params: jobCardId ? { jobCardId } : {},
  });
  return data;
}

export interface StaffTechnicianTaskListParams {
  technicianId?: string;
  /** BE lọc theo trạng thái task (DISBATCHED/IN_PROGRESS/PAUSED/FINISHED…). */
  status?: string;
  /** 0-based (BE workshop-service). */
  page?: number;
  /** Mặc định 50, tối đa 200. */
  size?: number;
  /** yyyy-MM-dd. */
  fromDate?: string;
  toDate?: string;
  includeHistorical?: boolean;
  includeFinished?: boolean;
}

/** BE tự lọc theo KTV đang đăng nhập nếu token là TECHNICIAN. */
export async function listStaffTechnicianTasks(
  params: StaffTechnicianTaskListParams = {},
): Promise<StaffJobTask[]> {
  const { data } = await staffWorkshopHttp.get<StaffJobTask[]>('/job-cards/technician-tasks', { params });
  return data;
}

export async function listStaffTechnicianTasksPage(
  params: StaffTechnicianTaskListParams = {},
): Promise<StaffListPage<StaffJobTask>> {
  const response = await staffWorkshopHttp.get<StaffJobTask[]>('/job-cards/technician-tasks', { params });
  return { data: response.data, meta: readPaginationMeta(response.headers, response.data.length) };
}

/** Luồng hợp lệ: PENDING→DISPATCHED|IN_PROGRESS; DISPATCHED→IN_PROGRESS; IN_PROGRESS→PAUSED|FINISHED; PAUSED→IN_PROGRESS|FINISHED. */
export async function updateStaffJobTaskStatus(
  jobCardId: string,
  taskId: string,
  status: 'IN_PROGRESS' | 'PAUSED' | 'FINISHED',
): Promise<StaffJobTask> {
  const { data } = await staffWorkshopHttp.patch<StaffJobTask>(
    `/job-cards/${jobCardId}/tasks/${taskId}/status`,
    null,
    { params: { status } },
  );
  return data;
}

export interface StaffJobTaskAssignment {
  technicianId: string;
  bayId: number;
}

/** Cố vấn/quản đốc gán KTV và khoang cho hạng mục; BE bắt buộc cả hai và kiểm KTV/khoang active. */
export async function assignStaffJobTask(
  jobCardId: string,
  taskId: string,
  assignment: StaffJobTaskAssignment,
): Promise<StaffJobTask> {
  if (!assignment.technicianId || assignment.bayId == null || !Number.isFinite(assignment.bayId)) {
    throw new Error('Cần chọn đủ kỹ thuật viên và khoang trước khi phân công hạng mục.');
  }
  const { data } = await staffWorkshopHttp.patch<StaffJobTask>(
    `/job-cards/${jobCardId}/tasks/${taskId}/assignment`,
    null,
    { params: { technicianId: assignment.technicianId, bayId: assignment.bayId } },
  );
  return data;
}

export type StaffJobTaskApprovalDecision = 'APPROVED' | 'REJECTED';

export interface StaffJobTaskApprovalPayload {
  status: StaffJobTaskApprovalDecision;
  /** Bắt buộc khi REJECTED (BE trả JOB_TASK_REJECTION_REASON_REQUIRED). */
  reason?: string;
}

/** Khách hàng (portal) hoặc Cố vấn dịch vụ quyết định hạng mục đang PENDING_APPROVAL. */
export async function decideStaffJobTaskApproval(
  jobCardId: string,
  taskId: string,
  payload: StaffJobTaskApprovalPayload,
): Promise<StaffJobTask> {
  const trimmedReason = payload.reason?.trim();
  if (payload.status === 'REJECTED' && !trimmedReason) {
    throw new Error('Vui lòng nhập lý do từ chối hạng mục.');
  }
  const body: StaffJobTaskApprovalPayload = trimmedReason
    ? { status: payload.status, reason: trimmedReason }
    : { status: payload.status };
  const { data } = await staffWorkshopHttp.patch<StaffJobTask>(
    `/job-cards/${jobCardId}/tasks/${taskId}/approval`,
    body,
  );
  return data;
}

export interface StaffJobCardDispatchPayload {
  /** BE cho phép bỏ trống nhưng panel luôn yêu cầu chọn khoang. */
  bayId?: number;
  leadTechnicianId: string;
  helperTechnicianId?: string;
}

export interface StaffSkippedTask {
  taskId: string;
  taskName: string;
  approvalStatus?: string | null;
}

export interface StaffJobCardDispatchResponse {
  jobCardId: string;
  bayId?: number | null;
  bayNumber?: string | null;
  leadTechnicianId: string;
  leadTechnicianName?: string | null;
  helperTechnicianId?: string | null;
  helperTechnicianName?: string | null;
  dispatchedTaskCount: number;
  skippedTasks: StaffSkippedTask[];
}

/** Phân công cấp xe: gán khoang + 1-2 KTV cho các hạng mục đủ điều kiện; không đổi vòng đời Job Card. */
export async function dispatchStaffJobCard(
  jobCardId: string,
  payload: StaffJobCardDispatchPayload,
): Promise<StaffJobCardDispatchResponse> {
  if (!payload.leadTechnicianId) {
    throw new Error('Cần chọn kỹ thuật viên chính.');
  }
  if (payload.helperTechnicianId && payload.helperTechnicianId === payload.leadTechnicianId) {
    throw new Error('Kỹ thuật viên phụ phải khác kỹ thuật viên chính.');
  }
  if (payload.bayId == null) {
    throw new Error('Cần chọn khoang dịch vụ trước khi phân công.');
  }
  const { data } = await staffWorkshopHttp.patch<StaffJobCardDispatchResponse>(
    `/job-cards/${jobCardId}/dispatch`,
    payload,
  );
  return data;
}

/** BE yêu cầu Job Card QC_PENDING và mọi hạng mục FINISHED; tạo phiếu PASSED tự chuyển Job Card sang QC_PASSED. */
export async function createStaffQcInspection(
  jobCardId: string,
  payload: CreateStaffQcInspectionPayload,
): Promise<StaffQcInspection> {
  const { data } = await staffWorkshopHttp.post<StaffQcInspection>(
    `/job-cards/${jobCardId}/qc-inspections`,
    payload,
  );
  return data;
}

export async function listStaffQcInspections(jobCardId: string): Promise<StaffQcInspection[]> {
  const { data } = await staffWorkshopHttp.get<StaffQcInspection[]>(`/job-cards/${jobCardId}/qc-inspections`);
  return data;
}

export async function listStaffJobTasks(jobCardId: string): Promise<StaffJobTask[]> {
  const { data } = await staffWorkshopHttp.get<StaffJobTask[]>(`/job-cards/${jobCardId}/tasks`);
  return data;
}

export async function listStaffQuotations(jobCardId: string): Promise<StaffQuotation[]> {
  const { data } = await staffWorkshopHttp.get<StaffQuotation[]>(`/job-cards/${jobCardId}/quotations`);
  return data;
}

/** Danh sách toàn xưởng, sắp `created_at DESC`; dùng bản Page để đọc header phân trang. */
export async function listAllStaffQuotations(
  params: StaffQuotationListParams = {},
): Promise<StaffQuotationSummary[]> {
  const { data } = await staffWorkshopHttp.get<StaffQuotationSummary[]>('/quotations', { params });
  return data;
}

/** BE lấy tên/đơn giá từ Parts catalog nên chỉ cần mã + số lượng. */
export interface CreateStaffQuotationPart {
  partNumber: string;
  quantity: number;
  /** Gắn phụ tùng vào hạng mục (BE validate task thuộc Job Card); bỏ trống = tính vào tổng không gắn task. */
  taskId?: string | null;
}

export interface CreateStaffQuotationPayload {
  parts: CreateStaffQuotationPart[];
  /** Tỷ lệ thập phân 0..1 (BE validate; ví dụ 0.1 = 10%). */
  taxRate: number;
}

/** Tạo bản nháp mới (BE tự tăng version, hạ `current` của bản cũ); tiền công BE tự tính từ job tasks. */
export async function createStaffQuotation(
  jobCardId: string,
  payload: CreateStaffQuotationPayload,
): Promise<StaffQuotation> {
  const { data } = await staffWorkshopHttp.post<StaffQuotation>(
    `/job-cards/${jobCardId}/quotations/details`,
    payload,
  );
  return data;
}

export async function sendStaffQuotation(quotationId: string): Promise<StaffQuotation> {
  const { data } = await staffWorkshopHttp.patch<StaffQuotation>(`/quotations/${quotationId}/send`);
  return data;
}

export interface StaffServiceHistoryItem {
  jobCardId: string;
  jobCardNumber: string;
  status: string;
  completedAt?: string | null;
  totalAmount?: number | null;
  services: string[];
  intakeOdometer?: number | null;
  serviceType?: string | null;
  dealerName?: string | null;
}

export async function getStaffVehicleServiceHistory(vin: string): Promise<StaffServiceHistoryItem[]> {
  const { data } = await staffWorkshopHttp.get<StaffServiceHistoryItem[]>(
    `/vehicles/${encodeURIComponent(vin)}/service-history`,
  );
  return data;
}

export interface StaffVehicleOwnershipHistoryEntry {
  id: string;
  vin: string;
  fromCustomerId: string;
  toCustomerId: string;
  fromCustomerName?: string | null;
  toCustomerName?: string | null;
  toCustomerPhone?: string | null;
  transferredAt: string;
  transferredBy?: string | null;
  reason?: string | null;
  evidenceRef?: string | null;
  createdAt?: string | null;
}

export async function listStaffVehicleOwnershipHistory(
  vin: string,
): Promise<StaffVehicleOwnershipHistoryEntry[]> {
  const { data } = await staffWorkshopHttp.get<StaffVehicleOwnershipHistoryEntry[]>(
    `/vehicles/${encodeURIComponent(vin)}/ownership-history`,
  );
  return data;
}

export interface TransferStaffVehicleOwnershipPayload {
  newCustomerId: string;
  newCustomerName?: string;
  newCustomerPhone?: string;
  /** ISO-8601 có offset; bỏ trống = thời điểm hiện tại ở BE. */
  effectiveAt?: string;
  reason?: string;
  evidenceRef?: string;
}

export interface TransferStaffVehicleOwnershipResult {
  vehicle: StaffVehicleProfile;
  history: StaffVehicleOwnershipHistoryEntry;
}

/** Chuyển chủ xe theo VIN; BE chỉ cho SERVICE_ADVISOR/SERVICE_MANAGER/ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER. */
export async function transferStaffVehicleOwnership(
  vin: string,
  payload: TransferStaffVehicleOwnershipPayload,
): Promise<TransferStaffVehicleOwnershipResult> {
  const trimmedCustomerId = payload.newCustomerId?.trim();
  if (!trimmedCustomerId) {
    throw new Error('Cần nhập mã khách hàng mới (newCustomerId).');
  }
  const { data } = await staffWorkshopHttp.post<TransferStaffVehicleOwnershipResult>(
    `/vehicles/${encodeURIComponent(vin)}/transfer-ownership`,
    {
      newCustomerId: trimmedCustomerId,
      ...(payload.newCustomerName?.trim() ? { newCustomerName: payload.newCustomerName.trim() } : {}),
      ...(payload.newCustomerPhone?.trim() ? { newCustomerPhone: payload.newCustomerPhone.trim() } : {}),
      ...(payload.effectiveAt ? { effectiveAt: payload.effectiveAt } : {}),
      ...(payload.reason?.trim() ? { reason: payload.reason.trim() } : {}),
      ...(payload.evidenceRef?.trim() ? { evidenceRef: payload.evidenceRef.trim() } : {}),
    },
  );
  return data;
}

export async function listStaffMaintenanceReminders(): Promise<StaffMaintenanceReminder[]> {
  const { data } = await staffWorkshopHttp.get<StaffMaintenanceReminder[]>('/maintenance-reminders');
  return data;
}

export async function listStaffMaintenancePackages(
  model?: string,
): Promise<StaffMaintenancePackage[]> {
  const { data } = await staffWorkshopHttp.get<StaffMaintenancePackage[]>('/maintenance-packages', {
    params: model?.trim() ? { model: model.trim() } : undefined,
  });
  return data;
}

export async function listStaffWarrantyClaims(params: { vin?: string } = {}): Promise<StaffWarrantyClaim[]> {
  const { data } = await staffWorkshopHttp.get<StaffWarrantyClaim[]>('/warranty-claims', { params });
  return data;
}

export async function listStaffRecallCampaigns(): Promise<StaffRecallCampaign[]> {
  const { data } = await staffWorkshopHttp.get<StaffRecallCampaign[]>('/recalls/campaigns');
  return data;
}

export async function listStaffRecallVins(campaignId: string): Promise<StaffRecallVin[]> {
  const { data } = await staffWorkshopHttp.get<StaffRecallVin[]>(
    `/recalls/campaigns/${campaignId}/affected-vehicles`,
  );
  return data;
}

export async function createStaffRecallCampaign(
  payload: CreateStaffRecallCampaignPayload,
): Promise<StaffRecallCampaign> {
  const { data } = await staffWorkshopHttp.post<StaffRecallCampaign>('/recalls/campaigns', payload);
  return data;
}

export interface StaffRecallCampaignSyncResult {
  campaign: StaffRecallCampaign;
  vinsAdded: number;
  totalVins: number;
}

/** Kéo chiến dịch triệu hồi từ OEM và upsert VIN; lỗi OEM trả 502 (OEM đang gián đoạn). */
export async function syncStaffRecallCampaignsFromOem(): Promise<StaffRecallCampaignSyncResult> {
  const { data } = await staffWorkshopHttp.post<StaffRecallCampaignSyncResult>(
    '/recalls/campaigns/sync-oem',
  );
  return data;
}

/** Không truyền `vins` = mời tất cả VIN chưa mời của chiến dịch (BE chỉ đánh dấu invited). */
export async function inviteStaffRecallVins(campaignId: string, vins?: string[]): Promise<StaffRecallVin[]> {
  const { data } = await staffWorkshopHttp.post<StaffRecallVin[]>(
    `/recalls/campaigns/${campaignId}/invite`,
    vins ? { vins } : null,
  );
  return data;
}

export interface CreateStaffWarrantyClaimPayload {
  vin: string;
  customerName?: string;
  issueDescription: string;
  /** JSON text của mảng ảnh; BE mặc định "[]" khi bỏ trống. */
  evidenceImages?: string;
}

export async function createStaffWarrantyClaim(payload: CreateStaffWarrantyClaimPayload): Promise<StaffWarrantyClaim> {
  const { data } = await staffWorkshopHttp.post<StaffWarrantyClaim>('/warranty-claims', {
    ...payload,
    evidenceImages: payload.evidenceImages ?? '[]',
  });
  return data;
}

export async function updateStaffWarrantyClaimStatus(
  claimId: number,
  status: string,
  reason?: string,
): Promise<StaffWarrantyClaim> {
  const trimmedReason = reason?.trim();
  const { data } = await staffWorkshopHttp.patch<StaffWarrantyClaim>(
    `/warranty-claims/${claimId}/status`,
    null,
    { params: { status, ...(trimmedReason ? { reason: trimmedReason } : {}) } },
  );
  return data;
}

export interface CreateStaffWarrantyClaimFromJobCardPayload {
  claimType?: 'WARRANTY' | 'RECALL' | string;
  issueDescription?: string;
  oemLaborRate?: number;
  evidenceImages?: string;
}

/** Lập hồ sơ bảo hành/triệu hồi từ Job Card đã QC_PASSED/PAYMENT_PENDING/COMPLETED/CLOSED. */
export async function createStaffWarrantyClaimFromJobCard(
  jobCardId: string,
  payload: CreateStaffWarrantyClaimFromJobCardPayload = {},
): Promise<StaffWarrantyClaim> {
  const body: CreateStaffWarrantyClaimFromJobCardPayload = {};
  if (payload.claimType?.trim()) body.claimType = payload.claimType.trim();
  if (payload.issueDescription?.trim()) body.issueDescription = payload.issueDescription.trim();
  if (payload.oemLaborRate != null && Number.isFinite(payload.oemLaborRate)) {
    body.oemLaborRate = payload.oemLaborRate;
  }
  if (payload.evidenceImages?.trim()) body.evidenceImages = payload.evidenceImages.trim();
  const { data } = await staffWorkshopHttp.post<StaffWarrantyClaim>(
    `/warranty-claims/from-job-card/${encodeURIComponent(jobCardId.trim())}`,
    Object.keys(body).length > 0 ? body : null,
  );
  return data;
}

export type StaffWarrantyReturnedPartStatus =
  | 'PENDING_RETURN'
  | 'RECEIVED_AT_WAREHOUSE'
  | 'SHIPPED_TO_OEM'
  | 'SCRAPPED';

export interface StaffWarrantyReturnedPart {
  id: string;
  warrantyClaimId?: number | null;
  jobCardId?: string | null;
  partNumber: string;
  partName: string;
  quantity: number;
  returnStatus: StaffWarrantyReturnedPartStatus | string;
  trackingNumber?: string | null;
  note?: string | null;
  handledBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CreateStaffWarrantyReturnedPartPayload {
  warrantyClaimId?: number;
  jobCardId?: string;
  partNumber: string;
  partName: string;
  quantity: number;
  trackingNumber?: string;
  note?: string;
}

export interface UpdateStaffWarrantyReturnedPartStatusPayload {
  returnStatus: StaffWarrantyReturnedPartStatus | string;
  trackingNumber?: string;
  note?: string;
}

function buildReturnedPartBody(
  payload: CreateStaffWarrantyReturnedPartPayload,
  includeClaimId: boolean,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    partNumber: payload.partNumber.trim(),
    partName: payload.partName.trim(),
    quantity: payload.quantity,
  };
  if (includeClaimId && payload.warrantyClaimId != null) body.warrantyClaimId = payload.warrantyClaimId;
  if (payload.jobCardId?.trim()) body.jobCardId = payload.jobCardId.trim();
  if (payload.trackingNumber?.trim()) body.trackingNumber = payload.trackingNumber.trim();
  if (payload.note?.trim()) body.note = payload.note.trim();
  return body;
}

export async function listStaffWarrantyReturnedParts(
  params: { warrantyClaimId?: number; jobCardId?: string } = {},
): Promise<StaffWarrantyReturnedPart[]> {
  const query: Record<string, string | number> = {};
  if (params.warrantyClaimId != null) query.warrantyClaimId = params.warrantyClaimId;
  if (params.jobCardId?.trim()) query.jobCardId = params.jobCardId.trim();
  const { data } = await staffWorkshopHttp.get<StaffWarrantyReturnedPart[]>(
    '/returned-parts',
    Object.keys(query).length > 0 ? { params: query } : undefined,
  );
  return data;
}

export async function listStaffWarrantyReturnedPartsByClaim(
  claimId: number,
): Promise<StaffWarrantyReturnedPart[]> {
  const { data } = await staffWorkshopHttp.get<StaffWarrantyReturnedPart[]>(
    `/warranty-claims/${claimId}/returned-parts`,
  );
  return data;
}

export async function createStaffWarrantyReturnedPartForClaim(
  claimId: number,
  payload: CreateStaffWarrantyReturnedPartPayload,
): Promise<StaffWarrantyReturnedPart> {
  const { data } = await staffWorkshopHttp.post<StaffWarrantyReturnedPart>(
    `/warranty-claims/${claimId}/returned-parts`,
    buildReturnedPartBody(payload, false),
  );
  return data;
}

export async function createStaffWarrantyReturnedPart(
  payload: CreateStaffWarrantyReturnedPartPayload,
): Promise<StaffWarrantyReturnedPart> {
  const { data } = await staffWorkshopHttp.post<StaffWarrantyReturnedPart>(
    '/returned-parts',
    buildReturnedPartBody(payload, true),
  );
  return data;
}

export async function updateStaffWarrantyReturnedPartStatus(
  partId: string,
  payload: UpdateStaffWarrantyReturnedPartStatusPayload,
): Promise<StaffWarrantyReturnedPart> {
  const body: UpdateStaffWarrantyReturnedPartStatusPayload = {
    returnStatus: payload.returnStatus.trim(),
  };
  if (payload.trackingNumber?.trim()) body.trackingNumber = payload.trackingNumber.trim();
  if (payload.note?.trim()) body.note = payload.note.trim();
  const { data } = await staffWorkshopHttp.patch<StaffWarrantyReturnedPart>(
    `/returned-parts/${encodeURIComponent(partId.trim())}/status`,
    body,
  );
  return data;
}

export interface SubmitStaffWarrantyClaimToOemPayload {
  claimedAmount?: number;
  notes?: string;
}

/** Gửi hồ sơ bảo hành đang SUBMITTED/OPEN/PENDING_APPROVAL (chưa có oemRef) lên hãng. */
export async function submitStaffWarrantyClaimToOem(
  claimId: number,
  payload: SubmitStaffWarrantyClaimToOemPayload = {},
): Promise<StaffWarrantyClaim> {
  const trimmedNotes = payload.notes?.trim();
  const body: SubmitStaffWarrantyClaimToOemPayload = {
    ...(payload.claimedAmount != null && Number.isFinite(payload.claimedAmount)
      ? { claimedAmount: payload.claimedAmount }
      : {}),
    ...(trimmedNotes ? { notes: trimmedNotes } : {}),
  };
  const { data } = await staffWorkshopHttp.post<StaffWarrantyClaim>(
    `/warranty-claims/${claimId}/submit-oem`,
    Object.keys(body).length > 0 ? body : null,
  );
  return data;
}

/** Xác nhận hãng đã chi trả hồ sơ APPROVED có oemRef; BE cập nhật PAID + paidAt. */
export async function payoutStaffWarrantyClaimFromOem(claimId: number): Promise<StaffWarrantyClaim> {
  const { data } = await staffWorkshopHttp.post<StaffWarrantyClaim>(
    `/warranty-claims/${claimId}/payout-oem`,
  );
  return data;
}

/* ------------------------------------------------------------------ */
/* Tiếp nhận xe (migration 022) — /api/v1/services/receptions          */
/* ------------------------------------------------------------------ */

/** WAITING = xưởng hết khoang, chỉ sang CHECKING khi còn chỗ (BE kiểm công suất). */
export type StaffReceptionStatus = 'CHECKING' | 'WAITING' | 'RECEIVED' | 'CANCELLED';

export type StaffReceptionItemType =
  | 'MAINTENANCE_PACKAGE'
  | 'OPERATION'
  | 'REPAIR'
  | 'DIAGNOSTIC'
  | 'PARTS'
  | 'OUT_OF_SCOPE';

export type StaffReceptionDiagnosisStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

export type StaffReceptionApprovalStatus = 'PENDING_APPROVAL' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';

export interface StaffReceptionPhoto {
  id: string;
  photoUrl: string;
  contentType?: string | null;
  createdAt: string;
}

export interface StaffReceptionItem {
  id: string;
  itemType: string;
  itemCode?: string | null;
  name?: string | null;
  description?: string | null;
  diagnosisStatus: StaffReceptionDiagnosisStatus;
  diagnosisNote?: string | null;
  approvalStatus: StaffReceptionApprovalStatus;
  repairAuthorized: boolean;
  approvalReason?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
}

export interface StaffReception {
  id: string;
  receptionCode: string;
  receptionType: 'APPOINTMENT' | 'WALK_IN';
  appointmentId?: string | null;
  vin: string;
  customerId?: string | null;
  status: StaffReceptionStatus;
  checkInNote?: string | null;
  handedOverBy?: string | null;
  safetyWarningFlag: boolean;
  safetyNote?: string | null;
  exteriorChecklist: string[];
  interiorNote?: string | null;
  odometerAtReception?: number | null;
  fuelLevel?: string | null;
  additionalDamageNote?: string | null;
  customerAcknowledged: boolean;
  customerAcknowledgedBy?: string | null;
  customerAcknowledgedAt?: string | null;
  receivedAt?: string | null;
  receivedBy?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancellationReason?: string | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  preliminarySymptoms?: string | null;
  preliminaryFindings?: string | null;
  preliminaryChecks?: string[];
  diagnosedBy?: string | null;
  diagnosedAt?: string | null;
  inspectionPackageCode?: string | null;
  inspectionSystemCodes?: string[];
  warrantyPolicy?: StaffWarrantyPolicy | null;
  items: StaffReceptionItem[];
  photos: StaffReceptionPhoto[];
}

export interface StaffReceptionHistoryEntry {
  id: string;
  eventType: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  actorIdentifier?: string | null;
  actorRole?: string | null;
  reason?: string | null;
  changedAt: string;
}

export interface StaffReceptionAppointmentLookup {
  appointmentId: string;
  appointmentCode?: string | null;
  vin: string;
  licensePlate?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  scheduledTime: string;
  status: StaffAppointmentStatus;
}

/** BE yêu cầu đúng một trong ba tiêu chí tra cứu. */
export interface StaffReceptionLookupParams {
  appointmentCode?: string;
  phone?: string;
  licensePlate?: string;
  vin?: string;
}

export interface StaffReceptionItemPayload {
  itemType: StaffReceptionItemType;
  itemCode?: string;
  name?: string;
  description?: string;
}

export interface CreateStaffWalkInReceptionPayload {
  customerId: string;
  vin: string;
  licensePlate: string;
  customerName?: string;
  customerPhone?: string;
  brand?: string;
  model?: string;
  modelCode?: string;
  productionYear?: number;
  currentMileage?: number;
  items?: StaffReceptionItemPayload[];
  note?: string;
}

export interface UpdateStaffReceptionVehiclePayload {
  licensePlate: string;
  brand?: string;
  model?: string;
  variant?: string;
  color?: string;
  modelCode?: string;
  productionYear?: number;
  currentMileage?: number;
  customerName?: string;
  customerPhone?: string;
}

export interface ReceiveStaffReceptionPayload {
  handedOverBy: string;
  odometerAtReception: number;
  fuelLevel: StaffFuelLevel;
  exteriorChecklist: string[];
  interiorNote?: string;
  additionalDamageNote?: string;
  safetyWarningFlag: boolean;
  safetyNote?: string;
  customerAcknowledged: boolean;
}

/** Tra lịch hẹn có thể tiếp nhận (PENDING_CONFIRMATION/CONFIRMED/ARRIVED) theo mã, SĐT hoặc biển số. */
export async function lookupStaffReceptionAppointments(
  params: StaffReceptionLookupParams,
): Promise<StaffReceptionAppointmentLookup[]> {
  const { data } = await staffWorkshopHttp.get<StaffReceptionAppointmentLookup[]>(
    '/receptions/appointments/lookup',
    { params },
  );
  return data;
}

/** Idempotent theo appointment: gọi lại trả Reception đã mở. Lịch chưa xác nhận bắt buộc có `note`. */
export async function checkInStaffReception(payload: {
  appointmentId: string;
  note?: string;
}): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.post<StaffReception>('/receptions/check-in', payload);
  return data;
}

/** Khách đến không đặt lịch; BE tạo hồ sơ xe nếu VIN chưa có. */
export async function createStaffWalkInReception(
  payload: CreateStaffWalkInReceptionPayload,
): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.post<StaffReception>('/receptions/walk-ins', payload);
  return data;
}

export async function getStaffReception(receptionId: string): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.get<StaffReception>(`/receptions/${receptionId}`);
  return data;
}

export async function getStaffReceptionHistory(
  receptionId: string,
): Promise<StaffReceptionHistoryEntry[]> {
  const { data } = await staffWorkshopHttp.get<StaffReceptionHistoryEntry[]>(
    `/receptions/${receptionId}/history`,
  );
  return data;
}

/** Chỉ thêm được khi Reception đang CHECKING/RECEIVED. */
export async function addStaffReceptionItem(
  receptionId: string,
  payload: StaffReceptionItemPayload,
): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.post<StaffReception>(
    `/receptions/${receptionId}/items`,
    payload,
  );
  return data;
}

export async function updateStaffReceptionItemDiagnosis(
  receptionId: string,
  itemId: string,
  payload: { status: StaffReceptionDiagnosisStatus; note?: string },
): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.patch<StaffReception>(
    `/receptions/${receptionId}/items/${itemId}/diagnosis`,
    payload,
  );
  return data;
}

/** Huỷ hạng mục (bắt buộc lý do); trả toàn bộ Reception sau cập nhật. */
export async function cancelStaffReceptionItem(
  receptionId: string,
  itemId: string,
  reason: string,
): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.post<StaffReception>(
    `/receptions/${receptionId}/items/${itemId}/cancel`,
    { reason },
  );
  return data;
}

export async function updateStaffReceptionVehicle(
  receptionId: string,
  payload: UpdateStaffReceptionVehiclePayload,
): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.patch<StaffReception>(
    `/receptions/${receptionId}/vehicle`,
    payload,
  );
  return data;
}

export interface StaffReceptionPreliminaryDiagnosisPayload {
  symptoms?: string;
  findings?: string;
  checks?: string[];
}

/** Cập nhật chẩn đoán sơ bộ (BE giới hạn 2000/4000/500 ký tự mỗi trường). */
export async function updateStaffReceptionPreliminaryDiagnosis(
  receptionId: string,
  payload: StaffReceptionPreliminaryDiagnosisPayload,
): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.patch<StaffReception>(
    `/receptions/${receptionId}/preliminary-diagnosis`,
    payload,
  );
  return data;
}

export interface StaffReceptionInspectionSelectionPayload {
  /** `null` kèm `systemCodes: []` để xoá lựa chọn (BE cho phép từ commit mới). */
  inspectionPackageCode: string | null;
  systemCodes?: string[];
}

/** Chọn gói và hệ thống kiểm tra trên Reception; BE chuẩn hóa mã và trả lại lựa chọn. */
export async function updateStaffReceptionInspectionSelection(
  receptionId: string,
  payload: StaffReceptionInspectionSelectionPayload,
): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.patch<StaffReception>(
    `/receptions/${receptionId}/inspection-selection`,
    payload,
  );
  return data;
}

/** WAITING → CHECKING; BE trả 409 WORKSHOP_AT_CAPACITY nếu vẫn hết khoang. */
export async function startStaffReceptionChecking(receptionId: string): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.post<StaffReception>(
    `/receptions/${receptionId}/start-checking`,
  );
  return data;
}

/** Chốt tiếp nhận: CHECKING → RECEIVED, cần khách đã xác nhận bàn giao. */
export async function receiveStaffReception(
  receptionId: string,
  payload: ReceiveStaffReceptionPayload,
): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.post<StaffReception>(
    `/receptions/${receptionId}/received`,
    payload,
  );
  return data;
}

export async function cancelStaffReception(
  receptionId: string,
  reason: string,
): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.post<StaffReception>(
    `/receptions/${receptionId}/cancel`,
    { reason },
  );
  return data;
}

/** Ảnh hiện trạng tiếp nhận: JPEG/PNG, ≤5 MiB/ảnh, tối đa 10 ảnh (BE kiểm lại). */
export async function uploadStaffReceptionImages(
  receptionId: string,
  files: File[],
): Promise<StaffReceptionPhoto[]> {
  const form = new FormData();
  files.forEach((file) => form.append('files', file));
  const { data } = await staffWorkshopHttp.post<StaffReceptionPhoto[]>(
    `/receptions/${receptionId}/intake-images`,
    form,
  );
  return data;
}

export async function listStaffReceptionImages(
  receptionId: string,
): Promise<StaffReceptionPhoto[]> {
  const { data } = await staffWorkshopHttp.get<StaffReceptionPhoto[]>(
    `/receptions/${receptionId}/intake-images`,
  );
  return data;
}

/** CHECKING → WAITING (trả xe về hàng chờ khi khoang bị chiếm). */
export async function returnStaffReceptionToWaiting(receptionId: string): Promise<StaffReception> {
  const { data } = await staffWorkshopHttp.post<StaffReception>(
    `/receptions/${receptionId}/waiting`,
  );
  return data;
}

/** Dòng của `GET /receptions` — kèm khách/biển số để danh sách không phải gọi N+1. */
export interface StaffReceptionListItem {
  id: string;
  receptionNumber: string;
  type: string;
  status: StaffReceptionStatus;
  vin: string;
  licensePlate?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  appointmentId?: string | null;
  itemCount: number;
  createdAt: string;
  checkingStartedAt?: string | null;
  receivedAt?: string | null;
}

export interface StaffReceptionListParams {
  status?: StaffReceptionStatus;
  /** Ngày tạo phiếu (yyyy-MM-dd). */
  date?: string;
  vin?: string;
  page?: number;
  size?: number;
}

export interface StaffReceptionListResponse {
  data: StaffReceptionListItem[];
  totalElements: number;
  meta?: { total: number } | null;
}

/** Danh sách phiếu tiếp nhận toàn xưởng; paging 1-based theo quy ước workshop-service. */
export async function listStaffReceptions(
  params: StaffReceptionListParams = {},
): Promise<StaffReceptionListResponse> {
  const { data } = await staffWorkshopHttp.get<StaffReceptionListResponse>('/receptions', { params });
  return data;
}

/* ------------------------------------------------------------------ */
/* Job Card — tạo từ Reception, sửa, huỷ, nhật ký, hạng mục, CSAT     */
/* ------------------------------------------------------------------ */

/** Chỉ Reception RECEIVED mới mở được Job Card; 409 OPEN_JOB_CARD_EXISTS kèm `details.jobCardId`. */
export interface CreateStaffJobCardFromReceptionPayload {
  foremanId?: string;
  reason?: string;
  recallCampaignId?: string;
  recallCampaignVinId?: string;
  warrantyClaimId?: number;
  billingMode?: 'CUSTOMER_PAY' | 'WARRANTY_ONLY' | 'RECALL_ONLY' | 'MIXED';
  warrantyOverride?: boolean;
  serviceType?: StaffJobCardServiceType | string;
  warrantyOverrideReason?: string;
}

export async function createStaffJobCardFromReception(
  receptionId: string,
  payload: CreateStaffJobCardFromReceptionPayload = {},
): Promise<StaffJobCard> {
  const { data } = await staffWorkshopHttp.post<StaffJobCard>(
    `/job-cards/from-reception/${receptionId}`,
    payload,
  );
  return data;
}

/** BE chỉ cho sửa khi Job Card chưa kết thúc/PAYMENT_PENDING; cần ít nhất một trường. */
export interface UpdateStaffJobCardPayload {
  foremanId?: string;
  intakeOdometer?: number;
  fuelLevel?: StaffFuelLevel;
  initialSymptoms?: string;
  /** ISO LocalDateTime (BE tự gắn offset theo cấu hình). */
  promisedAt?: string;
  resolution?: string;
}

export async function updateStaffJobCard(
  jobCardId: string,
  payload: UpdateStaffJobCardPayload,
): Promise<StaffJobCard> {
  const { data } = await staffWorkshopHttp.patch<StaffJobCard>(`/job-cards/${jobCardId}`, payload);
  return data;
}

/** Huỷ Job Card; BE giải phóng KTV/khoang và gỡ giữ phụ tùng. Lý do không bắt buộc. */
export async function cancelStaffJobCard(jobCardId: string, reason?: string): Promise<StaffJobCard> {
  const { data } = await staffWorkshopHttp.patch<StaffJobCard>(`/job-cards/${jobCardId}/cancel`, null, {
    params: reason?.trim() ? { reason: reason.trim() } : {},
  });
  return data;
}

export interface StaffPolicyPartsItem {
  partNumber: string;
  quantity: number;
}

export interface StaffPolicyPartsPayload {
  /** Bỏ trống với Job Card có chiến dịch triệu hồi để BE tự lấy requiredPartCode số lượng 1. */
  items?: StaffPolicyPartsItem[];
  notes?: string;
}

function buildPolicyPartsBody(payload: StaffPolicyPartsPayload): StaffPolicyPartsPayload | null {
  const items = (payload.items ?? []).map((item) => ({
    partNumber: item.partNumber.trim(),
    quantity: item.quantity,
  }));
  const notes = payload.notes?.trim();
  const body: StaffPolicyPartsPayload = {};
  if (items.length > 0) body.items = items;
  if (notes) body.notes = notes;
  return Object.keys(body).length > 0 ? body : null;
}

/** Giữ chỗ phụ tùng chính sách (bảo hành/triệu hồi); BE trả 204. */
export async function reserveStaffPolicyParts(
  jobCardId: string,
  payload: StaffPolicyPartsPayload = {},
): Promise<void> {
  await staffWorkshopHttp.post(
    `/job-cards/${encodeURIComponent(jobCardId)}/policy-parts/reserve`,
    buildPolicyPartsBody(payload),
  );
}

/** Xuất kho phụ tùng chính sách; BE trả 204. */
export async function issueStaffPolicyParts(
  jobCardId: string,
  payload: StaffPolicyPartsPayload = {},
): Promise<void> {
  await staffWorkshopHttp.post(
    `/job-cards/${encodeURIComponent(jobCardId)}/policy-parts/issue`,
    buildPolicyPartsBody(payload),
  );
}

export interface StaffJobCardChangeLog {
  id: string;
  jobCardId: string;
  jobTaskId?: string | null;
  taskName?: string | null;
  actionType: string;
  fieldName?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  reason?: string | null;
  changedBy: string;
  changedByName?: string | null;
  changedByRole?: string | null;
  changedAt: string;
}

export async function listStaffJobCardChangeLogs(
  jobCardId: string,
): Promise<StaffJobCardChangeLog[]> {
  const { data } = await staffWorkshopHttp.get<StaffJobCardChangeLog[]>(
    `/job-cards/${jobCardId}/change-logs`,
  );
  return data;
}

export interface UpdateStaffJobTaskPayload {
  taskName?: string;
  /** Chọn từ danh mục: BE đồng bộ lại tên/giờ/đơn giá theo `service_operations`. */
  operationCode?: string;
  standardLaborHours?: number;
  notes?: string;
  billingParty?: 'CUSTOMER' | 'WARRANTY' | 'RECALL';
  sourceRequestItemId?: string | null;
  /** Liên kết hạng mục phụ kiện Sales (chỉ SERVICE_ADVISOR/FOREMAN_QC; KTV bị chặn TECHNICIAN_NOTES_ONLY). */
  sourceSalesItemId?: string | null;
}

export async function updateStaffJobCardTask(
  jobCardId: string,
  taskId: string,
  payload: UpdateStaffJobTaskPayload,
): Promise<StaffJobTask> {
  const { data } = await staffWorkshopHttp.patch<StaffJobTask>(
    `/job-cards/${jobCardId}/tasks/${taskId}`,
    payload,
  );
  return data;
}

/** Chỉ huỷ được hạng mục chưa FINISHED/CANCELLED; BE bắt buộc lý do. */
export async function cancelStaffJobCardTask(
  jobCardId: string,
  taskId: string,
  reason: string,
): Promise<StaffJobTask> {
  const { data } = await staffWorkshopHttp.patch<StaffJobTask>(
    `/job-cards/${jobCardId}/tasks/${taskId}/cancel`,
    null,
    { params: { reason } },
  );
  return data;
}

/** Backorder theo Job Card (workshop-service chuyển tiếp Parts service). */
export interface StaffBackorderItem {
  poItemId: string;
  partId?: string | null;
  partNumber: string;
  partName?: string | null;
  quantityOrdered: number;
  quantityReceived: number;
  quantityPending: number;
  targetJobCardId?: string | null;
  targetPartRequestId?: string | null;
}

export interface StaffBackorder {
  poId: string;
  poNumber: string;
  orderStatus: string;
  expectedDeliveryDate?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  targetJobCardId?: string | null;
  totalItems?: number | null;
  totalQuantityOrdered?: number | null;
  totalQuantityReceived?: number | null;
  items?: StaffBackorderItem[];
}

export async function listStaffJobCardBackorders(jobCardId: string): Promise<StaffBackorder[]> {
  const { data } = await staffWorkshopHttp.get<StaffBackorder[]>(
    `/job-cards/${jobCardId}/backorders`,
  );
  return data;
}

/* ------------------------------------------------------------------ */
/* CSAT, gói bảo dưỡng, tra cứu triệu hồi                              */
/* ------------------------------------------------------------------ */

export interface StaffCsat {
  id: string;
  jobCardId: string;
  rating: number;
  comment?: string | null;
  submittedBy?: string | null;
  createdAt: string;
}

/** Toàn bộ đánh giá khách (SERVICE_ADVISOR/FOREMAN_QC); chưa phân trang. */
export async function listStaffCsat(): Promise<StaffCsat[]> {
  const { data } = await staffWorkshopHttp.get<StaffCsat[]>('/csat');
  return data;
}

export interface CreateStaffMaintenancePackagePayload {
  code: string;
  name: string;
  mileageMilestone: number;
  description?: string;
  estimatedCost?: number;
  recommendedItems?: string[];
  active?: boolean;
}

export async function createStaffMaintenancePackage(
  payload: CreateStaffMaintenancePackagePayload,
): Promise<StaffMaintenancePackage> {
  const { data } = await staffWorkshopHttp.post<StaffMaintenancePackage>(
    '/maintenance-packages',
    payload,
  );
  return data;
}

export interface StaffRecallCheck {
  vin: string;
  recallFound: boolean;
  campaigns: StaffRecallCampaign[];
}

type LegacyRecallCampaign = Partial<StaffRecallCampaign> & {
  campaignId?: unknown;
  campaignName?: unknown;
};

function optionalText(value: unknown): string | null | undefined {
  if (typeof value !== 'string') return value == null ? null : undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function normalizeRecallCampaign(raw: unknown): StaffRecallCampaign | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as LegacyRecallCampaign & Record<string, unknown>;
  const legacyId = typeof row.campaignId === 'string' ? row.campaignId.trim() : '';
  const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : legacyId;
  if (!id) return null;
  const campaignCode =
    typeof row.campaignCode === 'string' && row.campaignCode.trim()
      ? row.campaignCode.trim()
      : legacyId || id;
  const title =
    typeof row.title === 'string' && row.title.trim()
      ? row.title.trim()
      : typeof row.campaignName === 'string' && row.campaignName.trim()
        ? row.campaignName.trim()
        : campaignCode;
  const defaultTaskName =
    typeof row.defaultTaskName === 'string' && row.defaultTaskName.trim()
      ? row.defaultTaskName.trim()
      : title;
  const issuedAt = optionalText(row.issuedAt) ?? null;
  const createdAt =
    typeof row.createdAt === 'string' && row.createdAt.trim()
      ? row.createdAt.trim()
      : issuedAt ?? '';
  const rawHours = row.laborHours;
  const laborHours =
    rawHours != null && Number.isFinite(Number(rawHours)) ? Number(rawHours) : null;
  return {
    id,
    campaignCode,
    title,
    description: optionalText(row.description) ?? null,
    defaultTaskName,
    status:
      typeof row.status === 'string' && row.status.trim() ? row.status.trim() : 'ACTIVE',
    createdAt,
    requiredPartCode: optionalText(row.requiredPartCode) ?? null,
    laborHours,
    issuedAt,
    remedyType: optionalText(row.remedyType) ?? null,
  };
}

/** Tra VIN có thuộc chiến dịch triệu hồi đang hiệu lực; VIN phải đúng 17 ký tự. */
export async function checkStaffRecallByVin(vin: string): Promise<StaffRecallCheck> {
  const { data } = await staffWorkshopHttp.get<unknown>(
    `/recalls/check/${encodeURIComponent(vin)}`,
  );
  const body =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : null;
  const rawCampaigns = Array.isArray(body?.campaigns)
    ? body.campaigns
    : Array.isArray(data)
      ? data
      : [];
  const campaigns = rawCampaigns
    .map((campaign) => normalizeRecallCampaign(campaign))
    .filter((campaign): campaign is StaffRecallCampaign => campaign !== null);
  const recallFound =
    typeof body?.recallFound === 'boolean' ? body.recallFound : campaigns.length > 0;
  return {
    vin: typeof body?.vin === 'string' && body.vin.trim() ? body.vin : vin,
    recallFound,
    campaigns,
  };
}

export interface StaffAppointmentDayAvailabilityPayload {
  vin: string;
  customerId?: string;
  /** yyyy-MM-dd, múi giờ Việt Nam. */
  date: string;
  items?: { type: string; code: string }[];
}

export interface StaffAppointmentDayAvailability {
  date: string;
  slotIntervalMinutes: number | null;
  slots: StaffAppointmentAvailability[];
}

/** Toàn bộ khung giờ của một ngày kèm sức chứa — dùng để gợi ý giờ còn trống. */
export async function checkStaffAppointmentDayAvailability(
  payload: StaffAppointmentDayAvailabilityPayload,
): Promise<StaffAppointmentDayAvailability> {
  const { data } = await staffWorkshopHttp.post<StaffAppointmentDayAvailability>(
    '/appointments/availability/day',
    payload,
  );
  return data;
}

export interface StaffDashboardSummary {
  totalJobCards: number;
  jobCardsByStatus: Record<string, number>;
  baysByStatus: Record<string, number>;
  totalRevenue: number;
  averageCsat: number;
  csatCount: number;
}

/** Tổng hợp doanh thu/CSAT — BE cho SERVICE_ADVISOR, FOREMAN_QC, ADMIN, SYSTEM_ADMIN, GENERAL_MANAGER. */
export async function getStaffDashboardSummary(
  params: { from?: string; to?: string } = {},
): Promise<StaffDashboardSummary> {
  const { data } = await staffWorkshopHttp.get<StaffDashboardSummary>('/dashboard/summary', {
    params,
  });
  return data;
}


/* ------------------------------------------------------------------ */
/* Danh bạ khách tại quầy + tạo hồ sơ xe cho khách chưa có xe         */
/* ------------------------------------------------------------------ */

export interface StaffCustomerDirectoryItem {
  customerId: string;
  fullName: string;
  phone: string;
  email?: string | null;
  hasPortalAccount: boolean;
}

export interface StaffCustomerSearchResponse {
  data: StaffCustomerDirectoryItem[];
  meta: { total: number; page: number; size: number };
}

/** GET /customers — bắt buộc có phone hoặc name; size tối đa 20. */
export async function searchStaffCustomers(
  params: {
    phone?: string;
    name?: string;
    page?: number;
    size?: number;
  },
  /** JWT staff: BE chuyển tiếp nguyên header sang identity-service (bắt buộc Bearer). */
  accessToken?: string,
): Promise<StaffCustomerSearchResponse> {
  const { data } = await staffWorkshopHttp.get<StaffCustomerSearchResponse>('/customers', {
    params,
    ...(accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}),
  });
  return data;
}

export interface CreateStaffCounterCustomerPayload {
  fullName: string;
  phone: string;
  email?: string;
}

export interface StaffCounterCustomer {
  customerId: string;
  fullName: string;
  phone: string;
  email?: string | null;
  hasPortalAccount: boolean;
  created: boolean;
}

/** POST /customers/counter — 201 khi tạo mới, 200 idempotent khi SĐT đã có hồ sơ. */
export async function createStaffCounterCustomer(
  payload: CreateStaffCounterCustomerPayload,
  accessToken?: string,
): Promise<StaffCounterCustomer> {
  const { data } = await staffWorkshopHttp.post<StaffCounterCustomer>(
    '/customers/counter',
    payload,
    accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
  );
  return data;
}

export interface CreateStaffCustomerVehiclePayload {
  vin: string;
  customerId: string;
  licensePlate: string;
  brand: string;
  model: string;
  productionYear: number;
  currentMileage: number;
  modelCode?: string;
  variant?: string;
  color?: string;
  customerName?: string;
  customerPhone?: string;
}

/** POST /customer-vehicles — gắn VIN vào hồ sơ khách để đặt lịch hộ. */
export async function createStaffCustomerVehicle(
  payload: CreateStaffCustomerVehiclePayload,
): Promise<StaffVehicleProfile> {
  const { data } = await staffWorkshopHttp.post<StaffVehicleProfile>(
    '/customer-vehicles',
    payload,
  );
  return data;
}

/* ------------------------------------------------------------------ */
/* Danh mục gói kiểm tra & báo giá kiểm tra (InspectionCatalogController) */
/* ------------------------------------------------------------------ */

export interface StaffInspectionPackage {
  code: string;
  name: string;
  summary?: string | null;
  /** ALL | CHOOSE_MULTIPLE */
  selectionMode: string;
  minSystems?: number | null;
  includedSystems?: number | null;
  basePrice: number;
  extraSystemPrice?: number | null;
  repairDiscountPercent?: number | null;
  includedSystemCodes?: string[];
  durationMinutes?: number | null;
  active?: boolean;
  activeFrom?: string | null;
  activeTo?: string | null;
}

export interface StaffInspectionGroup {
  code: string;
  name: string;
  summary?: string | null;
  /** BE lưu jsonb dạng chuỗi JSON; chấp nhận cả mảng đã parse. */
  items?: string[] | string | null;
  sortOrder?: number | null;
  active?: boolean;
}

export interface StaffInspectionPackageQuoteRequest {
  systemCodes: string[];
  resolution?: 'PENDING' | 'INSPECTION_ONLY' | 'REPAIR';
}

export interface StaffInspectionPackageQuote {
  packageCode: string;
  systemCount: number;
  base: number;
  extra: number;
  discount: number;
  payable: number;
  policy?: string | null;
}

/** Danh mục gói kiểm tra đang hiệu lực (BE đã lọc active/activeFrom/activeTo). */
export async function listStaffInspectionPackages(): Promise<StaffInspectionPackage[]> {
  const { data } = await staffWorkshopHttp.get<StaffInspectionPackage[]>('/inspection-packages');
  return data;
}

/** Danh mục nhóm hệ thống kiểm tra đang hoạt động. */
export async function listStaffInspectionGroups(): Promise<StaffInspectionGroup[]> {
  const { data } = await staffWorkshopHttp.get<StaffInspectionGroup[]>('/inspection-groups');
  return data;
}

/** Báo giá gói theo danh sách hệ thống đã chọn; BE chuẩn hóa trùng/không hoạt động. */
export async function quoteStaffInspectionPackage(
  packageCode: string,
  payload: StaffInspectionPackageQuoteRequest,
): Promise<StaffInspectionPackageQuote> {
  const { data } = await staffWorkshopHttp.post<StaffInspectionPackageQuote>(
    `/inspection-packages/${encodeURIComponent(packageCode)}/quote`,
    payload,
  );
  return data;
}

/** Đồng bộ bàn giao từ Sales (workshop-service gọi Sales service). Cờ WORKSHOP_SALES_SYNC_ENABLED mặc định tắt. */
export interface StaffSalesDeliverySyncRun {
  runMode?: string | null;
  fetched?: number | null;
  synced?: number | null;
  updated?: number | null;
  skipped?: number | null;
  conflicts?: number | null;
  checkpointUpdatedAt?: string | null;
  checkpointHandoverId?: string | null;
}

export interface StaffSalesDeliverySyncStatus {
  syncKey?: string | null;
  lastCheckpointUpdatedAt?: string | null;
  lastCheckpointHandoverId?: string | null;
  lastPollAt?: string | null;
  lastFullReconcileAt?: string | null;
  lastErrorCode?: string | null;
  lastErrorMessage?: string | null;
  lastErrorAt?: string | null;
  lastRunMode?: string | null;
  lastRunFetched?: number | null;
  lastRunSynced?: number | null;
  lastRunUpdated?: number | null;
  lastRunSkipped?: number | null;
  lastRunConflicts?: number | null;
  updatedAt?: string | null;
  countsByStatus?: Record<string, number> | null;
}

export async function getStaffSalesDeliverySyncStatus(): Promise<StaffSalesDeliverySyncStatus> {
  const { data } = await staffWorkshopHttp.get<StaffSalesDeliverySyncStatus>(
    '/integrations/sales-deliveries/status',
  );
  return data;
}

/** Chỉ SERVICE_ADVISOR/FOREMAN_QC; 409 SALES_SYNC_ALREADY_RUNNING nếu đang chạy, 503 SALES_SYNC_DISABLED nếu tắt cờ. */
export async function syncStaffSalesDeliveries(): Promise<StaffSalesDeliverySyncRun> {
  const { data } = await staffWorkshopHttp.post<StaffSalesDeliverySyncRun>(
    '/integrations/sales-deliveries/sync',
  );
  return data;
}

export async function reconcileStaffSalesDeliveries(): Promise<StaffSalesDeliverySyncRun> {
  const { data } = await staffWorkshopHttp.post<StaffSalesDeliverySyncRun>(
    '/integrations/sales-deliveries/reconcile',
  );
  return data;
}

export async function syncStaffSalesDeliveryOne(handoverId: string): Promise<StaffSalesDeliverySyncRun> {
  const { data } = await staffWorkshopHttp.post<StaffSalesDeliverySyncRun>(
    `/integrations/sales-deliveries/${encodeURIComponent(handoverId)}/sync`,
  );
  return data;
}

export interface StaffPreDeliveryShortageItem {
  partNumber: string;
  partName?: string | null;
  missingQuantity: number;
  eta?: string | null;
}

export interface StaffPreDeliveryAccessoryConfirmation {
  status?: string | null;
  confirmedBy?: string | null;
  confirmedAt?: string | null;
  estimatedStartAt?: string | null;
  estimatedCompletionAt?: string | null;
  reason?: string | null;
  advisorNotes?: string | null;
  scheduleChangeReason?: string | null;
  partsEta?: string | null;
  shortageItems?: StaffPreDeliveryShortageItem[];
}

export interface StaffPreDeliveryScheduleShortagePayload {
  estimatedStartAt?: string;
  estimatedCompletionAt?: string;
  scheduleChangeReason?: string;
  partsEta?: string;
  /** Gửi mảng khác rỗng để chuyển WAITING_PARTS; gửi `[]` để gỡ thiếu hàng khi hàng về đủ. */
  shortageItems?: Array<{
    partNumber: string;
    partName?: string;
    missingQuantity: number;
    eta?: string;
  }>;
}

export interface StaffPreDeliveryAccessoryPricing {
  source?: string | null;
  pricingReference?: string | null;
  currency?: string | null;
  partsTotalAmount?: number | null;
  laborTotalAmount?: number | null;
  estimatedTotalAmount?: number | null;
  validUntil?: string | null;
  note?: string | null;
}

export interface StaffPreDeliveryAccessoryCancellation {
  cancelOperationId?: string | null;
  outcome?: string | null;
  reason?: string | null;
}

export interface StaffPreDeliveryAccessorySnapshot {
  salesRequestId: string;
  requestVersion: number;
  contractId?: string | null;
  vin?: string | null;
  eventSequence?: number | null;
  workItemsHash?: string | null;
  confirmation?: StaffPreDeliveryAccessoryConfirmation | null;
  sourcedPricing?: StaffPreDeliveryAccessoryPricing | null;
  executionStatus?: string | null;
  mandatoryItemsCompleted?: boolean | null;
  qcStatus?: string | null;
  jobCardId?: string | null;
  qcInspectionId?: string | null;
  verifiedVersion?: number | null;
  verifiedWorkItemsHash?: string | null;
  completedAt?: string | null;
  qcInspectedAt?: string | null;
  cancellation?: StaffPreDeliveryAccessoryCancellation | null;
}

export interface StaffPreDeliveryAccessoryConfirmPayload {
  jobCardId?: string;
  estimatedStartAt?: string;
  estimatedCompletionAt?: string;
  reason?: string;
  advisorNotes?: string;
}

export interface StaffPreDeliveryAccessoryDecisionPayload {
  reason: string;
  advisorNotes?: string;
}

export interface StaffPreDeliveryAccessoryCancelPayload {
  requestVersion: number;
  reason?: string;
}

/** BE chưa có endpoint danh sách và snapshot chưa trả items; tra theo UUID salesRequestId. */
export async function getStaffPreDeliveryAccessory(
  salesRequestId: string,
): Promise<StaffPreDeliveryAccessorySnapshot> {
  const { data } = await staffWorkshopHttp.get<StaffPreDeliveryAccessorySnapshot>(
    `/pre-delivery-accessories/${encodeURIComponent(salesRequestId)}`,
  );
  return data;
}

export async function evaluateStaffPreDeliveryPricing(
  salesRequestId: string,
): Promise<StaffPreDeliveryAccessorySnapshot> {
  const { data } = await staffWorkshopHttp.post<StaffPreDeliveryAccessorySnapshot>(
    `/pre-delivery-accessories/${encodeURIComponent(salesRequestId)}/evaluate-pricing`,
  );
  return data;
}

export async function confirmStaffPreDeliveryAccessory(
  salesRequestId: string,
  payload: StaffPreDeliveryAccessoryConfirmPayload = {},
): Promise<StaffPreDeliveryAccessorySnapshot> {
  const { data } = await staffWorkshopHttp.post<StaffPreDeliveryAccessorySnapshot>(
    `/pre-delivery-accessories/${encodeURIComponent(salesRequestId)}/confirm`,
    payload,
  );
  return data;
}

export async function requestRevisionStaffPreDeliveryAccessory(
  salesRequestId: string,
  payload: StaffPreDeliveryAccessoryDecisionPayload,
): Promise<StaffPreDeliveryAccessorySnapshot> {
  const { data } = await staffWorkshopHttp.post<StaffPreDeliveryAccessorySnapshot>(
    `/pre-delivery-accessories/${encodeURIComponent(salesRequestId)}/request-revision`,
    payload,
  );
  return data;
}

export async function rejectStaffPreDeliveryAccessory(
  salesRequestId: string,
  payload: StaffPreDeliveryAccessoryDecisionPayload,
): Promise<StaffPreDeliveryAccessorySnapshot> {
  const { data } = await staffWorkshopHttp.post<StaffPreDeliveryAccessorySnapshot>(
    `/pre-delivery-accessories/${encodeURIComponent(salesRequestId)}/reject`,
    payload,
  );
  return data;
}

export async function syncStaffPreDeliveryExecution(
  salesRequestId: string,
  jobCardId: string,
): Promise<StaffPreDeliveryAccessorySnapshot> {
  const { data } = await staffWorkshopHttp.post<StaffPreDeliveryAccessorySnapshot>(
    `/pre-delivery-accessories/${encodeURIComponent(salesRequestId)}/sync-execution`,
    { jobCardId },
  );
  return data;
}

export async function cancelStaffPreDeliveryAccessory(
  salesRequestId: string,
  payload: StaffPreDeliveryAccessoryCancelPayload,
  idempotencyKey: string,
): Promise<StaffPreDeliveryAccessorySnapshot> {
  const { data } = await staffWorkshopHttp.post<StaffPreDeliveryAccessorySnapshot>(
    `/pre-delivery-accessories/${encodeURIComponent(salesRequestId)}/cancel`,
    payload,
    { headers: { 'Idempotency-Key': idempotencyKey } },
  );
  return data;
}

/** Xưởng đối soát hủy đang chờ (CANCELLATION_PENDING_WORKSHOP); BE trả snapshot mới. */
export async function reconcileStaffPreDeliveryCancellation(
  salesRequestId: string,
): Promise<StaffPreDeliveryAccessorySnapshot> {
  const { data } = await staffWorkshopHttp.post<StaffPreDeliveryAccessorySnapshot>(
    `/pre-delivery-accessories/${encodeURIComponent(salesRequestId)}/reconcile-cancellation`,
  );
  return data;
}

/** Cập nhật dời lịch và/hoặc danh sách phụ kiện thiếu sau khi đơn đã CONFIRMED. */
export async function updateStaffPreDeliveryScheduleOrShortage(
  salesRequestId: string,
  payload: StaffPreDeliveryScheduleShortagePayload,
): Promise<StaffPreDeliveryAccessorySnapshot> {
  const { data } = await staffWorkshopHttp.post<StaffPreDeliveryAccessorySnapshot>(
    `/pre-delivery-accessories/${encodeURIComponent(salesRequestId)}/schedule-or-shortage`,
    payload,
  );
  return data;
}

/* ------------------------------------------------------------------ */
/* VIN 360° Lifecycle & Workshop Analytics / SLA Alerts / CSV Export  */
/* ------------------------------------------------------------------ */

export type StaffVehicleLifecycleEventType =
  | 'SALES_DELIVERY_SYNC'
  | 'PRE_DELIVERY_ACCESSORY'
  | 'OWNERSHIP_TRANSFER'
  | 'APPOINTMENT'
  | 'JOB_CARD'
  | 'RECALL_CAMPAIGN'
  | 'WARRANTY_CLAIM'
  | 'WARRANTY_RETURNED_PART';

export interface StaffVehicleLifecycleSummary {
  vin: string;
  brand?: string | null;
  model?: string | null;
  variant?: string | null;
  modelCode?: string | null;
  licensePlate?: string | null;
  productionYear?: number | null;
  color?: string | null;
  currentMileage?: number | null;
  deliveredAt?: string | null;
  currentOwnerId?: string | null;
  currentOwnerName?: string | null;
  currentOwnerPhone?: string | null;
  warranty?: StaffWarrantyPolicy | null;
}

export interface StaffVehicleLifecycleEvent {
  eventType: StaffVehicleLifecycleEventType | string;
  occurredAt?: string | null;
  referenceId?: string | null;
  referenceCode?: string | null;
  status?: string | null;
  title?: string | null;
  summary?: string | null;
  metadata?: Record<string, unknown> | null;
  details?: Record<string, unknown> | null;
}

export interface StaffVehicleLifecycle {
  generatedAt: string;
  fromDate?: string | null;
  toDate?: string | null;
  vehicle: StaffVehicleLifecycleSummary;
  sortOrder: 'DESC' | string;
  totalEvents: number;
  events: StaffVehicleLifecycleEvent[];
}

export async function getStaffVehicleLifecycle(
  vin: string,
  params: { fromDate?: string; toDate?: string } = {},
): Promise<StaffVehicleLifecycle> {
  const { data } = await staffWorkshopHttp.get<StaffVehicleLifecycle>(
    `/vehicles/${encodeURIComponent(vin.trim().toUpperCase())}/lifecycle`,
    { params },
  );
  return data;
}

export type StaffWorkshopKpiGroupBy = 'AUTO' | 'DAY' | 'HOUR';

export interface StaffWorkshopKpiClaimStatusSummary {
  count: number;
  totalAmount: number;
}

export interface StaffWorkshopKpiTrendBucket {
  bucketLabel: string;
  bucketStart: string;
  bucketEnd: string;
  intakeJobCardsCount: number;
  completedJobCardsCount: number;
  qcPassedCount: number;
  qcFailedCount: number;
  customerSettledRevenue: number;
}

export interface StaffWorkshopKpiReport {
  fromDate: string;
  toDate: string;
  generatedAt: string;
  qcQuality: {
    totalQcInspections: number;
    passedQcInspections: number;
    failedQcInspections: number;
    evaluatedJobCards: number;
    firstTimeRightJobCards: number;
    firstTimeRightRate: number;
  };
  capacityAndBottlenecks: {
    totalBays: number;
    activeBays: number;
    busyBays: number;
    availableBays: number;
    bayUtilizationRate: number;
    waitingPartsJobCards: number;
    waitingPartsPreDeliveryRequests: number;
  };
  cycleTime: {
    completedJobCardsCount: number;
    avgCycleTimeHours: number;
  };
  financialReconciliation: {
    customerSettledRevenue: number;
    totalOemClaimsCount: number;
    totalOemClaimsAmount: number;
    oemClaimsByStatus: Record<string, StaffWorkshopKpiClaimStatusSummary>;
  };
  groupByApplied: 'DAY' | 'HOUR' | string;
  trend: StaffWorkshopKpiTrendBucket[];
}

export type StaffWorkshopSlaAlertType =
  | 'JOB_CARD_OVERDUE'
  | 'JOB_CARD_WAITING_PARTS'
  | 'PRE_DELIVERY_WAITING_PARTS'
  | 'PRE_DELIVERY_OVERDUE'
  | 'QUOTATION_PENDING_RESPONSE'
  | 'RETURNED_PART_PENDING_OVERDUE';

export interface StaffWorkshopSlaAlertItem {
  alertType: StaffWorkshopSlaAlertType | string;
  severity: 'HIGH' | 'MEDIUM' | string;
  referenceId?: string | null;
  referenceCode?: string | null;
  vin?: string | null;
  status?: string | null;
  detectedSince?: string | null;
  overdueHours: number;
  reason?: string | null;
}

export interface StaffWorkshopSlaAlerts {
  generatedAt: string;
  summary: {
    totalAlerts: number;
    highSeverityCount: number;
    mediumSeverityCount: number;
    byType: Record<string, number>;
  };
  alerts: StaffWorkshopSlaAlertItem[];
}

export interface StaffWorkshopVehicleHistoryItem {
  jobCardId: string;
  jobCardCode: string;
  vin: string;
  licensePlate?: string | null;
  vehicleModel?: string | null;
  customerName?: string | null;
  serviceType?: string | null;
  billingMode?: string | null;
  status: string;
  receivedAt?: string | null;
  startTime?: string | null;
  promisedAt?: string | null;
  endTime?: string | null;
  qcInspectedAt?: string | null;
  qcResult?: string | null;
  handoverAt?: string | null;
  cycleTimeMinutes?: number | null;
  bayCode?: string | null;
  bayName?: string | null;
  serviceAdvisorName?: string | null;
  technicianNames?: string[];
  customerAmount?: number | null;
  oemClaimAmount?: number | null;
}

export interface StaffWorkshopVehicleHistoryPage {
  generatedAt: string;
  fromDate: string;
  toDate: string;
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  items: StaffWorkshopVehicleHistoryItem[];
}

export interface StaffWorkshopVehicleHistoryParams {
  fromDate?: string;
  toDate?: string;
  vin?: string;
  status?: string;
  serviceType?: string;
  /** 0-based (BE mặc định 0). */
  page?: number;
  /** Tối đa 100 (BE mặc định 20). */
  size?: number;
}

export interface StaffCsvExportResult {
  blob: Blob;
  filename: string;
}

function parseCsvFilename(headers: unknown, fallback: string): string {
  const source = (headers ?? {}) as Record<string, unknown>;
  const matchKey = Object.keys(source).find((key) => key.toLowerCase() === 'content-disposition');
  const raw = matchKey ? source[matchKey] : undefined;
  if (typeof raw !== 'string') return fallback;
  const utf8Match = /filename\*=UTF-8''([^;\s]+)/i.exec(raw);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const plainMatch = /filename="?([^";\n]+)"?/i.exec(raw);
  return plainMatch?.[1]?.trim() || fallback;
}

export async function getStaffWorkshopKpiReport(
  params: { fromDate?: string; toDate?: string; groupBy?: StaffWorkshopKpiGroupBy } = {},
): Promise<StaffWorkshopKpiReport> {
  const { data } = await staffWorkshopHttp.get<StaffWorkshopKpiReport>('/reports/kpi', { params });
  return data;
}

async function unwrapBlobApiError(error: unknown): Promise<never> {
  if (error instanceof ApiError && error.details instanceof Blob) {
    try {
      const text = await error.details.text();
      const parsed = JSON.parse(text) as { message?: unknown; code?: unknown };
      if (parsed && typeof parsed === 'object') {
        const message =
          typeof parsed.message === 'string' && parsed.message.trim()
            ? parsed.message.trim()
            : error.message;
        throw new ApiError(error.status, message, parsed);
      }
    } catch (parseError) {
      if (parseError instanceof ApiError) throw parseError;
    }
  }
  throw error;
}

export async function exportStaffWorkshopKpiCsv(
  params: { fromDate?: string; toDate?: string; groupBy?: StaffWorkshopKpiGroupBy } = {},
): Promise<StaffCsvExportResult> {
  try {
    const response = await staffWorkshopHttp.get<Blob>('/reports/kpi/export', {
      params,
      responseType: 'blob',
      headers: { Accept: 'text/csv, application/json' },
    });
    return {
      blob: response.data instanceof Blob ? response.data : new Blob([response.data], { type: 'text/csv;charset=utf-8' }),
      filename: parseCsvFilename(response.headers, 'workshop-kpi.csv'),
    };
  } catch (error) {
    return unwrapBlobApiError(error);
  }
}

export async function getStaffWorkshopSlaAlerts(): Promise<StaffWorkshopSlaAlerts> {
  const { data } = await staffWorkshopHttp.get<StaffWorkshopSlaAlerts>('/reports/sla-alerts');
  return data;
}

export async function getStaffWorkshopVehicleHistory(
  params: StaffWorkshopVehicleHistoryParams = {},
): Promise<StaffWorkshopVehicleHistoryPage> {
  const { data } = await staffWorkshopHttp.get<StaffWorkshopVehicleHistoryPage>('/reports/vehicle-history', {
    params,
  });
  return data;
}

export async function exportStaffWorkshopVehicleHistoryCsv(
  params: Omit<StaffWorkshopVehicleHistoryParams, 'page' | 'size'> = {},
): Promise<StaffCsvExportResult> {
  try {
    const response = await staffWorkshopHttp.get<Blob>('/reports/vehicle-history/export', {
      params,
      responseType: 'blob',
      headers: { Accept: 'text/csv, application/json' },
    });
    return {
      blob: response.data instanceof Blob ? response.data : new Blob([response.data], { type: 'text/csv;charset=utf-8' }),
      filename: parseCsvFilename(response.headers, 'workshop-vehicle-history.csv'),
    };
  } catch (error) {
    return unwrapBlobApiError(error);
  }
}
