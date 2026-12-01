import { staffWorkshopHttp } from './http-client';

/**
 * Type bám theo DTO/entity của workshop-service (2026-12-01).
 * LocalDateTime được BE serialize kèm offset +07:00 (trừ claimDate dạng local).
 */

export type StaffServiceType = 'PERIODIC_MAINTENANCE' | 'RECALL' | 'GENERAL_REPAIR';

export interface StaffAppointment {
  id: string;
  vin: string;
  customerId: string;
  serviceAdvisorId?: string | null;
  appointmentDate: string;
  mileageMilestone?: number | null;
  serviceType: string;
  status: string;
  note?: string | null;
  licensePlate?: string | null;
  appointmentCode?: string | null;
  checkedInAt?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  vehicleModel?: string | null;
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
}

export interface StaffJobTask {
  id: string;
  jobCardId: string;
  bayId?: number | null;
  technicianId?: string | null;
  taskName: string;
  standardLaborHours: number;
  hourlyRate: number;
  status: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  technicianName?: string | null;
  bayNumber?: string | null;
}

export interface StaffQuotationPart {
  partNumber: string;
  partName: string;
  quantity: number;
  unitPrice: number;
}

export interface StaffQuotation {
  id: string;
  jobCardId: string;
  totalLaborCost: number;
  totalPartsCost: number;
  taxAmount: number;
  grandTotal: number;
  customerApprovedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  customerRejectedAt?: string | null;
  current: boolean;
  partsItems: string;
  rejectionReason?: string | null;
  quotationVersion: number;
  status: 'DRAFT' | 'SENT_TO_CUSTOMER' | 'PARTIALLY_APPROVED' | 'APPROVED' | 'REJECTED';
}

export interface StaffMaintenanceReminder {
  vin: string;
  brand?: string | null;
  model?: string | null;
  currentMileage?: number | null;
  expectedMileage?: number | null;
  expectedDate?: string | null;
  status: 'OVERDUE' | 'DUE_SOON' | 'UPCOMING';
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
}

export interface StaffWarrantyClaim {
  id: number;
  vin: string;
  customerName?: string | null;
  issueDescription?: string | null;
  status: string;
  claimDate?: string | null;
  evidenceImages: string;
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
}

export interface StaffInvoice {
  invoiceNumber: string;
  jobCardId: string;
  quotationId: string;
  customerId: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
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
}

export type StaffJobCardServiceType =
  | 'PERIODIC_MAINTENANCE'
  | 'GENERAL_REPAIR'
  | 'BODY_PAINT'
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
  serviceAdvisorId?: string;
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

export async function updateStaffAppointmentStatus(
  appointmentId: string,
  status: 'RESCHEDULED' | 'CANCELLED',
): Promise<StaffAppointment> {
  const { data } = await staffWorkshopHttp.patch<StaffAppointment>(`/appointments/${appointmentId}/status`, null, {
    params: { status },
  });
  return data;
}

/** Đổi giờ hẹn — BE chỉ nhận phút :00/:30, kiểm capacity và giữ appointmentCode. */
export async function rescheduleStaffAppointment(
  appointmentId: string,
  appointmentDate: string,
): Promise<StaffAppointment> {
  const { data } = await staffWorkshopHttp.patch<StaffAppointment>(`/appointments/${appointmentId}/schedule`, {
    appointmentDate,
  });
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

export async function listStaffJobCards(params: { vin?: string; status?: string } = {}): Promise<StaffJobCard[]> {
  const { data } = await staffWorkshopHttp.get<StaffJobCard[]>('/job-cards', { params });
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
}

/** Hạng mục do cố vấn/quản đốc ghi nhận; BE luôn tạo ở PENDING và chưa gán kỹ thuật viên. */
export async function createStaffJobTask(
  jobCardId: string,
  payload: CreateStaffJobTaskPayload,
): Promise<StaffJobTask> {
  const { data } = await staffWorkshopHttp.post<StaffJobTask>(`/job-cards/${jobCardId}/tasks`, payload);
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

export async function listStaffJobTasks(jobCardId: string): Promise<StaffJobTask[]> {
  const { data } = await staffWorkshopHttp.get<StaffJobTask[]>(`/job-cards/${jobCardId}/tasks`);
  return data;
}

export async function listStaffQuotations(jobCardId: string): Promise<StaffQuotation[]> {
  const { data } = await staffWorkshopHttp.get<StaffQuotation[]>(`/job-cards/${jobCardId}/quotations`);
  return data;
}

export interface CreateStaffQuotationPayload {
  parts: StaffQuotationPart[];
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

export async function listStaffMaintenanceReminders(): Promise<StaffMaintenanceReminder[]> {
  const { data } = await staffWorkshopHttp.get<StaffMaintenanceReminder[]>('/maintenance-reminders');
  return data;
}

export async function listStaffMaintenancePackages(): Promise<StaffMaintenancePackage[]> {
  const { data } = await staffWorkshopHttp.get<StaffMaintenancePackage[]>('/maintenance-packages');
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
