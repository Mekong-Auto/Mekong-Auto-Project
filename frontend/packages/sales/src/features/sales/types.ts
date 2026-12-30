export type LeadStatus = 'NEW' | 'CONTACTED' | 'TEST_DRIVEN' | 'NEGOTIATING' | 'WON' | 'LOST';
export type LeadSource =
  | 'WEB_PORTAL'
  | 'SHOWROOM_DIRECT'
  | 'HOTLINE'
  | 'FACEBOOK'
  | 'EVENT'
  | 'SHOWROOM'
  | 'WEBSITE'
  | 'PHONE'
  | 'REFERRAL'
  | 'OTHER';
export type LeadPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type LeadTemperature = 'HOT' | 'WARM' | 'COLD';
export type AiScoringStatus =
  | 'SCORED'
  | 'DISABLED'
  | 'INSUFFICIENT_DATA'
  | 'UNSUPPORTED_INPUT'
  | 'UNAVAILABLE'
  | 'INVALID_RESPONSE'
  | 'NOT_SCORED';
export type LeadSort = 'createdAt,desc' | 'createdAt,asc' | 'nextFollowUpDate,asc' | 'aiScore,desc';
export type LeadActivityType =
  | 'CALL'
  | 'EMAIL'
  | 'MEETING'
  | 'CONSULTATION'
  | 'TEST_DRIVE'
  | 'NOTE'
  | 'FOLLOW_UP'
  | 'STATUS_CHANGE';

export interface LeadResponse {
  id: string;
  customerId: string | null;
  customer: {
    id: string | null;
    fullName: string;
    phone: string;
    email: string | null;
  } | null;
  contactFullName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  assignedSalesStaffId: string | null;
  interestedModelId: number | null;
  source: LeadSource;
  status: LeadStatus;
  score: number | string | null;
  temperature: LeadTemperature | null;
  aiScoringStatus?: AiScoringStatus | string | null;
  aiModelVersion?: string | null;
  aiScoredAt?: string | null;
  lastContactDate: string | null;
  nextFollowUpDate: string | null;
  createdAt: string;
  updatedAt: string;
  leadCode: string;
  budgetMin: number | string | null;
  budgetMax: number | string | null;
  priority: LeadPriority;
  lostReason: string | null;
  createdBy: string;
  customerConvertedAt: string | null;
  customerConvertedBy: string | null;
  contactAddress?: string | null;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ApiEnvelope<T> {
  data: T;
  message: string | null;
  meta: PaginationMeta | null;
}

export interface LeadListFilters {
  page: number;
  pageSize: number;
  q: string;
  customerId?: string;
  status: LeadStatus | '';
  source: LeadSource | '';
  priority: LeadPriority | '';
  overdue: boolean;
  sort: LeadSort;
}

export interface CreateCustomerRequest {
  fullName: string;
  phone: string;
  email?: string;
  address?: string;
}

export interface PatchCustomerRequest {
  fullName: string;
  phone: string;
  email?: string | null;
  identityNumber?: string | null;
  address?: string | null;
}

export interface CreateLeadRequest {
  contactFullName: string;
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  assignedSalesStaffId?: string;
  interestedModelId: number;
  source: LeadSource;
  priority?: LeadPriority;
  budgetMin?: number;
  budgetMax?: number;
}

export interface LeadCustomerMatch {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  matchedBy: string[];
}

export interface LeadCustomerConversionPreview {
  matches: LeadCustomerMatch[];
  matchesRequireManager: boolean;
}

export type LeadCustomerConversionRequest =
  { customerId: string; createNew?: false } | { customerId?: never; createNew: true };

export interface LeadAssignee {
  id: string;
  name: string;
}

export interface PatchLeadRequest {
  interestedModelId?: number;
  source?: LeadSource;
  priority?: LeadPriority;
  budgetMin?: number | null;
  budgetMax?: number | null;
  nextFollowUpDate?: string | null;
}

export interface LeadStatusUpdateRequest {
  status: LeadStatus;
  lostReason?: string;
}

export interface LeadAssignmentRequest {
  assignedSalesStaffId: string;
  reason?: string;
}

export interface LeadActivityResponse {
  id: string;
  leadId: string;
  activityType: LeadActivityType;
  summary: string;
  details: string | null;
  outcome: string | null;
  occurredAt: string | null;
  nextActionAt: string | null;
  createdBy: string;
  createdAt: string | null;
}

export interface CreateLeadActivityRequest {
  activityType: LeadActivityType;
  summary: string;
  details?: string;
  outcome?: string;
  occurredAt: string;
  nextActionAt?: string;
}

export type TestDriveStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';

export interface TestDriveResponse {
  id: string;
  leadId: string;
  customerId: string;
  customer?: {
    id: string;
    fullName: string;
    phone: string;
  } | null;
  salesStaffId: string;
  vin: string;
  appointmentDate: string;
  licenseImageUrl: string;
  status: TestDriveStatus;
  feedbackNotes: string | null;
  endAt: string;
  createdAt: string;
}

export interface CreateTestDriveRequest {
  leadId: string;
  vin: string;
  appointmentDate: string;
  licenseImageUrl: string;
}

export interface PatchTestDriveRequest {
  vin?: string;
  appointmentDate?: string;
  licenseImageUrl?: string;
}

export interface LicenseImageUploadResponse {
  imageId: string;
  licenseImageUrl: string;
  contentType: 'image/jpeg' | 'image/png';
  sizeBytes: number;
}

export interface QuotationResponse {
  id: string;
  leadId: string;
  salesStaffId: string;
  variantId: number;
  basePrice: number | string;
  discountAmount: number | string;
  registrationFeeEstimated: number | string;
  insuranceEstimated: number | string;
  totalAmount: number | string;
  requiresManagerApproval: boolean;
  approvalStatus: string;
  createdAt: string;
  updatedAt: string;
  quotationCode: string;
  versionNo: number;
  accessoriesAmount: number | string;
  validUntil: string | null;
  approvedByManagerId: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  revisionNote?: string | null;
  promotionId?: string | null;
  promotionCodeSnapshot?: string | null;
  promotionDiscountAmount?: number | string | null;
  promotionAppliedAt?: string | null;
}

export interface CreateQuotationRequest {
  leadId: string;
  variantId: number;
  basePrice: number;
  discountAmount: number;
  accessoriesAmount: number;
  registrationFeeEstimated: number;
  insuranceEstimated: number;
  validUntil?: string;
}

export type PreferredContactMethod = 'PHONE' | 'EMAIL' | 'SMS' | 'OTHER';
export type CustomerSort = 'createdAt,desc' | 'createdAt,asc' | 'fullName,asc' | 'fullName,desc';

export interface CustomerResponse {
  id: string;
  userId: string | null;
  salesStaffId: string | null;
  identityNumber: string | null;
  dateOfBirth?: string | null;
  identityIssueDate?: string | null;
  identityIssuePlace?: string | null;
  permanentAddress?: string | null;
  fullName: string;
  phone: string;
  email: string | null;
  address: string | null;
  preferredContactMethod: PreferredContactMethod | null;
  consentMarketing: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CustomerContractResponse {
  id: string;
  contractNumber: string;
  leadId: string;
  customerId: string;
  salesStaffId: string;
  vin: string;
  totalPrice: number | string;
  paidAmount: number | string;
  contractStatus: string;
  paymentMethodExpected: string;
  signedAt: string | null;
  createdAt: string;
}

export interface CustomerHandoverResponse {
  id: string;
  contractId: string;
  vin: string;
  salesStaffId: string;
  status: string;
  handoverDate: string | null;
  odometerReading: number | null;
  createdAt: string | null;
}

export interface CustomerListFilters {
  page: number;
  pageSize: number;
  q: string;
  sort: CustomerSort;
}

export interface LeadAssignmentResponse {
  id: string;
  leadId: string;
  fromSalesStaffId: string | null;
  toSalesStaffId: string;
  assignedByManagerId: string;
  reason: string | null;
  assignedAt: string;
}

export type CustomerTestDriveRequestStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';

export interface CustomerTestDriveRequestSalesResponse {
  id: string;
  requestCode: string;
  customerUserId: string;
  customerId: string | null;
  contactFullName: string;
  contactPhone: string;
  contactEmail: string | null;
  modelCode: string | null;
  trimId: string;
  trimName: string | null;
  preferredStartAt: string;
  preferredEndAt: string;
  location: string;
  note: string | null;
  status: CustomerTestDriveRequestStatus;
  assignedSalesStaffId: string | null;
  assignedBy: string | null;
  assignedAt: string | null;
  handledBy: string | null;
  handledAt: string | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  appointmentId: string | null;
  appointmentStatus: TestDriveStatus | null;
  appointmentDate: string | null;
  appointmentVin: string | null;
  appointmentSalesStaffId: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SalesTestDriveRequestListFilters {
  page?: number;
  pageSize?: number;
  status?: CustomerTestDriveRequestStatus | '';
  assignedSalesStaffId?: string;
  unassignedOnly?: boolean;
}

export interface AssignCustomerTestDriveRequest {
  salesStaffId: string;
}

export type ConfirmCustomerTestDriveRequest =
  | {
      existingAppointmentId: string;
    }
  | {
      leadId: string;
      vin: string;
      appointmentDate: string;
      licenseImageUrl: string;
    };

export interface RejectCustomerTestDriveRequest {
  reason: string;
}
