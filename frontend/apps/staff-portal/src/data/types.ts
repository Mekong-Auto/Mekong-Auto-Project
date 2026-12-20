export type LeadTemperature = 'HOT' | 'WARM' | 'COLD';
export type LeadStage = 'NEW' | 'CONTACTED' | 'TEST_DRIVE' | 'NEGOTIATING' | 'WON' | 'LOST';

export interface Lead {
  id: string;
  name: string;
  phone: string;
  source: 'Website' | 'Facebook' | 'Zalo' | 'Showroom' | 'Giới thiệu';
  temperature: LeadTemperature;
  score: number;
  interest: string;
  stage: LeadStage;
  owner: string;
  updatedAt: string;
  note?: string;
}

export interface TestDrive {
  id: string;
  customer: string;
  phone: string;
  model: string;
  date: string;
  time: string;
  status: 'PENDING' | 'CONFIRMED' | 'DONE' | 'CANCELLED';
  advisor: string;
}

export interface Quote {
  id: string;
  customer: string;
  model: string;
  version: string;
  price: number;
  discount: number;
  total: number;
  status: 'DRAFT' | 'SENT' | 'APPROVED' | 'EXPIRED';
  createdAt: string;
  owner: string;
}

export interface VinHold {
  id: string;
  vin: string;
  model: string;
  color: string;
  customer: string;
  status: 'HOLD_PENDING_DEPOSIT' | 'DEPOSIT_CONFIRMED' | 'CONTRACT_SIGNED' | 'FULL_PAYMENT' | 'DELIVERED' | 'CANCELLED';
  expiresAt: string;
  advisor: string;
}

export type JobStatus =
  | 'INTAKE'
  | 'QUOTED'
  | 'CUSTOMER_APPROVED'
  | 'IN_PROGRESS'
  | 'QC_PENDING'
  | 'QC_PASSED'
  | 'PAYMENT_PENDING'
  | 'COMPLETED'
  | 'CLOSED';

export type TaskStatus = 'PENDING' | 'DISPATCHED' | 'IN_PROGRESS' | 'PAUSED' | 'FINISHED';

export interface JobTask {
  id: string;
  name: string;
  tech: string;
  status: TaskStatus;
  hours: number;
}

export interface JobPart {
  sku: string;
  name: string;
  qty: number;
  price: number;
}

export interface JobCard {
  id: string;
  vin: string;
  plate: string;
  model: string;
  year: number;
  customer: string;
  phone: string;
  km: number;
  status: JobStatus;
  bay?: number;
  advisor: string;
  tech?: string;
  checkIn: string;
  promise: string;
  tasks: JobTask[];
  parts: JobPart[];
  labor: number;
  note?: string;
}

export type BayStatus = 'BUSY' | 'QC' | 'DONE' | 'FREE';

export interface Bay {
  no: number;
  status: BayStatus;
  jobId?: string;
}

export interface Part {
  sku: string;
  name: string;
  unit: string;
  price: number;
  stock: number;
  min: number;
  bin: string;
}

export interface Requisition {
  id: string;
  jobId: string;
  plate: string;
  model: string;
  tech: string;
  items: Array<{ sku: string; name: string; qty: number }>;
  status: 'PENDING' | 'ALLOCATED' | 'ISSUED' | 'BACKORDERED';
  requestedAt: string;
}

export interface Backorder {
  id: string;
  sku: string;
  name: string;
  qty: number;
  supplier: string;
  eta: string;
  status: 'DRAFT' | 'ORDERED' | 'IN_TRANSIT' | 'RECEIVED';
}

export interface Vehicle {
  vin: string;
  model: string;
  version: string;
  color: string;
  year: number;
  price: number;
  status: 'IN_STOCK' | 'HOLD' | 'PDI' | 'SOLD' | 'INCOMING';
  location: string;
}

export interface Payment {
  id: string;
  type: 'DEPOSIT' | 'SETTLEMENT';
  ref: string;
  customer: string;
  amount: number;
  status: 'PENDING' | 'CONFIRMED';
  dueAt: string;
  method?: string;
}

export interface Activity {
  id: string;
  who: string;
  action: string;
  target: string;
  at: string;
}

export interface StaffMember {
  id: string;
  /** UUID tương ứng bên DB xưởng (seed demo) — dùng cho service_advisor_id/foreman_id khi chưa có JWT. */
  backendId?: string;
  name: string;
  role: string;
  roleLabel: string;
  branch: string;
}

/* ------------------------------------------------------- dịch vụ: lịch hẹn */

export type AppointmentStatus = 'BOOKED' | 'ARRIVED' | 'RESCHEDULED' | 'CANCELLED';

export interface Appointment {
  id: string;
  customer: string;
  phone: string;
  vin: string;
  plate: string;
  model: string;
  serviceType: string;
  scheduledAt: string;
  status: AppointmentStatus;
  advisor: string;
  bay?: number;
  note?: string;
}

/* ----------------------------------------------------- dịch vụ: báo giá */

export type ServiceQuoteStatus = 'DRAFT' | 'SENT_TO_CUSTOMER' | 'APPROVED' | 'REJECTED';

export interface ServiceQuotation {
  id: string;
  jobId: string;
  customer: string;
  plate: string;
  model: string;
  version: number;
  labor: number;
  parts: number;
  taxRate: number;
  total: number;
  status: ServiceQuoteStatus;
  current: boolean;
  sentAt?: string;
  decidedAt?: string;
}

/* --------------------------------------------------- dịch vụ: bảo dưỡng km */

export interface MaintenancePackage {
  model: string;
  intervalKm: number;
  months: number;
  laborHours: number;
  price: number;
  items: string[];
}

export type ReminderStatus = 'DUE_SOON' | 'OVERDUE' | 'BOOKED';

export interface MaintenanceReminder {
  id: string;
  vin: string;
  plate: string;
  model: string;
  customer: string;
  phone: string;
  currentKm: number;
  dueKm: number;
  dueAt: string;
  status: ReminderStatus;
  remindedAt?: string;
}

/* ------------------------------------------------------- bảo hành & triệu hồi */

export type WarrantyStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'PAID' | 'CLOSED';

export interface WarrantyClaim {
  id: string;
  vin: string;
  plate: string;
  model: string;
  customer: string;
  phone: string;
  issue: string;
  claimDate: string;
  status: WarrantyStatus;
  coverage: string;
  requestedAmount: number;
  approvedAmount?: number;
  evidenceCount: number;
  oemRef?: string;
  jobId?: string;
  partCode?: string;
}

export type RecallRemedy = 'REPLACE_ALL' | 'INSPECT_AND_REPLACE' | 'SOFTWARE_UPDATE' | 'INSPECT_ONLY';

export type RecallPartStatus = 'READY' | 'ORDERED' | 'SHORT';

export interface RecallCampaign {
  id: string;
  code: string;
  title: string;
  description: string;
  status: 'ACTIVE' | 'DRAFT' | 'CLOSED';
  remedy: RecallRemedy;
  taskName: string;
  requiredPartCode?: string;
  partStatus: RecallPartStatus;
  laborHours: number;
  issuedAt: string;
  source: 'Hãng' | 'Nội bộ';
}

export type RecallVinStatus = 'NOT_STARTED' | 'COMPLETED' | 'CUSTOMER_DECLINED';

export interface RecallVin {
  campaignId: string;
  vin: string;
  plate: string;
  model: string;
  customer: string;
  phone: string;
  soldAt: string;
  invited: boolean;
  invitedAt?: string;
  completionStatus: RecallVinStatus;
}
