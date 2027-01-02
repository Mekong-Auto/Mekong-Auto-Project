// src/types/database.ts
// Bộ kiểu dữ liệu TypeScript chuẩn hóa theo CSDL 3NF của Mekong Auto 3S

// ==========================================
// 1. PHÂN HỆ TÀI KHOẢN & PHÂN QUYỀN (mekong_identity)
// ==========================================
export type MobileRoleCode = 
  | 'CAR_SALES_STAFF'   // Tư vấn bán xe
  | 'SERVICE_ADVISOR'   // Cố vấn dịch vụ
  | 'TECHNICIAN';       // Kỹ thuật viên xưởng

export interface UserProfile {
  user_id: string;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  user_type: 'CUSTOMER' | 'INTERNAL';
  role_code: MobileRoleCode;
  is_active: boolean;
}

// ==========================================
// 2. PHÂN HỆ XƯỞNG DỊCH VỤ (mekong_workshop & mekong_finance)
// Dành cho: SERVICE_ADVISOR & TECHNICIAN
// ==========================================
export interface CustomerVehicle {
  vin: string; // 17 ký tự
  license_plate: string;
  customer_id?: string;
  customer_name?: string; // Trường hiển thị kèm theo từ bảng customers
  customer_phone?: string;
  brand: string;
  model: string;
  production_year: number;
  current_mileage: number;
  color?: string;      // Màu sơn thực tế từ DB
  image_url?: string;  // URL ảnh xe từ Backend (nếu có)
  imageUrl?: string;   // Tương thích chuẩn camelCase từ @mekong/types
}

export type JobCardStatus =
  | 'DRAFT'
  | 'INTAKE'
  | 'INSPECTING'
  | 'QUOTED'
  | 'CUSTOMER_APPROVED'
  | 'IN_PROGRESS'
  | 'WAITING_PARTS'
  | 'QC_PENDING'
  | 'QC_PASSED'
  | 'INSPECTION_COMPLETED'
  | 'PAYMENT_PENDING'
  | 'COMPLETED'
  | 'CLOSED'
  | 'CANCELLED';

export interface JobCard {
  job_card_id: string;
  job_card_number: string; // VD: JC-2026-1024
  vin: string;
  customer_id: string;
  service_advisor_id: string;
  foreman_id?: string;
  intake_odometer: number; // Số km lúc vào xưởng
  fuel_level: string;      // Mức nhiên liệu (VD: '1/4', '1/2', '3/4', 'Full')
  intake_images: string[]; // Mảng URI ảnh chụp trầy xước/hiện trạng xe
  initial_symptoms: string;// Yêu cầu/triệu chứng khách mô tả
  status: JobCardStatus;
  start_time?: string | null;
  end_time?: string | null;
  created_at: string;
}

export type JobTaskStatus = 
  | 'PENDING' 
  | 'DISPATCHED' 
  | 'IN_PROGRESS' 
  | 'PAUSED' 
  | 'FINISHED'
  | 'CANCELLED';

export type JobTaskApprovalStatus =
  | 'NOT_REQUIRED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED';

export type RecallRemedyType =
  | 'REPLACE_ALL'
  | 'INSPECT_AND_REPLACE'
  | 'SOFTWARE_UPDATE'
  | 'INSPECT_ONLY';

export type RecallCompletionStatus =
  | 'NOT_STARTED'
  | 'COMPLETED'
  | 'CUSTOMER_DECLINED';

export interface JobTask {
  task_id: string;
  job_card_id: string;
  job_card_number?: string;
  vin?: string;
  license_plate?: string;
  bay_id: number | null;
  bay_number?: string; // VD: BAY-01 -> BAY-25
  technician_id: string | null;
  task_name: string;
  task_type?: string;
  approval_status?: JobTaskApprovalStatus;
  notes?: string | null;
  standard_labor_hours: number;
  hourly_rate: number;
  status: JobTaskStatus;
  started_at?: string | null;
  finished_at?: string | null;
}

export interface RecallAlert {
  campaign_id: number;
  campaign_code: string;
  title: string;
  description: string;
  vin: string;
  is_serviced: boolean;
  remedy_type?: RecallRemedyType;
  completion_status?: RecallCompletionStatus;
  labor_hours?: number;
}

// ==========================================
// 3. PHÂN HỆ KINH DOANH & KHO XE (mekong_sales & mekong_vehicle)
// Dành cho: CAR_SALES_STAFF
// ==========================================
export type LeadStatus = 'NEW' | 'CONTACTED' | 'TEST_DRIVEN' | 'NEGOTIATING' | 'WON' | 'LOST';
export type AIClassification = 'HOT' | 'WARM' | 'COLD';

export type AiScoringStatus =
  | 'SCORED'
  | 'DISABLED'
  | 'INSUFFICIENT_DATA'
  | 'UNSUPPORTED_INPUT'
  | 'UNAVAILABLE'
  | 'INVALID_RESPONSE'
  | 'NOT_SCORED';

export interface Lead {
  lead_id: string;
  lead_code?: string;
  customer_id?: string | null;
  customer_name: string; // Hiển thị trên danh sách Lead
  customer_phone: string;
  contact_email?: string | null;
  contact_address?: string | null;
  is_converted_customer?: boolean;
  assigned_sales_staff_id: string;
  source: 'WEB_PORTAL' | 'SHOWROOM_DIRECT' | 'HOTLINE' | 'FACEBOOK' | 'EVENT'
    | 'SHOWROOM' | 'WEBSITE' | 'PHONE' | 'REFERRAL' | 'OTHER';
  interested_model_id: number;
  interested_model_name?: string;
  lead_status: LeadStatus;
  ai_score: number | null; // 0.00 -> 100.00 (chỉ có giá trị khi đã chấm AI hợp lệ)
  ai_classification: AIClassification | null;
  ai_scoring_status?: AiScoringStatus | string | null;
  ai_model_version?: string | null;
  ai_scored_at?: string | null;
  last_contact_date?: string | null;
  next_follow_up_date?: string | null;
}

export type VehicleInventoryStatus =
  | 'INCOMING'
  | 'IN_WAREHOUSE'
  | 'DISPLAY'
  | 'TEST_DRIVE'
  | 'HOLD'
  | 'SOLD'
  | 'DELIVERED';

export type VehicleSalesStatus =
  | 'DELIVERED'
  | 'SOLD'
  | 'CONTRACTED'
  | 'HELD'
  | 'NO_ACTIVE_SALE'
  | 'UNKNOWN';

export interface VehicleInventoryItem {
  vin: string;
  model_id?: number;
  variant_id: number;
  model_name?: string;
  variant_name?: string;
  listed_price?: number;
  engine_number?: string;
  color: string;
  status: VehicleInventoryStatus;
  sales_status?: VehicleSalesStatus;
  location: string;
  pdi_status: 'PENDING' | 'PASSED' | 'FAILED';
  has_active_reservation?: boolean;
  has_contract?: boolean;
  can_reserve_stock_hold?: boolean;
  can_reserve_pre_order?: boolean;
  image_url?: string;  // URL ảnh xe từ Backend (nếu có)
  imageUrl?: string;   // Tương thích chuẩn camelCase từ @mekong/types 
}

export interface TestDriveAppointment {
  appointment_id: string;
  lead_id: string;
  customer_id?: string | null;
  vehicle_inventory_id: string; // Số VIN xe lái thử
  sales_staff_id: string;
  appointment_date: string;
  license_image_url: string; // Ảnh chụp bằng lái xe bằng Camera
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  feedback_notes?: string | null;
}

export interface SalesQuotation {
  quotation_id?: string;
  quotation_code?: string;
  promotion_id?: string;
  promotion_code?: string;
  lead_id: string;
  variant_id: number;
  sales_staff_id: string;
  base_price: number;
  discount_amount: number;
  accessories_amount?: number;
  registration_fee_estimated: number;
  insurance_estimated: number;
  total_amount: number;
  requires_manager_approval: boolean;
  approval_status: 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED';
  revision_note?: string | null;
  rejection_reason?: string | null;
}

export interface VinReservation {
  reservation_id: string;
  vin: string;
  lead_id: string;
  quotation_id?: string;
  sales_staff_id: string;
  hold_type: 'PRE_ORDER_INCOMING' | 'STOCK_HOLD';
  status: 'PENDING_DEPOSIT' | 'LOCKED' | 'EXPIRED' | 'CANCELLED' | 'CONVERTED_CONTRACT';
  expires_at: string;
  created_at?: string | null;
  release_reason?: string | null;
  note?: string | null;
}
