import type { JobCardStatus, JobTaskStatus } from '@mekong/types';
import { publicWorkshopHttp, workshopHttp } from './http-client';

export interface WorkshopJobCard {
  id: string;
  jobCardNumber: string;
  vin: string;
  customerId: string;
  serviceAdvisorId: string;
  foremanId: string;
  intakeOdometer: number;
  fuelLevel: string;
  intakeImages: string;
  initialSymptoms: string;
  serviceType: string;
  status: JobCardStatus;
  startTime?: string;
  endTime?: string;
  createdAt: string;
}

export interface WorkshopJobTask {
  id: string;
  jobCardId: string;
  taskName: string;
  status: JobTaskStatus;
  standardLaborHours?: number;
  hourlyRate?: number;
  technicianId?: string;
  bayId?: number;
  taskType?: string;
  /** NOT_REQUIRED | PENDING_APPROVAL | APPROVED | REJECTED */
  approvalStatus?: string | null;
  notes?: string | null;
  startedAt?: string;
  finishedAt?: string;
}

export interface WorkshopQuotation {
  id: string;
  jobCardId: string;
  totalLaborCost: number;
  totalPartsCost: number;
  taxAmount: number;
  grandTotal: number;
  partsItems?: string;
  rejectionReason?: string;
  status: 'DRAFT' | 'SENT_TO_CUSTOMER' | 'PARTIALLY_APPROVED' | 'APPROVED' | 'REJECTED';
  customerApprovedAt?: string;
}

export interface RecallCampaign {
  campaignId: string;
  campaignName: string;
  requiredPartCode: string;
  laborHours: number;
}

export interface RecallCheckResult {
  vin: string;
  recallFound: boolean;
  campaigns: RecallCampaign[];
}

export interface WorkshopWarrantyClaim {
  id: number;
  vin: string;
  customerName?: string;
  issueDescription?: string;
  status: string;
  claimDate?: string;
  evidenceImages?: string;
}

/** Lấy job card theo VIN (BE tự giới hạn theo khách đang đăng nhập). */
export async function listJobCardsByVin(vin: string): Promise<WorkshopJobCard[]> {
  const { data } = await workshopHttp.get<WorkshopJobCard[]>('/job-cards', { params: { vin } });
  return data;
}

export async function getJobCard(id: string): Promise<WorkshopJobCard> {
  const { data } = await workshopHttp.get<WorkshopJobCard>(`/job-cards/${id}`);
  return data;
}

/** Customer được đọc tasks của job card thuộc mình; task đã có technicianName/bayNumber. */
export async function getJobTasks(jobCardId: string): Promise<WorkshopJobTask[]> {
  const { data } = await workshopHttp.get<WorkshopJobTask[]>(`/job-cards/${jobCardId}/tasks`);
  return data;
}

export type JobTaskApprovalDecision = 'APPROVED' | 'REJECTED';

/** Chỉ chủ xe được duyệt/từ chối hạng mục đang PENDING_APPROVAL; từ chối bắt buộc lý do. */
export async function decideJobTaskApproval(
  jobCardId: string,
  taskId: string,
  status: JobTaskApprovalDecision,
  reason?: string,
): Promise<WorkshopJobTask> {
  const { data } = await workshopHttp.patch<WorkshopJobTask>(
    `/job-cards/${jobCardId}/tasks/${taskId}/approval`,
    reason ? { status, reason } : { status },
  );
  return data;
}

export async function listQuotations(jobCardId: string): Promise<WorkshopQuotation[]> {
  const { data } = await workshopHttp.get<WorkshopQuotation[]>(`/job-cards/${jobCardId}/quotations`);
  return data;
}

export async function approveQuotation(quotationId: string): Promise<WorkshopQuotation> {
  const { data } = await workshopHttp.patch<WorkshopQuotation>(`/quotations/${quotationId}/approve`);
  return data;
}

export async function rejectQuotation(quotationId: string, reason?: string): Promise<WorkshopQuotation> {
  const { data } = await workshopHttp.patch<WorkshopQuotation>(`/quotations/${quotationId}/reject`, null, {
    params: reason ? { reason } : undefined,
  });
  return data;
}

export async function checkRecall(vin: string): Promise<RecallCheckResult> {
  const { data } = await workshopHttp.get<RecallCheckResult>(`/recalls/check/${encodeURIComponent(vin)}`);
  return data;
}

/**
 * Tra cứu triệu hồi công khai — không cần đăng nhập, không trả dữ liệu chủ xe.
 * Proxy dev map `/api/public/recall/*` → `/api/v1/services/public/recalls/check/*` (không Basic Auth).
 */
export async function checkPublicRecall(vin: string): Promise<RecallCheckResult> {
  const { data } = await publicWorkshopHttp.get<RecallCheckResult>(`/recall/${encodeURIComponent(vin)}`);
  return data;
}

export async function listWarrantyClaims(vin: string): Promise<WorkshopWarrantyClaim[]> {
  const { data } = await workshopHttp.get<WorkshopWarrantyClaim[]>('/warranty-claims', { params: { vin } });
  return data;
}

export interface AppointmentAvailabilityPayload {
  vin: string;
  customerId?: string;
  appointmentDate: string;
  items?: { type: string; code: string }[];
}

/** `status`: AVAILABLE | FULL | UNAVAILABLE; `reason` là mã lý do BE (SLOT_FULL, WORKSHOP_NOT_READY…). */
export interface AppointmentAvailability {
  appointmentDate: string;
  estimatedDurationMinutes: number;
  capacity: number;
  occupiedCapacity: number;
  status: 'AVAILABLE' | 'FULL' | 'UNAVAILABLE';
  reason?: string | null;
}

/** Kiểm tra khung giờ trước khi đặt lịch; không chặn cứng — BE vẫn kiểm lại khi tạo. */
export async function checkAppointmentAvailability(
  payload: AppointmentAvailabilityPayload,
): Promise<AppointmentAvailability> {
  const { data } = await workshopHttp.post<AppointmentAvailability>(
    '/appointments/availability',
    payload,
  );
  return data;
}
