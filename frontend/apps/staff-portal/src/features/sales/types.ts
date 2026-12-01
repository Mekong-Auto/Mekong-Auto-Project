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
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
  } | null;
  assignedSalesStaffId: string | null;
  interestedModelId: number | null;
  source: LeadSource;
  status: LeadStatus;
  score: number | string | null;
  temperature: LeadTemperature;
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
  status: LeadStatus | '';
  source: LeadSource | '';
  priority: LeadPriority | '';
  overdue: boolean;
  sort: LeadSort;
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
  occurredAt: string;
  nextActionAt?: string;
}

export type PreferredContactMethod = 'PHONE' | 'EMAIL' | 'SMS' | 'OTHER';
export type CustomerSort = 'createdAt,desc' | 'createdAt,asc' | 'fullName,asc' | 'fullName,desc';

export interface CustomerResponse {
  id: string;
  userId: string | null;
  identityNumber: string | null;
  fullName: string;
  phone: string;
  email: string | null;
  address: string | null;
  preferredContactMethod: PreferredContactMethod | null;
  consentMarketing: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CustomerListFilters {
  page: number;
  pageSize: number;
  q: string;
  sort: CustomerSort;
}
