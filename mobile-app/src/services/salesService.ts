// src/services/salesService.ts
import {
  Lead,
  VehicleInventoryItem,
  TestDriveAppointment,
  SalesQuotation,
  VinReservation,
} from '../types/database';
import {
  ApiRequestError,
  axiosClient,
  resolveServiceUrl,
  USE_MOCK_API,
} from './axiosClient';
import { parseSalesAppointment } from '../utils/salesAppointment';
import { readDemoSalesRecords, saveDemoSalesRecord } from './salesDemoHistory';
import { Platform } from 'react-native';

type SalesResponse<T> = { data: T };

export type SalesCustomer = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
};

export type SalesCustomerSort = 'createdAt,desc' | 'fullName,asc';

type SalesCustomerPage = {
  customers: SalesCustomer[];
  total: number;
  totalPages: number;
};

const CUSTOMER_PAGE_SIZE = 20;

function mapCustomer(customer?: SalesCustomer): SalesCustomer {
  if (
    typeof customer?.id !== 'string' || !customer.id ||
    typeof customer.fullName !== 'string' || !customer.fullName.trim() ||
    typeof customer.phone !== 'string'
  ) {
    throw new Error('Sales trả về hồ sơ khách hàng không hợp lệ.');
  }
  return {
    id: customer.id,
    fullName: customer.fullName,
    phone: customer.phone,
    email: typeof customer.email === 'string' ? customer.email : null,
  };
}

type LeadResponse = {
  id: string;
  leadCode?: string | null;
  customerId?: string | null;
  customer?: { id: string; fullName: string | null; phone: string | null } | null;
  contactFullName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  contactAddress?: string | null;
  assignedSalesStaffId?: string | null;
  source: Lead['source'];
  interestedModelId?: number | null;
  status: Lead['lead_status'];
  score?: number | null;
  temperature?: Lead['ai_classification'];
  aiScoringStatus?: string | null;
  aiModelVersion?: string | null;
  aiScoredAt?: string | null;
  lastContactDate?: string | null;
  nextFollowUpDate?: string | null;
};

type TestDriveResponse = {
  id: string;
  leadId: string;
  customerId?: string | null;
  vin: string;
  salesStaffId: string;
  appointmentDate: string;
  licenseImageUrl: string;
  customer?: { fullName: string | null } | null;
  status: TestDriveAppointment['status'];
  feedbackNotes?: string | null;
  modelId?: number | null;
  modelName?: string | null;
  variantId?: number | null;
  variantName?: string | null;
};

// Danh mục 8 dòng xe Toyota chuẩn theo 02_vehicle.sql (1–8).
export const SALES_VEHICLE_MODELS: Record<number, string> = {
  1: 'Toyota Corolla Cross',
  2: 'Toyota Corolla Altis',
  3: 'Toyota Hilux',
  4: 'Toyota Camry',
  5: 'Toyota Vios',
  6: 'Toyota Fortuner',
  7: 'Toyota Innova Cross',
  8: 'Toyota Veloz Cross',
};

export function resolveInterestedModelName(modelId?: number | null): string | undefined {
  if (!modelId) return undefined;
  return Object.hasOwn(SALES_VEHICLE_MODELS, modelId)
    ? SALES_VEHICLE_MODELS[modelId]
    : `Mẫu xe #${modelId}`;
}

export function formatVehicleDisplayName(
  modelName?: string | null,
  variantName?: string | null,
): string {
  const model = modelName?.trim() ?? '';
  const variant = variantName?.trim() ?? '';
  if (!model) return variant;
  if (!variant) return model;

  const lowerModel = model.toLowerCase();
  const lowerVariant = variant.toLowerCase();
  if (lowerVariant === lowerModel) return model;
  if (
    lowerVariant.startsWith(`${lowerModel} `) ||
    lowerVariant.startsWith(`${lowerModel}-`) ||
    lowerVariant.startsWith(`${lowerModel}·`)
  ) {
    const rest = variant.slice(model.length).replace(/^[\s\-·•]+/, '').trim();
    return rest ? `${model} · ${rest}` : model;
  }

  const shortModel = model.replace(/^Toyota\s+/i, '').trim();
  const lowerShort = shortModel.toLowerCase();
  if (
    shortModel &&
    lowerShort !== lowerModel &&
    (lowerVariant === lowerShort ||
      lowerVariant.startsWith(`${lowerShort} `) ||
      lowerVariant.startsWith(`${lowerShort}-`) ||
      lowerVariant.startsWith(`${lowerShort}·`))
  ) {
    const rest = variant.slice(shortModel.length).replace(/^[\s\-·•]+/, '').trim();
    return rest ? `${model} · ${rest}` : model;
  }

  return `${model} · ${variant}`;
}

export type SalesCatalogModel = {
  id: number;
  modelCode: string;
  modelName: string;
  segment: string;
  manufacturer: string;
};

export type SalesCatalogVariant = {
  variant_id: number;
  model_id: number;
  model_name: string;
  variant_name: string;
  listed_price: number;
  color?: string;
};

type CatalogModelResponse = {
  id?: unknown;
  modelCode?: unknown;
  modelName?: unknown;
  segment?: unknown;
  manufacturer?: unknown;
};

type CatalogVariantResponse = {
  id?: unknown;
  modelId?: unknown;
  name?: unknown;
  price?: unknown;
};

function extractColorFromVariantName(name: string): string | undefined {
  const parts = name.split(/\s+-\s+/);
  if (parts.length < 2) return undefined;
  const candidate = parts[parts.length - 1].trim();
  return candidate || undefined;
}

type QuotationResponse = {
  id: string;
  quotationCode: string;
  promotionId?: string | null;
  promotionCodeSnapshot?: string | null;
  leadId: string;
  variantId: number;
  salesStaffId: string;
  basePrice: number;
  discountAmount: number;
  accessoriesAmount: number;
  registrationFeeEstimated: number;
  insuranceEstimated: number;
  totalAmount: number;
  requiresManagerApproval: boolean;
  approvalStatus: SalesQuotation['approval_status'];
  createdAt: string;
  validUntil?: string | null;
  revisionNote?: string | null;
  rejectionReason?: string | null;
};

export type QuotationPatchDraft = {
  variant_id?: number;
  base_price?: number;
  discount_amount?: number;
  accessories_amount?: number;
  registration_fee_estimated?: number;
  insurance_estimated?: number;
  valid_until?: string | null;
};

export type SalesPromotionTerms = {
  applicableVariants: number[];
  applicableModels: string[];
  maxDiscount: number | null;
};

export type SalesPromotion = {
  id: string;
  promotionCode: string;
  promotionName: string;
  discountType: 'AMOUNT' | 'PERCENT';
  discountValue: number;
  terms?: SalesPromotionTerms;
};

type PromotionApiItem = {
  id?: unknown;
  promotionCode?: unknown;
  promotionName?: unknown;
  discountType?: unknown;
  discountValue?: unknown;
  terms?: unknown;
};

function parsePromotionTerms(raw: unknown): SalesPromotionTerms | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const rawVariants = Array.isArray(obj.applicable_variants)
    ? obj.applicable_variants
    : Array.isArray(obj.applicableVariants)
      ? obj.applicableVariants
      : [];
  const applicableVariants = rawVariants
    .map((entry) => (typeof entry === 'number' ? entry : Number(entry)))
    .filter((n): n is number => Number.isInteger(n) && n > 0);
  const rawModels = Array.isArray(obj.applicable_models)
    ? obj.applicable_models
    : Array.isArray(obj.applicableModels)
      ? obj.applicableModels
      : [];
  const applicableModels = rawModels
    .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    .map((entry) => entry.trim().toUpperCase());
  const rawMax = obj.max_discount ?? obj.maxDiscount;
  const parsedMax =
    typeof rawMax === 'number' && Number.isFinite(rawMax) && rawMax >= 0
      ? Math.round(rawMax)
      : typeof rawMax === 'string' && rawMax.trim() && Number.isFinite(Number(rawMax)) && Number(rawMax) >= 0
        ? Math.round(Number(rawMax))
        : null;
  if (applicableVariants.length === 0 && applicableModels.length === 0 && parsedMax === null) {
    return undefined;
  }
  return {
    applicableVariants,
    applicableModels,
    maxDiscount: parsedMax,
  };
}

export function isPromotionApplicableToVariant(
  promo: SalesPromotion,
  variantId: number,
): boolean {
  const variants = promo.terms?.applicableVariants;
  if (!variants || variants.length === 0) return true;
  return variants.includes(variantId);
}

type InventoryApiItem = {
  vin?: unknown;
  modelId?: unknown;
  model_id?: unknown;
  modelName?: unknown;
  model_name?: unknown;
  variantId?: unknown;
  variant_id?: unknown;
  variantName?: unknown;
  variant_name?: unknown;
  listedPrice?: unknown;
  listed_price?: unknown;
  engineNumber?: unknown;
  engine_number?: unknown;
  color?: unknown;
  status?: unknown;
  salesStatus?: unknown;
  sales_status?: unknown;
  pdiStatus?: unknown;
  pdi_status?: unknown;
  location?: unknown;
  hasActiveReservation?: unknown;
  hasContract?: unknown;
  canReserveStockHold?: unknown;
  canReservePreOrder?: unknown;
  imageUrl?: unknown;
  image_url?: unknown;
  variant?: {
    variant_name?: unknown;
    listed_price?: unknown;
    model?: { model_name?: unknown };
  };
};

const VALID_INVENTORY_STATUSES = new Set<VehicleInventoryItem['status']>([
  'INCOMING',
  'IN_WAREHOUSE',
  'DISPLAY',
  'TEST_DRIVE',
  'HOLD',
  'SOLD',
  'DELIVERED',
]);

const VALID_PDI_STATUSES = new Set<VehicleInventoryItem['pdi_status']>([
  'PENDING',
  'PASSED',
  'FAILED',
]);

const VALID_VEHICLE_SALES_STATUSES = new Set<NonNullable<VehicleInventoryItem['sales_status']>>([
  'DELIVERED',
  'SOLD',
  'CONTRACTED',
  'HELD',
  'NO_ACTIVE_SALE',
  'UNKNOWN',
]);

function cleanNonEmptyText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function positiveIntOrUndefined(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;
}

function nonNegativeNumberOrUndefined(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.round(value);
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    const parsed = Number(value);
    if (parsed >= 0) return Math.round(parsed);
  }
  return undefined;
}

function readApiErrorInfo(error: unknown): { status: number; code?: string } {
  if (!error || typeof error !== 'object') return { status: 0 };
  const record = error as { status?: unknown; code?: unknown; response?: { status?: unknown; data?: { code?: unknown } } };
  const status = typeof record.status === 'number'
    ? record.status
    : typeof record.response?.status === 'number'
      ? record.response.status
      : 0;
  const code = typeof record.code === 'string' && record.code.trim()
    ? record.code.trim()
    : typeof record.response?.data?.code === 'string' && record.response.data.code.trim()
      ? record.response.data.code.trim()
      : undefined;
  return { status, code };
}

function isInventoryFallbackError(error: unknown): boolean {
  const { status } = readApiErrorInfo(error);
  return status === 404 || status === 503;
}

function mapVehicleInventoryResponse(payload: unknown): VehicleInventoryItem[] {
  const rows = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
      ? (payload as { data: unknown[] }).data
      : null;
  if (!rows) {
    throw new Error('Kho xe trả về danh sách VIN không hợp lệ.');
  }
  return rows.map((entry) => {
    const raw = (entry ?? {}) as InventoryApiItem;
    const vin = cleanNonEmptyText(raw.vin)?.toUpperCase();
    const variantId = positiveIntOrUndefined(raw.variantId ?? raw.variant_id);
    const rawStatus = cleanNonEmptyText(raw.status)?.toUpperCase();
    if (!vin || !variantId || !rawStatus || !VALID_INVENTORY_STATUSES.has(rawStatus as VehicleInventoryItem['status'])) {
      throw new Error('Kho xe trả về thông tin số VIN hoặc trạng thái không hợp lệ.');
    }
    const modelId = positiveIntOrUndefined(raw.modelId ?? raw.model_id);
    const rawPdi = cleanNonEmptyText(raw.pdiStatus ?? raw.pdi_status)?.toUpperCase();
    const pdiStatus: VehicleInventoryItem['pdi_status'] =
      rawPdi && VALID_PDI_STATUSES.has(rawPdi as VehicleInventoryItem['pdi_status'])
        ? (rawPdi as VehicleInventoryItem['pdi_status'])
        : 'PENDING';
    const imageUrl = cleanNonEmptyText(raw.imageUrl ?? raw.image_url);
    const rawSalesStatus = cleanNonEmptyText(raw.salesStatus ?? raw.sales_status)?.toUpperCase();
    const salesStatus =
      rawSalesStatus &&
      VALID_VEHICLE_SALES_STATUSES.has(rawSalesStatus as NonNullable<VehicleInventoryItem['sales_status']>)
        ? (rawSalesStatus as NonNullable<VehicleInventoryItem['sales_status']>)
        : undefined;
    const derivedHasReservation =
      typeof raw.hasActiveReservation === 'boolean'
        ? raw.hasActiveReservation
        : salesStatus === 'HELD'
          ? true
          : undefined;
    const derivedHasContract =
      typeof raw.hasContract === 'boolean'
        ? raw.hasContract
        : salesStatus === 'CONTRACTED' || salesStatus === 'SOLD' || salesStatus === 'DELIVERED'
          ? true
          : undefined;
    return {
      vin,
      ...(modelId !== undefined ? { model_id: modelId } : {}),
      variant_id: variantId,
      model_name:
        cleanNonEmptyText(raw.modelName) ??
        cleanNonEmptyText(raw.model_name) ??
        cleanNonEmptyText(raw.variant?.model?.model_name) ??
        resolveInterestedModelName(modelId) ??
        'Mekong Motors',
      variant_name:
        cleanNonEmptyText(raw.variantName) ??
        cleanNonEmptyText(raw.variant_name) ??
        cleanNonEmptyText(raw.variant?.variant_name) ??
        `Phiên bản #${variantId}`,
      listed_price:
        nonNegativeNumberOrUndefined(raw.listedPrice ?? raw.listed_price ?? raw.variant?.listed_price) ?? 0,
      engine_number: cleanNonEmptyText(raw.engineNumber) ?? cleanNonEmptyText(raw.engine_number) ?? '',
      color: cleanNonEmptyText(raw.color) ?? 'Tiêu chuẩn',
      status: rawStatus as VehicleInventoryItem['status'],
      ...(salesStatus ? { sales_status: salesStatus } : {}),
      location: cleanNonEmptyText(raw.location) ?? 'Kho đại lý',
      pdi_status: pdiStatus,
      ...(derivedHasReservation !== undefined ? { has_active_reservation: derivedHasReservation } : {}),
      ...(derivedHasContract !== undefined ? { has_contract: derivedHasContract } : {}),
      ...(typeof raw.canReserveStockHold === 'boolean' ? { can_reserve_stock_hold: raw.canReserveStockHold } : {}),
      ...(typeof raw.canReservePreOrder === 'boolean' ? { can_reserve_pre_order: raw.canReservePreOrder } : {}),
      ...(imageUrl ? { image_url: imageUrl, imageUrl } : {}),
    };
  });
}

type VinReservationResponse = {
  id: string;
  vin: string;
  leadId: string;
  quotationId?: string;
  salesStaffId: string;
  holdType: VinReservation['hold_type'];
  status: VinReservation['status'];
  expiresAt: string;
  createdAt?: string | null;
  releaseReason?: string | null;
  note?: string | null;
};

const VALID_RESERVATION_STATUSES: readonly VinReservation['status'][] = [
  'PENDING_DEPOSIT',
  'LOCKED',
  'EXPIRED',
  'CANCELLED',
  'CONVERTED_CONTRACT',
];

function mapVinReservation(raw: VinReservationResponse): VinReservation {
  if (
    !raw ||
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.vin !== 'string' ||
    !raw.vin.trim() ||
    typeof raw.leadId !== 'string' ||
    !VALID_RESERVATION_STATUSES.includes(raw.status) ||
    (raw.holdType !== 'STOCK_HOLD' && raw.holdType !== 'PRE_ORDER_INCOMING') ||
    typeof raw.expiresAt !== 'string'
  ) {
    throw new Error('Sales trả về thông tin phiếu giữ VIN không hợp lệ.');
  }
  return {
    reservation_id: raw.id,
    vin: raw.vin,
    lead_id: raw.leadId,
    ...(typeof raw.quotationId === 'string' && raw.quotationId ? { quotation_id: raw.quotationId } : {}),
    sales_staff_id: typeof raw.salesStaffId === 'string' ? raw.salesStaffId : '',
    hold_type: raw.holdType,
    status: raw.status,
    expires_at: raw.expiresAt,
    created_at: typeof raw.createdAt === 'string' ? raw.createdAt : null,
    release_reason: typeof raw.releaseReason === 'string' ? raw.releaseReason : null,
    note: typeof raw.note === 'string' ? raw.note : null,
  };
}

export type SalesQuotationRecord = SalesQuotation & {
  quotation_id: string;
  created_at: string;
  valid_until?: string | null;
};

export type CreateLeadDraft = {
  customerId?: string;
  contactFullName: string;
  contactPhone: string;
  contactEmail?: string;
  contactAddress?: string;
  interestedModelId: number;
  source: Lead['source'];
  budgetMin?: number;
  budgetMax?: number;
};

export type CustomerTestDriveRequestStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';

export type SalesTestDriveRequestRecord = {
  id: string;
  requestCode: string;
  customerUserId: string;
  customerId: string | null;
  contactFullName: string;
  contactPhone: string;
  contactEmail: string | null;
  modelCode: string;
  trimId: string | null;
  trimName: string | null;
  preferredStartAt: string;
  preferredEndAt: string;
  location: string;
  note: string | null;
  status: CustomerTestDriveRequestStatus;
  assignedSalesStaffId: string | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  appointmentId: string | null;
  appointmentStatus: TestDriveAppointment['status'] | null;
  appointmentDate: string | null;
  appointmentVin: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

type CustomerTestDriveRequestApiItem = {
  id?: unknown;
  requestCode?: unknown;
  customerUserId?: unknown;
  customerId?: unknown;
  contactFullName?: unknown;
  contactPhone?: unknown;
  contactEmail?: unknown;
  modelCode?: unknown;
  trimId?: unknown;
  trimName?: unknown;
  preferredStartAt?: unknown;
  preferredEndAt?: unknown;
  location?: unknown;
  note?: unknown;
  status?: unknown;
  assignedSalesStaffId?: unknown;
  rejectionReason?: unknown;
  cancellationReason?: unknown;
  appointmentId?: unknown;
  appointmentStatus?: unknown;
  appointmentDate?: unknown;
  appointmentVin?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

export type ConfirmSalesTestDriveRequestInput =
  | { mode: 'EXISTING'; existingAppointmentId: string }
  | {
      mode: 'NEW';
      leadId: string;
      vin: string;
      appointmentDate: string;
      photo: SalesLicenseAttachment;
      uploadedUrl?: string;
      rememberUpload?: (url: string) => void;
    };

const VALID_TEST_DRIVE_REQUEST_STATUSES = new Set<CustomerTestDriveRequestStatus>([
  'PENDING',
  'CONFIRMED',
  'REJECTED',
  'CANCELLED',
]);

const SALES_DOMAIN_ERROR_MESSAGES: Record<string, string> = {
  // Yêu cầu lái thử trực tuyến & lịch lái thử
  REQUEST_ALREADY_CONFIRMED:
    'Yêu cầu lái thử này đã được xác nhận trước đó. Hãy tải lại danh sách.',
  APPOINTMENT_ALREADY_LINKED:
    'Lịch lái thử này đã được liên kết với một yêu cầu khác. Hãy chọn lịch khác.',
  TEST_DRIVE_CONFLICT:
    'Khung giờ hoặc xe lái thử đã có lịch trùng. Hãy chọn giờ hoặc xe khác.',
  TEST_DRIVE_SLOT_CONFLICT:
    'Khung giờ hoặc xe lái thử đã có lịch trùng. Hãy chọn giờ hoặc xe khác.',
  TEST_DRIVE_CONCURRENT_CHANGE:
    'Lịch lái thử vừa được cập nhật đồng thời. Hãy tải lại và thử lại.',
  VEHICLE_NOT_AVAILABLE_FOR_TEST_DRIVE:
    'Xe này không ở trạng thái sẵn sàng lái thử hoặc chưa đạt PDI.',
  VIN_UNAVAILABLE: 'Xe lái thử không sẵn sàng trong khung giờ đã chọn.',
  APPOINTMENT_IN_PAST: 'Thời gian hẹn lái thử phải ở trong tương lai.',
  PREFERRED_TIME_IN_PAST: 'Khung giờ mong muốn đã ở trong quá khứ.',
  TEST_DRIVE_ALREADY_STARTED:
    'Lịch lái thử đã đến hoặc qua giờ hẹn nên không thể thay đổi.',
  TEST_DRIVE_NOT_EDITABLE:
    'Chỉ có thể chỉnh sửa lịch lái thử đang ở trạng thái Đã đặt lịch.',
  TEST_DRIVE_STATUS_TRANSITION_INVALID:
    'Không thể chuyển lịch lái thử sang trạng thái này.',
  TEST_DRIVE_FEEDBACK_NOT_ALLOWED:
    'Chỉ có thể ghi phản hồi cho lịch lái thử đã hoàn thành.',
  LEAD_NOT_ELIGIBLE_FOR_TEST_DRIVE:
    'Khách hàng đã ký hợp đồng hoặc tạm dừng nên không thể đặt lịch lái thử.',
  TEST_DRIVE_NOT_FOUND: 'Không tìm thấy lịch lái thử phù hợp.',
  TEST_DRIVE_LOCK_TIMEOUT:
    'Hệ thống lái thử đang bận xử lý đồng thời. Vui lòng thử lại sau vài giây.',
  TEST_DRIVE_LICENSE_IMAGE_EMPTY:
    'Tệp ảnh giấy phép lái xe bị rỗng. Vui lòng chọn lại ảnh.',
  TEST_DRIVE_LICENSE_IMAGE_TOO_LARGE:
    'Ảnh giấy phép lái xe vượt quá giới hạn 5 MB. Hãy chọn ảnh nhẹ hơn.',
  TEST_DRIVE_LICENSE_IMAGE_UNSUPPORTED_MEDIA_TYPE:
    'Định dạng ảnh không được hỗ trợ. Vui lòng dùng ảnh JPEG hoặc PNG.',
  TEST_DRIVE_LICENSE_IMAGE_DIMENSIONS_EXCEEDED:
    'Độ phân giải ảnh bằng lái quá lớn. Vui lòng chọn ảnh có kích thước nhỏ hơn.',
  TEST_DRIVE_LICENSE_IMAGE_INVALID:
    'Tệp ảnh giấy phép lái xe bị lỗi hoặc không hợp lệ.',
  TEST_DRIVE_LICENSE_IMAGE_LEAD_MISMATCH:
    'Ảnh bằng lái không khớp với Lead đang chọn. Hãy tải lại ảnh mới.',
  TEST_DRIVE_LICENSE_IMAGE_NOT_FOUND:
    'Không tìm thấy ảnh giấy phép lái xe trên máy chủ.',
  TEST_DRIVE_LICENSE_IMAGE_EXTERNAL_URL_UNSUPPORTED:
    'Ảnh bằng lái phải được tải lên kho lưu trữ nội bộ của Sales.',
  REQUEST_NOT_CONFIRMABLE: 'Chỉ có thể xác nhận yêu cầu đang ở trạng thái Chờ xử lý.',
  REQUEST_NOT_REJECTABLE: 'Chỉ có thể từ chối yêu cầu đang ở trạng thái Chờ xử lý.',
  REJECTION_REASON_REQUIRED: 'Vui lòng nhập lý do từ chối.',
  CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND:
    'Không tìm thấy yêu cầu lái thử hoặc yêu cầu chưa được phân công cho bạn.',
  APPOINTMENT_NOT_LINKABLE: 'Lịch lái thử được chọn không còn ở trạng thái Đã đặt lịch.',
  CUSTOMER_LINK_REQUIRED:
    'Lead hoặc lịch đã chọn chưa gắn với tài khoản khách hàng trực tuyến. Hãy tạo Lead từ danh bạ Khách hàng hoặc chọn đúng Lead của khách này.',
  CUSTOMER_MISMATCH:
    'Lead hoặc lịch đã chọn không khớp với tài khoản khách hàng đã gửi yêu cầu.',

  // Báo giá & khuyến mãi
  QUOTATION_NOT_FOUND: 'Không tìm thấy phiếu báo giá thuộc quyền phụ trách của bạn.',
  QUOTATION_NOT_EDITABLE:
    'Báo giá không còn ở trạng thái Bản nháp nên không thể chỉnh sửa.',
  QUOTATION_PROMOTION_LOCKED:
    'Báo giá đang áp dụng khuyến mãi. Hãy gỡ khuyến mãi trước khi đổi xe, giá gốc hoặc chiết khấu.',
  QUOTATION_EXPIRED:
    'Báo giá đã hết hiệu lực. Hãy cập nhật hạn hiệu lực hoặc tạo báo giá mới.',
  VALID_UNTIL_IN_PAST: 'Hạn hiệu lực báo giá phải lớn hơn thời điểm hiện tại.',
  QUOTATION_AMOUNT_OUT_OF_RANGE: 'Số tiền báo giá vượt quá giới hạn cho phép.',
  DISCOUNT_EXCEEDS_BASE_PRICE: 'Chiết khấu không được vượt quá giá niêm yết.',
  MANUAL_DISCOUNT_PRESENT:
    'Báo giá đang có chiết khấu nhập tay. Hãy đưa chiết khấu về 0 đ trước khi áp dụng khuyến mãi.',
  LEAD_NOT_ELIGIBLE_FOR_QUOTATION:
    'Khách hàng đã ký hợp đồng hoặc tạm dừng nên không thể lập hoặc gửi báo giá.',
  QUOTATION_NOT_APPROVED: 'Báo giá chưa được phê duyệt để thực hiện thao tác này.',
  QUOTATION_SELF_APPROVAL_NOT_ALLOWED:
    'Người lập báo giá không thể tự phê duyệt phiếu của chính mình.',
  PROMOTION_NOT_FOUND: 'Không tìm thấy chương trình khuyến mãi này.',
  PROMOTION_NOT_ACTIVE:
    'Chương trình khuyến mãi chưa có hiệu lực hoặc đã ngừng áp dụng.',
  PROMOTION_EXPIRED: 'Chương trình khuyến mãi đã hết hạn áp dụng.',
  PROMOTION_NOT_APPLICABLE:
    'Chương trình khuyến mãi này không áp dụng cho phiên bản xe trên báo giá.',
  PROMOTION_SNAPSHOT_MISMATCH:
    'Điều kiện khuyến mãi vừa thay đổi. Hãy gỡ và áp dụng lại khuyến mãi trước khi gửi duyệt.',
  PROMOTION_TERMS_INVALID:
    'Cấu hình điều kiện khuyến mãi trên máy chủ chưa hợp lệ.',
  PROMOTION_CONCURRENT_MODIFICATION:
    'Báo giá vừa được cập nhật đồng thời. Vui lòng thử lại.',

  // Lead, giữ VIN & dịch vụ liên quan
  LEAD_NOT_FOUND: 'Không tìm thấy Lead phù hợp thuộc quyền phụ trách của bạn.',
  LEAD_UNASSIGNED: 'Lead này chưa được phân công nhân viên phụ trách.',
  LEAD_NOT_ELIGIBLE_FOR_RESERVATION:
    'Khách hàng đã ký hợp đồng hoặc tạm dừng nên không thể giữ VIN.',
  VIN_ALREADY_RESERVED: 'Số khung VIN này vừa được giữ cho một giao dịch khác.',
  VIN_ALREADY_CONTRACTED: 'Số khung VIN này đã gắn hợp đồng mua bán.',
  QUOTATION_ALREADY_HAS_ACTIVE_RESERVATION:
    'Báo giá này đã có phiếu giữ VIN đang hiệu lực.',
  VEHICLE_NOT_AVAILABLE_FOR_RESERVATION:
    'Xe này hiện không ở trạng thái cho phép giữ VIN.',
  VIN_VARIANT_MISMATCH:
    'Số khung VIN không khớp với phiên bản xe trên báo giá đã duyệt.',
  RESERVATION_HAS_CONTRACT:
    'Phiếu giữ VIN đã gắn hợp đồng mua bán nên không thể hủy.',
  RESERVATION_STATUS_TRANSITION_INVALID:
    'Phiếu giữ VIN không còn ở trạng thái cho phép thao tác này.',
  RESERVATION_EXPIRED: 'Phiếu giữ VIN đã hết hạn.',
  RESERVATION_NOT_FOUND:
    'Không tìm thấy phiếu giữ VIN thuộc quyền quản lý của bạn.',
  VARIANT_NOT_FOUND: 'Không tìm thấy phiên bản xe được chọn trong danh mục.',
  VEHICLE_NOT_FOUND: 'Không tìm thấy xe với số VIN đã chọn trong kho.',
  VEHICLE_SERVICE_UNAVAILABLE:
    'Dịch vụ Kho xe tạm thời gián đoạn. Vui lòng thử lại sau ít phút.',
  STORAGE_SERVICE_UNAVAILABLE:
    'Dịch vụ lưu trữ ảnh bằng lái đang tạm gián đoạn. Vui lòng thử lại sau.',
  IDENTITY_SERVICE_UNAVAILABLE:
    'Dịch vụ xác thực đang tạm gián đoạn. Vui lòng thử lại sau.',
  VIN_RESERVATION_LOCK_TIMEOUT:
    'Kho VIN đang bận xử lý đồng thời. Vui lòng thử lại sau vài giây.',
  FEATURE_REALIGNING_IN_PROGRESS:
    'Tính năng này chưa được bật trên máy chủ Sales.',
};

const GENERIC_BACKEND_ENGLISH_PATTERN =
  /request could not be completed|request failed with status code/i;

export function formatSalesError(
  error: unknown,
  fallback = 'Không thể hoàn tất yêu cầu trên Sales.',
): string {
  const { status, code } = readApiErrorInfo(error);
  if (code && Object.hasOwn(SALES_DOMAIN_ERROR_MESSAGES, code)) {
    return SALES_DOMAIN_ERROR_MESSAGES[code];
  }
  if (error instanceof ApiRequestError || status > 0) {
    if (status === 401) {
      return 'Phiên đăng nhập Sales đã hết hạn. Vui lòng đăng nhập lại.';
    }
    if (status === 403) {
      return 'Bạn không có quyền thực hiện thao tác này.';
    }
    if (status === 404) {
      return 'Không tìm thấy dữ liệu yêu cầu trên Sales.';
    }
    if (status === 409) {
      return 'Dữ liệu vừa được cập nhật hoặc bị trùng lịch. Hãy tải lại và thử lại.';
    }
    if (status === 413) {
      return 'Tệp đính kèm quá lớn so với giới hạn máy chủ.';
    }
    if (status === 415) {
      return 'Định dạng tệp đính kèm không được hỗ trợ.';
    }
    if (status === 503) {
      return 'Dịch vụ Sales tạm thời gián đoạn. Vui lòng thử lại sau.';
    }
    if (
      error instanceof Error &&
      error.message &&
      !GENERIC_BACKEND_ENGLISH_PATTERN.test(error.message)
    ) {
      return error.message;
    }
    return fallback;
  }
  return error instanceof Error &&
    error.message &&
    !GENERIC_BACKEND_ENGLISH_PATTERN.test(error.message)
    ? error.message
    : fallback;
}

export function formatTestDriveRequestError(
  error: unknown,
  fallback = 'Không thể xử lý yêu cầu lái thử.',
): string {
  const { status, code } = readApiErrorInfo(error);
  if (code === 'FEATURE_REALIGNING_IN_PROGRESS') {
    return 'Tính năng yêu cầu lái thử trực tuyến chưa được bật trên máy chủ Sales.';
  }
  if (code && Object.hasOwn(SALES_DOMAIN_ERROR_MESSAGES, code)) {
    return SALES_DOMAIN_ERROR_MESSAGES[code];
  }
  if (error instanceof ApiRequestError || status > 0) {
    if (status === 409) {
      return 'Yêu cầu đã được xử lý trước đó hoặc khung giờ/xe lái thử bị trùng.';
    }
    if (status === 403) {
      return 'Bạn không có quyền xử lý yêu cầu lái thử này.';
    }
    if (status === 404) {
      return 'Không tìm thấy dữ liệu yêu cầu lái thử trên máy chủ Sales.';
    }
    if (status === 503) {
      return 'Dịch vụ Sales đang tạm gián đoạn. Vui lòng thử lại sau.';
    }
  }
  return formatSalesError(error, fallback);
}

function mapTestDriveRequestRecord(raw?: CustomerTestDriveRequestApiItem): SalesTestDriveRequestRecord {
  const status = typeof raw?.status === 'string'
    ? (raw.status.trim().toUpperCase() as CustomerTestDriveRequestStatus)
    : undefined;
  if (
    typeof raw?.id !== 'string' || !raw.id ||
    typeof raw?.requestCode !== 'string' || !raw.requestCode.trim() ||
    typeof raw?.contactFullName !== 'string' ||
    typeof raw?.contactPhone !== 'string' ||
    typeof raw?.preferredStartAt !== 'string' ||
    typeof raw?.preferredEndAt !== 'string' ||
    !status || !VALID_TEST_DRIVE_REQUEST_STATUSES.has(status)
  ) {
    throw new Error('Sales trả về thông tin yêu cầu lái thử không hợp lệ.');
  }
  const aptStatus =
    raw.appointmentStatus === 'SCHEDULED' ||
    raw.appointmentStatus === 'COMPLETED' ||
    raw.appointmentStatus === 'CANCELLED'
      ? raw.appointmentStatus
      : null;
  return {
    id: raw.id,
    requestCode: raw.requestCode.trim(),
    customerUserId: typeof raw.customerUserId === 'string' ? raw.customerUserId : '',
    customerId: typeof raw.customerId === 'string' ? raw.customerId : null,
    contactFullName: raw.contactFullName.trim() || 'Khách hàng',
    contactPhone: raw.contactPhone.trim(),
    contactEmail: typeof raw.contactEmail === 'string' && raw.contactEmail.trim() ? raw.contactEmail.trim() : null,
    modelCode: typeof raw.modelCode === 'string' ? raw.modelCode.trim() : '',
    trimId: typeof raw.trimId === 'string' && raw.trimId.trim() ? raw.trimId.trim() : null,
    trimName: typeof raw.trimName === 'string' && raw.trimName.trim() ? raw.trimName.trim() : null,
    preferredStartAt: raw.preferredStartAt,
    preferredEndAt: raw.preferredEndAt,
    location: typeof raw.location === 'string' ? raw.location.trim() : '',
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : null,
    status,
    assignedSalesStaffId: typeof raw.assignedSalesStaffId === 'string' ? raw.assignedSalesStaffId : null,
    rejectionReason: typeof raw.rejectionReason === 'string' && raw.rejectionReason.trim() ? raw.rejectionReason.trim() : null,
    cancellationReason: typeof raw.cancellationReason === 'string' && raw.cancellationReason.trim() ? raw.cancellationReason.trim() : null,
    appointmentId: typeof raw.appointmentId === 'string' ? raw.appointmentId : null,
    appointmentStatus: aptStatus,
    appointmentDate: typeof raw.appointmentDate === 'string' ? raw.appointmentDate : null,
    appointmentVin: typeof raw.appointmentVin === 'string' ? raw.appointmentVin : null,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : null,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

export type SalesTestDriveRecord = Omit<TestDriveAppointment, 'license_image_url'> & {
  customer_name: string;
  has_license_image: boolean;
  license_image_id?: string;
  model_id?: number | null;
  model_name?: string | null;
  variant_id?: number | null;
  variant_name?: string | null;
};

export type SalesLicenseAttachment = {
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
  fileSize?: number;
  file?: File;
  width?: number;
  height?: number;
};

type TestDriveDraft = Omit<TestDriveAppointment, 'appointment_id' | 'status' | 'license_image_url'>;
type LicenseImageUpload = { imageId: string; licenseImageUrl: string; contentType: string; sizeBytes: number };
const LICENSE_ROUTE = '/sales/test-drives/license-images';
const LICENSE_MAX_BYTES = 5 * 1024 ** 2;
const uuidPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const licensePathPattern = /^\/api\/v1\/sales\/test-drives\/license-images\/([^/]+)\/([^/]+)$/;

function normalizeLicenseType(type: unknown): 'image/jpeg' | 'image/png' | undefined {
  if (typeof type !== 'string') return undefined;
  const base = type.split(';', 1)[0].trim().toLowerCase();
  if (base === 'image/jpeg' || base === 'image/jpg') return 'image/jpeg';
  if (base === 'image/png') return 'image/png';
  return undefined;
}

function managedLicenseId(value: unknown, leadId: string): string | undefined {
  if (typeof value !== 'string' || !uuidPattern.test(leadId)) return;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return;
    const [, urlLeadId, imageId] = licensePathPattern.exec(url.pathname) ?? [];
    if (urlLeadId?.toLowerCase() === leadId.toLowerCase() && imageId && uuidPattern.test(imageId)) {
      return imageId.toLowerCase();
    }
  } catch {
    // Old receipts may point to external storage rather than the managed Sales API.
  }
}

function secureLicenseEndpoint(path = LICENSE_ROUTE): string {
  const endpoint = resolveServiceUrl('sales', path);
  let url: URL | undefined;
  try {
    url = new URL(endpoint);
  } catch {
    // Invalid configuration uses the same message as an insecure connection.
  }
  if (url?.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Cần cấu hình URL Sales HTTPS để gửi hoặc mở ảnh bằng lái.');
  }
  return url.href;
}

async function fetchManagedLicenseImage(endpoint: string, signal?: AbortSignal): Promise<string> {
  const { data, headers } = await axiosClient.get<ArrayBuffer>(endpoint, {
    signal, responseType: 'arraybuffer', timeout: 30000,
    headers: { Accept: 'image/jpeg, image/png' },
  });
  const type = normalizeLicenseType(headers['content-type']);
  if (!type || !(data instanceof ArrayBuffer) ||
    data.byteLength === 0 || data.byteLength > LICENSE_MAX_BYTES) {
    throw new Error('Sales trả về dữ liệu ảnh bằng lái không hợp lệ.');
  }
  const bytes = new Uint8Array(data);
  const chunkSize = 8190; // Divisible by three for base64 without padding inside the image.
  let base64 = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    base64 += btoa(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)));
  }
  return `data:${type};base64,${base64}`;
}

function licenseForm(photo: SalesLicenseAttachment): FormData {
  const declaredType = photo.file?.type || photo.mimeType;
  const normalizedDeclared = normalizeLicenseType(declaredType);
  const name = (photo.fileName || photo.uri).split(/[?#]/, 1)[0].toLowerCase();
  const type =
    normalizedDeclared ??
    (!declaredType || declaredType.trim().toLowerCase() === 'application/octet-stream'
      ? name.endsWith('.png')
        ? 'image/png'
        : /\.jpe?g$/.test(name)
          ? 'image/jpeg'
          : undefined
      : undefined);
  if (!type) throw new Error('Chọn ảnh bằng lái định dạng JPEG hoặc PNG.');
  const size = photo.file?.size ?? photo.fileSize;
  if (size != null && (size <= 0 || size > LICENSE_MAX_BYTES)) {
    throw new Error('Ảnh bằng lái phải có dữ liệu và không vượt quá 5 MiB.');
  }
  const { width = 0, height = 0 } = photo;
  if (width > 8000 || height > 8000 || width * height > 25_000_000) {
    throw new Error('Ảnh bằng lái quá lớn. Vui lòng chọn ảnh có kích thước nhỏ hơn.');
  }
  const filename = type === 'image/png' ? 'license.png' : 'license.jpg';
  const body = new FormData();
  if (photo.file) {
    body.append('file', photo.file.type === type ? photo.file : new Blob([photo.file], { type }), filename);
  } else if (Platform.OS !== 'web' && /^(file|content):\/\//i.test(photo.uri)) {
    // React Native FormData uses the local URI to stream the selected file.
    body.append('file', { name: filename, uri: photo.uri, type } as unknown as Blob);
  } else {
    throw new Error('Không đọc được tệp ảnh. Vui lòng chọn lại ảnh bằng lái.');
  }
  return body;
}

const reservableVinPattern = /^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$/;

function requireTestDriveVin(value: string): string {
  const vin = value.trim().toUpperCase();
  if (!reservableVinPattern.test(vin)) {
    throw new Error('Chọn xe lái thử có VIN Toyota chuẩn 17 ký tự từ kho xe.');
  }
  return vin;
}
function isApprovedForHold(quote: SalesQuotationRecord): boolean {
  return quote.approval_status === 'APPROVED' &&
    (!quote.valid_until || Date.parse(quote.valid_until) > Date.now());
}

function mapQuotation(quote?: QuotationResponse): SalesQuotationRecord {
  if (!quote?.id || !Number.isFinite(quote.totalAmount) ||
    !['DRAFT', 'PENDING', 'APPROVED', 'REJECTED'].includes(quote.approvalStatus)) {
    throw new Error('Sales chưa xác nhận được mã phiếu, tổng tiền hoặc trạng thái báo giá.');
  }
  const revisionNote =
    typeof quote.revisionNote === 'string' && quote.revisionNote.trim()
      ? quote.revisionNote.trim()
      : null;
  const rejectionReason =
    typeof quote.rejectionReason === 'string' && quote.rejectionReason.trim()
      ? quote.rejectionReason.trim()
      : null;
  return {
    quotation_id: quote.id,
    quotation_code: quote.quotationCode,
    promotion_id: quote.promotionId ?? undefined,
    promotion_code: quote.promotionCodeSnapshot ?? undefined,
    lead_id: quote.leadId,
    variant_id: quote.variantId,
    sales_staff_id: quote.salesStaffId,
    base_price: quote.basePrice,
    discount_amount: quote.discountAmount,
    accessories_amount: quote.accessoriesAmount,
    registration_fee_estimated: quote.registrationFeeEstimated,
    insurance_estimated: quote.insuranceEstimated,
    total_amount: quote.totalAmount,
    requires_manager_approval: quote.requiresManagerApproval,
    approval_status: quote.approvalStatus,
    created_at: quote.createdAt,
    valid_until: quote.validUntil,
    revision_note: revisionNote,
    rejection_reason: rejectionReason,
  };
}

const isQuotationMoney = (amount: number) =>
  Number.isSafeInteger(amount) && amount >= 0 && amount < 10 ** 13;

function requireUploadedLicense(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    // Local camera URIs and missing URLs cannot be read by Sales.
  }
  throw new Error('Ảnh bằng lái cần được tải lên kho lưu trữ bảo mật trước khi đặt lịch.');
}

const LEAD_PHONE_PATTERN = /^\+?[0-9]{9,15}$/;
const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapLeadResponse(item: LeadResponse): Lead {
  const rawAiStatus = typeof item.aiScoringStatus === 'string' && item.aiScoringStatus.trim()
    ? item.aiScoringStatus.trim().toUpperCase()
    : null;
  const hasValidScore = typeof item.score === 'number' && Number.isFinite(item.score);
  // Chỉ hiển thị điểm/phân loại như kết quả AI khi backend xác nhận SCORED (hoặc tương thích payload cũ chưa có aiScoringStatus).
  const verifiedAi = rawAiStatus === null
    ? hasValidScore && Boolean(item.temperature)
    : rawAiStatus === 'SCORED' && hasValidScore && Boolean(item.temperature);
  const customerId = item.customerId ?? item.customer?.id ?? null;
  return {
    lead_id: item.id,
    lead_code: typeof item.leadCode === 'string' ? item.leadCode.trim() || undefined : undefined,
    customer_id: customerId,
    customer_name: item.customer?.fullName?.trim() || item.contactFullName?.trim() || 'Khách hàng tiềm năng',
    customer_phone: item.customer?.phone?.trim() || item.contactPhone?.trim() || '',
    contact_email: item.contactEmail?.trim() || null,
    contact_address: item.contactAddress?.trim() || null,
    is_converted_customer: Boolean(customerId),
    assigned_sales_staff_id: item.assignedSalesStaffId ?? '',
    source: item.source,
    interested_model_id: item.interestedModelId ?? 0,
    interested_model_name: resolveInterestedModelName(item.interestedModelId),
    lead_status: item.status,
    ai_score: verifiedAi ? (item.score ?? null) : null,
    ai_classification: verifiedAi ? (item.temperature ?? null) : null,
    ai_scoring_status: rawAiStatus,
    ai_model_version: verifiedAi && typeof item.aiModelVersion === 'string' ? item.aiModelVersion.trim() || null : null,
    ai_scored_at: verifiedAi ? (item.aiScoredAt ?? null) : null,
    last_contact_date: item.lastContactDate,
    next_follow_up_date: item.nextFollowUpDate,
  };
}

function mapTestDriveRecord(drive: TestDriveResponse): SalesTestDriveRecord {
  if (!drive?.id || !drive.vin || !Number.isFinite(Date.parse(drive.appointmentDate)) ||
    !['SCHEDULED', 'COMPLETED', 'CANCELLED'].includes(drive.status)) {
    throw new Error('Sales trả về lịch lái thử không hợp lệ.');
  }
  return {
    appointment_id: drive.id,
    lead_id: drive.leadId,
    customer_id: drive.customerId ?? null,
    customer_name: drive.customer?.fullName?.trim() || 'Khách hàng',
    vehicle_inventory_id: drive.vin,
    sales_staff_id: drive.salesStaffId,
    appointment_date: drive.appointmentDate,
    status: drive.status,
    feedback_notes: drive.feedbackNotes,
    has_license_image: Boolean(drive.licenseImageUrl),
    license_image_id: managedLicenseId(drive.licenseImageUrl, drive.leadId),
    model_id: typeof drive.modelId === 'number' ? drive.modelId : null,
    model_name: typeof drive.modelName === 'string' ? drive.modelName.trim() || null : null,
    variant_id: typeof drive.variantId === 'number' ? drive.variantId : null,
    variant_name: typeof drive.variantName === 'string' ? drive.variantName.trim() || null : null,
  };
}

// 1. Dữ liệu giả lập Khách tiềm năng kèm điểm AI (đồng bộ 8 dòng Toyota theo 02_vehicle.sql)
const MOCK_LEADS: Lead[] = [
  {
    lead_id: 'lead-001',
    customer_id: 'cust-sales-01',
    customer_name: 'Lê Hoàng Nam',
    customer_phone: '0903111222',
    assigned_sales_staff_id: 'sales-uuid-01',
    source: 'SHOWROOM_DIRECT',
    interested_model_id: 3,
    interested_model_name: 'Toyota Hilux',
    lead_status: 'NEGOTIATING',
    ai_score: 92.5,
    ai_classification: 'HOT',
    last_contact_date: '04/11/2026',
    next_follow_up_date: '05/11/2026',
  },
  {
    lead_id: 'lead-002',
    customer_id: 'cust-sales-02',
    customer_name: 'Phạm Minh Tuấn',
    customer_phone: '0918333444',
    assigned_sales_staff_id: 'sales-uuid-01',
    source: 'WEB_PORTAL',
    interested_model_id: 1,
    interested_model_name: 'Toyota Corolla Cross',
    lead_status: 'TEST_DRIVEN',
    ai_score: 68.0,
    ai_classification: 'WARM',
    last_contact_date: '03/11/2026',
    next_follow_up_date: '06/11/2026',
  },
  {
    lead_id: 'lead-003',
    customer_id: 'cust-sales-03',
    customer_name: 'Đỗ Thanh Hà',
    customer_phone: '0987555666',
    assigned_sales_staff_id: 'sales-uuid-01',
    source: 'EVENT',
    interested_model_id: 4,
    interested_model_name: 'Toyota Camry',
    lead_status: 'CONTACTED',
    ai_score: 34.0,
    ai_classification: 'COLD',
    last_contact_date: '01/11/2026',
    next_follow_up_date: '10/11/2026',
  },
];

// 2. Dữ liệu giả lập Kho xe theo VIN chuẩn ISO 3779 (đồng bộ 02_vehicle.sql — 32 phiên bản Toyota)
let MOCK_INVENTORY: VehicleInventoryItem[] = [
  {
    vin: 'MR0BA8CD4N0239739',
    model_id: 3,
    variant_id: 9,
    model_name: 'Toyota Hilux',
    variant_name: 'Hilux Adventure 2.8 4x4 AT (2024) - Đỏ',
    listed_price: 999000000,
    engine_number: '1GDFTV-5239739',
    color: 'Đỏ (3U5)',
    status: 'IN_WAREHOUSE',
    location: 'Kho Chính Khu A - Ô A01 (Biên Hòa)',
    pdi_status: 'PASSED',
  },
  {
    vin: 'MR0KB9CD5L5340503',
    model_id: 3,
    variant_id: 9,
    model_name: 'Toyota Hilux',
    variant_name: 'Hilux Adventure 2.8 4x4 AT (2024) - Đỏ',
    listed_price: 999000000,
    engine_number: '1GDFTV-5340503',
    color: 'Đỏ (3U5)',
    status: 'INCOMING',
    location: 'Đang vận chuyển từ cảng Laem Chabang (Dự kiến 5 ngày)',
    pdi_status: 'PENDING',
  },
  {
    vin: 'MR2KUAAG2N0056519',
    model_id: 1,
    variant_id: 1,
    model_name: 'Toyota Corolla Cross',
    variant_name: 'Corolla Cross 1.8HEV Hybrid (2026) - Trắng Ngọc Trai',
    listed_price: 873000000,
    engine_number: '2ZRFXE-8756519',
    color: 'Trắng Ngọc Trai (089)',
    status: 'IN_WAREHOUSE',
    location: 'Showroom Trưng Bày - Biên Hòa',
    pdi_status: 'PASSED',
  },
  {
    vin: 'MR2KUAAG4N0040869',
    model_id: 1,
    variant_id: 1,
    model_name: 'Toyota Corolla Cross',
    variant_name: 'Corolla Cross 1.8HEV Hybrid (2026) - Trắng Ngọc Trai',
    listed_price: 873000000,
    engine_number: '2ZRFXE-8740869',
    color: 'Trắng Ngọc Trai (089)',
    status: 'TEST_DRIVE',
    location: 'Bãi Xe Lái Thử - Showroom Biên Hòa',
    pdi_status: 'PASSED',
  },
];

const demoRecordId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`.toUpperCase();

const demoCustomerName = (leadId: string) =>
  MOCK_LEADS.find((lead) => lead.lead_id === leadId)?.customer_name ?? 'Khách hàng demo';

const demoVehicleName = (car?: VehicleInventoryItem) =>
  [car?.model_name, car?.variant_name].filter(Boolean).join(' ') || 'Xe demo';

const demoCustomers = MOCK_LEADS.flatMap(({ customer_id, customer_name, customer_phone }): SalesCustomer[] =>
  customer_id ? [{ id: customer_id, fullName: customer_name, phone: customer_phone, email: null }] : []
);

const normalizeCustomerSearch = (value: string) =>
  value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

let MOCK_VIN_RESERVATIONS: VinReservation[] = [];

export const salesService = {
  async listCustomers(
    query: string,
    page: number,
    sort: SalesCustomerSort,
    signal?: AbortSignal,
  ): Promise<SalesCustomerPage> {
    const q = query.trim();
    if (USE_MOCK_API) {
      const search = normalizeCustomerSearch(q);
      const matches = demoCustomers.filter(({ fullName, phone, email }) =>
        [fullName, phone, email ?? ''].some((value) => normalizeCustomerSearch(value).includes(search))
      );
      if (sort === 'fullName,asc') {
        matches.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
      }
      const start = (page - 1) * CUSTOMER_PAGE_SIZE;
      return {
        customers: matches.slice(start, start + CUSTOMER_PAGE_SIZE),
        total: matches.length,
        totalPages: Math.ceil(matches.length / CUSTOMER_PAGE_SIZE),
      };
    }

    const { data } = await axiosClient.get<SalesResponse<SalesCustomer[]> & {
      meta?: { page: number; pageSize: number; total: number; totalPages: number };
    }>(resolveServiceUrl('sales', '/sales/customers'), {
      params: { page, pageSize: CUSTOMER_PAGE_SIZE, sort, ...(q ? { q } : {}) },
      signal,
    });
    const meta = data?.meta;
    if (!Array.isArray(data?.data) || !meta || meta.page !== page ||
      meta.pageSize !== CUSTOMER_PAGE_SIZE || !Number.isSafeInteger(meta.total) ||
      meta.total < 0 || meta.totalPages !== Math.ceil(meta.total / meta.pageSize)) {
      throw new Error('Sales trả về danh sách khách hàng không hợp lệ.');
    }
    return { customers: data.data.map(mapCustomer), total: meta.total, totalPages: meta.totalPages };
  },

  async getCustomer(id: string, signal?: AbortSignal): Promise<SalesCustomer> {
    if (USE_MOCK_API) return mapCustomer(demoCustomers.find((customer) => customer.id === id));

    const url = resolveServiceUrl('sales', `/sales/customers/${encodeURIComponent(id)}`);
    const { data } = await axiosClient.get<SalesResponse<SalesCustomer>>(url, { signal });
    const customer = mapCustomer(data?.data);
    if (customer.id !== id) throw new Error('Sales trả về hồ sơ khách hàng không hợp lệ.');
    return customer;
  },

  getDemoSalesHistory() {
    if (!USE_MOCK_API) return { testDrives: [], quotations: [] };
    return {
      testDrives: readDemoSalesRecords('testDrives')
        .sort((a, b) => a.appointment_date.localeCompare(b.appointment_date)),
      quotations: readDemoSalesRecords('quotations')
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.quotation_id.localeCompare(a.quotation_id)),
    };
  },

  // Sales phân trang danh sách Lead (mặc định 20/trang, tối đa 100/trang) và trả điểm AI nếu đã chấm.
  async getAssignedLeads(): Promise<Lead[]> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 300));
      return [...MOCK_LEADS].sort((a, b) => (b.ai_score ?? -1) - (a.ai_score ?? -1));
    }
    const url = resolveServiceUrl('sales', '/sales/leads');
    const LEAD_PAGE_SIZE = 100;
    const MAX_LEAD_PAGES = 5;
    const allRows: LeadResponse[] = [];
    const seenIds = new Set<string>();
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages && page <= MAX_LEAD_PAGES) {
      const { data } = await axiosClient.get<
        SalesResponse<LeadResponse[]> & { meta?: { page?: number; totalPages?: number } }
      >(url, {
        params: { page, pageSize: LEAD_PAGE_SIZE, sort: 'aiScore,desc' },
      });
      if (!Array.isArray(data?.data) || data.data.some((item) => !item?.id || !item.status)) {
        throw new Error('Sales chưa trả về danh sách khách hàng hợp lệ.');
      }
      for (const item of data.data) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          allRows.push(item);
        }
      }
      const reportedPages = data.meta?.totalPages;
      if (typeof reportedPages === 'number' && Number.isInteger(reportedPages) && reportedPages > 1) {
        totalPages = Math.min(reportedPages, MAX_LEAD_PAGES);
        page += 1;
      } else {
        break;
      }
    }

    return allRows
      .map(mapLeadResponse)
      .sort((a, b) => (b.ai_score ?? -1) - (a.ai_score ?? -1));
  },

  async createLead(draft: CreateLeadDraft): Promise<Lead> {
    const cleanCustomerId = draft.customerId?.trim() || undefined;
    const contactFullName = draft.contactFullName.trim();
    const contactPhone = draft.contactPhone.trim();
    const contactEmail = draft.contactEmail?.trim() || undefined;
    const contactAddress = draft.contactAddress?.trim() || undefined;
    if (cleanCustomerId && !USE_MOCK_API && !uuidPattern.test(cleanCustomerId)) {
      throw new Error('Mã hồ sơ khách hàng liên kết không hợp lệ.');
    }
    if (!contactFullName || contactFullName.length > 160) {
      throw new Error('Vui lòng nhập họ tên khách hàng (tối đa 160 ký tự).');
    }
    if (!LEAD_PHONE_PATTERN.test(contactPhone)) {
      throw new Error('Số điện thoại phải gồm 9–15 chữ số (có thể có dấu + ở đầu).');
    }
    if (contactEmail && (contactEmail.length > 128 || !SIMPLE_EMAIL_PATTERN.test(contactEmail))) {
      throw new Error('Địa chỉ email không hợp lệ.');
    }
    if (contactAddress && contactAddress.length > 500) {
      throw new Error('Địa chỉ liên hệ không được vượt quá 500 ký tự.');
    }
    if (!Number.isInteger(draft.interestedModelId) || draft.interestedModelId <= 0) {
      throw new Error('Vui lòng chọn dòng xe khách hàng quan tâm.');
    }
    const MAX_LEAD_BUDGET_VND = 1e13;
    if (
      draft.budgetMin !== undefined &&
      (!Number.isFinite(draft.budgetMin) || draft.budgetMin < 0 || draft.budgetMin >= MAX_LEAD_BUDGET_VND)
    ) {
      throw new Error('Ngân sách tối thiểu phải nằm trong khoảng hợp lệ.');
    }
    if (
      draft.budgetMax !== undefined &&
      (!Number.isFinite(draft.budgetMax) || draft.budgetMax < 0 || draft.budgetMax >= MAX_LEAD_BUDGET_VND)
    ) {
      throw new Error('Ngân sách tối đa phải nằm trong khoảng hợp lệ.');
    }
    if (draft.budgetMin !== undefined && draft.budgetMax !== undefined && draft.budgetMax < draft.budgetMin) {
      throw new Error('Ngân sách tối đa không được nhỏ hơn ngân sách tối thiểu.');
    }

    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 400));
      const hasBudget = draft.budgetMin !== undefined || draft.budgetMax !== undefined;
      const supportedModel = draft.interestedModelId >= 1 && draft.interestedModelId <= 8;
      const aiStatus = !hasBudget ? 'INSUFFICIENT_DATA' : !supportedModel ? 'UNSUPPORTED_INPUT' : 'SCORED';
      const demoScore = aiStatus === 'SCORED'
        ? (draft.budgetMax ?? draft.budgetMin ?? 0) >= 850000000 ? 84.5 : 62.0
        : null;
      const demoClass = demoScore === null ? null : demoScore >= 70 ? 'HOT' : demoScore >= 40 ? 'WARM' : 'COLD';
      const created: Lead = {
        lead_id: demoRecordId('LEAD'),
        lead_code: `LEAD-2026-${String(Math.floor(1000 + Math.random() * 9000))}`,
        customer_id: cleanCustomerId ?? null,
        customer_name: contactFullName,
        customer_phone: contactPhone,
        contact_email: contactEmail ?? null,
        contact_address: contactAddress ?? null,
        is_converted_customer: Boolean(cleanCustomerId),
        assigned_sales_staff_id: 'sales-uuid-01',
        source: draft.source,
        interested_model_id: draft.interestedModelId,
        interested_model_name: resolveInterestedModelName(draft.interestedModelId),
        lead_status: 'NEW',
        ai_score: demoScore,
        ai_classification: demoClass,
        ai_scoring_status: aiStatus,
        ai_model_version: aiStatus === 'SCORED' ? 'rf-clean-v2' : null,
        ai_scored_at: aiStatus === 'SCORED' ? new Date().toISOString() : null,
      };
      MOCK_LEADS.unshift(created);
      return created;
    }

    const body: Record<string, unknown> = {
      ...(cleanCustomerId ? { customerId: cleanCustomerId } : {}),
      contactFullName,
      contactPhone,
      interestedModelId: draft.interestedModelId,
      source: draft.source,
      ...(contactEmail ? { contactEmail } : {}),
      ...(contactAddress ? { contactAddress } : {}),
      ...(draft.budgetMin !== undefined ? { budgetMin: draft.budgetMin } : {}),
      ...(draft.budgetMax !== undefined ? { budgetMax: draft.budgetMax } : {}),
    };
    const url = resolveServiceUrl('sales', '/sales/leads');
    const { data } = await axiosClient.post<SalesResponse<LeadResponse>>(url, body);
    if (!data?.data?.id || !data.data.status) {
      throw new Error('Sales chưa xác nhận được hồ sơ Lead vừa tạo.');
    }
    return mapLeadResponse(data.data);
  },

  async uploadTestDriveLicense(leadId: string, photo: SalesLicenseAttachment): Promise<string> {
    if (!uuidPattern.test(leadId)) throw new Error('Mã khách hàng tiềm năng không hợp lệ.');
    const endpoint = secureLicenseEndpoint();
    const { data } = await axiosClient.post<SalesResponse<LicenseImageUpload>>(endpoint, licenseForm(photo), {
      params: { leadId },
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 45000,
    });
    const image = data?.data;
    if (typeof image?.imageId !== 'string' ||
      managedLicenseId(image.licenseImageUrl, leadId) !== image.imageId.toLowerCase() ||
      !normalizeLicenseType(image.contentType) || !Number.isSafeInteger(image.sizeBytes) ||
      image.sizeBytes <= 0 || image.sizeBytes > LICENSE_MAX_BYTES) {
      throw new Error('Sales trả về thông tin ảnh bằng lái không hợp lệ.');
    }
    return image.licenseImageUrl;
  },

  async getTestDriveLicense(leadId: string, imageId: string, signal?: AbortSignal): Promise<string> {
    if (!uuidPattern.test(leadId) || !uuidPattern.test(imageId)) {
      throw new Error('Mã ảnh bằng lái không hợp lệ.');
    }
    return fetchManagedLicenseImage(secureLicenseEndpoint(`${LICENSE_ROUTE}/${leadId}/${imageId}`), signal);
  },

  async getAppointmentLicenseImage(appointmentId: string, signal?: AbortSignal): Promise<string> {
    if (!uuidPattern.test(appointmentId)) {
      throw new Error('Mã lịch lái thử không hợp lệ.');
    }
    return fetchManagedLicenseImage(
      secureLicenseEndpoint(`/sales/test-drives/${encodeURIComponent(appointmentId)}/license-image`),
      signal,
    );
  },

  async createTestDriveWithLicense(
    draft: TestDriveDraft, photo: SalesLicenseAttachment,
    uploadedUrl: string | undefined, rememberUpload: (url: string) => void,
  ): Promise<TestDriveAppointment> {
    if (USE_MOCK_API) return salesService.createTestDrive({ ...draft, license_image_url: photo.uri });
    parseSalesAppointment(draft.appointment_date);
    requireTestDriveVin(draft.vehicle_inventory_id);
    secureLicenseEndpoint('/sales/test-drives');
    const url = uploadedUrl && managedLicenseId(uploadedUrl, draft.lead_id)
      ? uploadedUrl
      : await salesService.uploadTestDriveLicense(draft.lead_id, photo);
    rememberUpload(url);
    return salesService.createTestDrive({ ...draft, license_image_url: url });
  },

  // Đặt lịch lái thử kèm ảnh bằng lái xe (Bảng test_drive_appointments - mekong_sales)
  async createTestDrive(
    payload: Omit<TestDriveAppointment, 'appointment_id' | 'status'>
  ): Promise<TestDriveAppointment> {
    const appointmentDate = parseSalesAppointment(payload.appointment_date);
    if (!payload.license_image_url.trim()) throw new Error('Vui lòng đính kèm ảnh bằng lái.');
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 480));
      const slotTime = Date.parse(appointmentDate);
      const hasConflict = readDemoSalesRecords('testDrives').some((item) =>
        item.status === 'SCHEDULED' &&
        Math.abs(Date.parse(item.appointment_date) - slotTime) < 60 * 60 * 1000 &&
        (item.vehicle_inventory_id === payload.vehicle_inventory_id ||
          (payload.sales_staff_id && item.sales_staff_id === payload.sales_staff_id))
      );
      if (hasConflict) throw new Error('Xe hoặc tư vấn viên đã có lịch gần giờ này. Chọn giờ khác.');
      const created: TestDriveAppointment = {
        ...payload,
        appointment_date: appointmentDate,
        appointment_id: demoRecordId('TD'),
        status: 'SCHEDULED',
      };
      saveDemoSalesRecord('testDrives', created.appointment_id, {
        appointment_id: created.appointment_id,
        lead_id: created.lead_id,
        vehicle_inventory_id: created.vehicle_inventory_id,
        sales_staff_id: created.sales_staff_id,
        appointment_date: created.appointment_date,
        status: created.status,
        customer_name: demoCustomerName(created.lead_id),
        vehicle_name: demoVehicleName(MOCK_INVENTORY.find((car) => car.vin === created.vehicle_inventory_id)),
      });
      return created;
    }
    const licenseImageUrl = requireUploadedLicense(payload.license_image_url);
    const vin = requireTestDriveVin(payload.vehicle_inventory_id);
    const url = resolveServiceUrl('sales', '/sales/test-drives');
    const { data } = await axiosClient.post<SalesResponse<TestDriveResponse>>(url, {
      leadId: payload.lead_id,
      vin,
      appointmentDate,
      licenseImageUrl,
    });
    const appointment = data?.data;
    if (!appointment?.id || !Number.isFinite(Date.parse(appointment.appointmentDate))) {
      throw new Error('Sales chưa xác nhận được mã lịch và thời gian lái thử.');
    }
    return {
      appointment_id: appointment.id,
      lead_id: appointment.leadId,
      customer_id: appointment.customerId,
      vehicle_inventory_id: appointment.vin,
      sales_staff_id: appointment.salesStaffId,
      appointment_date: appointment.appointmentDate,
      license_image_url: appointment.licenseImageUrl,
      status: appointment.status,
      feedback_notes: appointment.feedbackNotes,
    };
  },

  async getRecentTestDrives(): Promise<SalesTestDriveRecord[]> {
    if (USE_MOCK_API) return [];
    const url = resolveServiceUrl('sales', '/sales/test-drives');
    const { data } = await axiosClient.get<SalesResponse<TestDriveResponse[]>>(url, {
      params: { page: 1, pageSize: 20, sort: 'appointmentDate,desc' },
    });
    if (!Array.isArray(data?.data)) throw new Error('Sales chưa trả về danh sách lịch lái thử hợp lệ.');
    return data.data.map(mapTestDriveRecord);
  },

  async updateTestDriveStatus(
    appointmentId: string,
    status: 'COMPLETED' | 'CANCELLED',
  ): Promise<SalesTestDriveRecord> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 300));
      const existing = readDemoSalesRecords('testDrives').find((item) => item.appointment_id === appointmentId);
      if (!existing) throw new Error('Không tìm thấy lịch lái thử demo này.');
      if (existing.status !== 'SCHEDULED') {
        throw new Error('Chỉ có thể cập nhật lịch lái thử đang ở trạng thái Đã đặt lịch.');
      }
      const updated = { ...existing, status };
      saveDemoSalesRecord('testDrives', updated.appointment_id, updated);
      return {
        ...updated,
        has_license_image: false,
      };
    }
    if (!uuidPattern.test(appointmentId)) throw new Error('Mã lịch lái thử không hợp lệ.');
    const url = resolveServiceUrl('sales', `/sales/test-drives/${encodeURIComponent(appointmentId)}/status`);
    const { data } = await axiosClient.patch<SalesResponse<TestDriveResponse>>(url, { status });
    const record = mapTestDriveRecord(data?.data);
    if (record.appointment_id !== appointmentId || record.status !== status) {
      throw new Error('Sales chưa xác nhận được trạng thái mới của lịch lái thử.');
    }
    return record;
  },

  async updateTestDriveFeedback(
    appointmentId: string,
    feedbackNotes: string,
  ): Promise<SalesTestDriveRecord> {
    const cleanNotes = feedbackNotes.trim();
    if (!cleanNotes || cleanNotes.length > 1000) {
      throw new Error('Vui lòng nhập phản hồi sau lái thử (tối đa 1.000 ký tự).');
    }
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 300));
      const existing = readDemoSalesRecords('testDrives').find((item) => item.appointment_id === appointmentId);
      if (!existing) throw new Error('Không tìm thấy lịch lái thử demo này.');
      if (existing.status !== 'COMPLETED') {
        throw new Error('Chỉ có thể ghi phản hồi cho lịch lái thử đã hoàn thành.');
      }
      const updated = { ...existing, feedback_notes: cleanNotes };
      saveDemoSalesRecord('testDrives', updated.appointment_id, updated);
      return {
        ...updated,
        has_license_image: false,
      };
    }
    if (!uuidPattern.test(appointmentId)) throw new Error('Mã lịch lái thử không hợp lệ.');
    const url = resolveServiceUrl('sales', `/sales/test-drives/${encodeURIComponent(appointmentId)}/feedback`);
    const { data } = await axiosClient.patch<SalesResponse<TestDriveResponse>>(url, { feedbackNotes: cleanNotes });
    const record = mapTestDriveRecord(data?.data);
    if (record.appointment_id !== appointmentId) {
      throw new Error('Sales chưa xác nhận được phản hồi sau lái thử.');
    }
    return record;
  },

  // Lấy danh mục 8 dòng xe & 32 phiên bản trực tiếp từ Sales (/sales/vehicle-catalog)
  async getVehicleCatalogModels(signal?: AbortSignal): Promise<SalesCatalogModel[]> {
    if (USE_MOCK_API) {
      const seen = new Map<string, SalesCatalogModel>();
      MOCK_INVENTORY.forEach((car) => {
        const modelName = car.model_name?.trim() || 'Mekong Motors';
        if (!seen.has(modelName)) {
          seen.set(modelName, {
            id: seen.size + 1,
            modelCode: modelName.toUpperCase().replace(/[^A-Z0-9]+/g, '-'),
            modelName,
            segment: 'AUTOMOTIVE',
            manufacturer: 'Mekong Auto',
          });
        }
      });
      return [...seen.values()];
    }

    const url = resolveServiceUrl('sales', '/sales/vehicle-catalog/models');
    const { data } = await axiosClient.get<SalesResponse<CatalogModelResponse[]>>(url, { signal });
    if (!Array.isArray(data?.data)) {
      throw new Error('Sales trả về danh mục dòng xe không hợp lệ.');
    }
    return data.data
      .map((item) => {
        if (
          typeof item?.id !== 'number' || !Number.isInteger(item.id) || item.id < 1 ||
          typeof item.modelCode !== 'string' || !item.modelCode.trim() ||
          typeof item.modelName !== 'string' || !item.modelName.trim() ||
          typeof item.segment !== 'string' ||
          typeof item.manufacturer !== 'string'
        ) {
          throw new Error('Sales trả về thông tin dòng xe không hợp lệ.');
        }
        return {
          id: item.id,
          modelCode: item.modelCode.trim(),
          modelName: item.modelName.trim(),
          segment: item.segment.trim(),
          manufacturer: item.manufacturer.trim(),
        };
      })
      .sort((a, b) => a.id - b.id);
  },

  async getVehicleCatalogVariants(
    modelId: number,
    modelName?: string,
    signal?: AbortSignal,
  ): Promise<SalesCatalogVariant[]> {
    if (!Number.isInteger(modelId) || modelId < 1) {
      throw new Error('Dòng xe được chọn không hợp lệ.');
    }
    if (USE_MOCK_API) {
      const seen = new Set<number>();
      return MOCK_INVENTORY.filter((car) => {
        if (car.status === 'TEST_DRIVE' || seen.has(car.variant_id)) return false;
        seen.add(car.variant_id);
        return true;
      }).map((car) => ({
        variant_id: car.variant_id,
        model_id: modelId,
        model_name: car.model_name?.trim() || modelName?.trim() || 'Mekong Motors',
        variant_name: car.variant_name?.trim() || `Phiên bản #${car.variant_id}`,
        listed_price: car.listed_price ?? 0,
        color: car.color,
      }));
    }

    const url = resolveServiceUrl('sales', `/sales/vehicle-catalog/models/${modelId}/variants`);
    const { data } = await axiosClient.get<SalesResponse<CatalogVariantResponse[]>>(url, { signal });
    if (!Array.isArray(data?.data)) {
      throw new Error('Sales trả về danh mục phiên bản xe không hợp lệ.');
    }
    const resolvedModelName = modelName?.trim() || resolveInterestedModelName(modelId) || `Mẫu xe #${modelId}`;
    return data.data
      .map((item) => {
        if (
          typeof item?.id !== 'number' || !Number.isInteger(item.id) || item.id < 1 ||
          typeof item.modelId !== 'number' || item.modelId !== modelId ||
          typeof item.name !== 'string' || !item.name.trim() ||
          typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price <= 0
        ) {
          throw new Error('Sales trả về thông tin phiên bản xe không hợp lệ.');
        }
        const trimmedName = item.name.trim();
        return {
          variant_id: item.id,
          model_id: item.modelId,
          model_name: resolvedModelName,
          variant_name: trimmedName,
          listed_price: Math.round(item.price),
          color: extractColorFromVariantName(trimmedName),
        };
      })
      .sort((a, b) => a.variant_id - b.variant_id);
  },

  async getVehicleCatalog(
    signal?: AbortSignal,
  ): Promise<{ models: SalesCatalogModel[]; variants: SalesCatalogVariant[] }> {
    const models = await salesService.getVehicleCatalogModels(signal);
    if (models.length === 0) return { models: [], variants: [] };
    const settled = await Promise.allSettled(
      models.map((model) => salesService.getVehicleCatalogVariants(model.id, model.modelName, signal)),
    );
    const variants: SalesCatalogVariant[] = [];
    let fulfilledCount = 0;
    for (const entry of settled) {
      if (entry.status === 'fulfilled') {
        fulfilledCount++;
        variants.push(...entry.value);
      }
    }
    if (fulfilledCount === 0) {
      throw new Error('Không tải được danh mục phiên bản xe từ Sales.');
    }
    variants.sort((a, b) => a.model_id - b.model_id || a.variant_id - b.variant_id);
    return { models, variants };
  },

  // Lấy danh sách kho xe theo VIN — ưu tiên Sales (/sales/vin-reservations/inventory) để nhận đủ cờ giữ xe/hợp đồng,
  // dự phòng sang Vehicle (/vehicles/inventory) khi cổng Sales chưa bật tính năng giữ VIN.
  async getVehicleInventory(signal?: AbortSignal): Promise<VehicleInventoryItem[]> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 300));
      return [...MOCK_INVENTORY];
    }
    const salesInventoryUrl = resolveServiceUrl('sales', '/sales/vin-reservations/inventory');
    try {
      const res = await axiosClient.get<SalesResponse<InventoryApiItem[]> | InventoryApiItem[]>(
        salesInventoryUrl,
        { signal },
      );
      return mapVehicleInventoryResponse(res.data);
    } catch (error) {
      if (signal?.aborted || !isInventoryFallbackError(error)) {
        throw error;
      }
      const vehicleInventoryUrl = resolveServiceUrl('vehicle', '/vehicles/inventory');
      const res = await axiosClient.get<SalesResponse<InventoryApiItem[]> | InventoryApiItem[]>(
        vehicleInventoryUrl,
        { signal },
      );
      return mapVehicleInventoryResponse(res.data);
    }
  },

  // Giữ xe theo VIN (Bảng vin_reservations - Chống trùng giữ xe đồng thời TH1)
  async reserveDemoVin(
    vin: string,
    leadId: string,
    simulateConflict = false
  ): Promise<{
    reservation?: VinReservation;
    conflictSuggestion?: VehicleInventoryItem;
  }> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 450));
      const target = MOCK_INVENTORY.find((v) => v.vin === vin);
      if (!target) throw new Error('Không tìm thấy số VIN này!');

      if (simulateConflict || target.status === 'HOLD') {
        MOCK_INVENTORY = MOCK_INVENTORY.map((v) =>
          v.vin === vin ? { ...v, status: 'HOLD' } : v
        );
        const incomingAlt = MOCK_INVENTORY.find(
          (v) => v.variant_id === target.variant_id && v.status === 'INCOMING'
        );
        return { conflictSuggestion: incomingAlt };
      }

      const holdType =
        target.status === 'INCOMING' ? 'PRE_ORDER_INCOMING' : 'STOCK_HOLD';

      MOCK_INVENTORY = MOCK_INVENTORY.map((v) =>
        v.vin === vin ? { ...v, status: 'HOLD' } : v
      );

      const createdReservation: VinReservation = {
        reservation_id: `res-${Date.now()}`,
        vin,
        lead_id: leadId,
        sales_staff_id: 'sales-uuid-01',
        hold_type: holdType,
        status: 'PENDING_DEPOSIT',
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        created_at: new Date().toISOString(),
      };
      MOCK_VIN_RESERVATIONS = [createdReservation, ...MOCK_VIN_RESERVATIONS];

      return {
        reservation: createdReservation,
      };
    }

    throw new Error('Chọn báo giá đã duyệt để giữ VIN trên Sales.');
  },

  async getApprovedQuotations(leadId: string, variantId: number): Promise<SalesQuotationRecord[]> {
    if (USE_MOCK_API) return [];
    const url = resolveServiceUrl('sales', '/sales/quotations');
    const { data } = await axiosClient.get<SalesResponse<QuotationResponse[]>>(url, {
      params: { leadId, variantId, approvalStatus: 'APPROVED', page: 1, pageSize: 100, sort: 'createdAt,desc' },
    });
    if (!Array.isArray(data?.data)) throw new Error('Sales chưa trả về danh sách báo giá đã duyệt.');
    return data.data.map(mapQuotation).filter((quote) =>
      quote.lead_id === leadId && quote.variant_id === variantId && isApprovedForHold(quote));
  },

  async findIncomingVinAlternative(vin: string, variantId: number, excludedVins: readonly string[]) {
    const inventory = await salesService.getVehicleInventory();
    return inventory.find((car) =>
      car.status === 'INCOMING' &&
      car.variant_id === variantId &&
      !car.has_active_reservation &&
      !car.has_contract &&
      car.can_reserve_pre_order !== false &&
      reservableVinPattern.test(car.vin) &&
      car.vin !== vin &&
      !excludedVins.includes(car.vin));
  },

  async reserveVinWithQuotation(
    vin: string, quotation: SalesQuotationRecord, holdType: VinReservation['hold_type']
  ): Promise<VinReservation> {
    if (USE_MOCK_API || !quotation.quotation_id || !quotation.lead_id || !isApprovedForHold(quotation)) {
      throw new Error('Chọn báo giá đã duyệt còn hiệu lực để giữ VIN.');
    }
    const cleanVin = vin.trim().toUpperCase();
    if (!reservableVinPattern.test(cleanVin)) {
      throw new Error('VIN chưa hợp lệ theo kho xe Sales.');
    }
    const url = resolveServiceUrl('sales', '/sales/vin-reservations');
    const { data } = await axiosClient.post<SalesResponse<VinReservationResponse>>(url, {
      vin: cleanVin,
      leadId: quotation.lead_id,
      quotationId: quotation.quotation_id,
      holdType,
    });
    const reservation = data?.data;
    if (!reservation?.id || reservation.vin !== cleanVin || reservation.leadId !== quotation.lead_id ||
      reservation.quotationId !== quotation.quotation_id || reservation.holdType !== holdType ||
      reservation.status !== 'PENDING_DEPOSIT' || !Number.isFinite(Date.parse(reservation.expiresAt))) {
      throw new Error('Chưa xác nhận được phiếu giữ VIN. Hãy kiểm tra kết quả trên Sales trước khi thử lại.');
    }
    return {
      reservation_id: reservation.id,
      vin: reservation.vin,
      lead_id: reservation.leadId,
      quotation_id: reservation.quotationId,
      sales_staff_id: reservation.salesStaffId,
      hold_type: reservation.holdType,
      status: reservation.status,
      expires_at: reservation.expiresAt,
      created_at: typeof reservation.createdAt === 'string' ? reservation.createdAt : null,
    };
  },

  async listVinReservations(signal?: AbortSignal): Promise<VinReservation[]> {
    if (USE_MOCK_API) {
      return [...MOCK_VIN_RESERVATIONS];
    }
    const url = resolveServiceUrl('sales', '/sales/vin-reservations');
    const { data } = await axiosClient.get<SalesResponse<VinReservationResponse[]>>(url, {
      params: { page: 1, pageSize: 20, sort: 'createdAt,desc' },
      signal,
    });
    if (!Array.isArray(data?.data)) {
      throw new Error('Sales chưa trả về danh sách phiếu giữ VIN hợp lệ.');
    }
    return data.data.map(mapVinReservation);
  },

  async cancelVinReservation(reservationId: string, reason?: string): Promise<VinReservation> {
    const cleanReason = reason?.trim();
    if (cleanReason && cleanReason.length > 500) {
      throw new Error('Lý do hủy phiếu giữ VIN tối đa 500 ký tự.');
    }
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 320));
      const existing = MOCK_VIN_RESERVATIONS.find((item) => item.reservation_id === reservationId);
      if (!existing) throw new Error('Không tìm thấy phiếu giữ VIN để hủy.');
      if (existing.status !== 'PENDING_DEPOSIT') {
        throw new Error('Chỉ có thể hủy phiếu giữ VIN đang chờ xác nhận cọc.');
      }
      const cancelled: VinReservation = {
        ...existing,
        status: 'CANCELLED',
        release_reason: cleanReason || 'Khách hàng thay đổi nhu cầu',
      };
      MOCK_VIN_RESERVATIONS = MOCK_VIN_RESERVATIONS.map((item) =>
        item.reservation_id === reservationId ? cancelled : item,
      );
      MOCK_INVENTORY = MOCK_INVENTORY.map((car) =>
        car.vin === existing.vin
          ? { ...car, status: existing.hold_type === 'PRE_ORDER_INCOMING' ? 'INCOMING' : 'IN_WAREHOUSE' }
          : car,
      );
      return cancelled;
    }
    if (!uuidPattern.test(reservationId)) {
      throw new Error('Mã phiếu giữ VIN không hợp lệ.');
    }
    const url = resolveServiceUrl('sales', `/sales/vin-reservations/${encodeURIComponent(reservationId)}/cancel`);
    try {
      const { data } = await axiosClient.post<SalesResponse<VinReservationResponse>>(
        url,
        cleanReason ? { reason: cleanReason } : undefined,
      );
      const mapped = mapVinReservation(data?.data);
      if (mapped.reservation_id !== reservationId || mapped.status !== 'CANCELLED') {
        throw new Error('Sales chưa xác nhận trạng thái Đã hủy cho phiếu giữ VIN này.');
      }
      return mapped;
    } catch (error) {
      const { status, code } = readApiErrorInfo(error);
      if (status === 403) {
        throw new Error('Chỉ Trưởng phòng kinh doanh mới có quyền hủy phiếu giữ VIN đã khóa cọc.');
      }
      if (status === 404) {
        throw new Error('Không tìm thấy phiếu giữ VIN thuộc quyền quản lý của bạn.');
      }
      if (status === 422 && code === 'RESERVATION_HAS_CONTRACT') {
        throw new Error('Phiếu giữ VIN đã gắn hợp đồng mua bán, không thể hủy.');
      }
      if (status === 422 && code === 'RESERVATION_STATUS_TRANSITION_INVALID') {
        throw new Error('Phiếu giữ VIN không còn ở trạng thái cho phép hủy.');
      }
      throw error;
    }
  },

  // Tạo báo giá nhanh lăn bánh (Bảng sales_quotations - mekong_sales SV02)
  async submitQuickQuote(payload: SalesQuotation): Promise<SalesQuotation> {
    if (!isQuotationMoney(payload.base_price) || payload.base_price === 0) {
      throw new Error('Giá niêm yết phải là số tiền hợp lệ lớn hơn 0.');
    }
    if (!isQuotationMoney(payload.discount_amount) || payload.discount_amount > payload.base_price) {
      throw new Error('Chiết khấu phải là số tiền hợp lệ và không được vượt giá niêm yết.');
    }
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 450));
      const quote = {
        ...payload,
        quotation_id: demoRecordId('QT'),
      };
      saveDemoSalesRecord('quotations', quote.quotation_id, {
        ...quote,
        customer_name: demoCustomerName(quote.lead_id),
        vehicle_name: demoVehicleName(MOCK_INVENTORY.find((car) => car.variant_id === quote.variant_id)),
        created_at: new Date().toISOString(),
      });
      return quote;
    }
    if (!isQuotationMoney(payload.registration_fee_estimated) || !isQuotationMoney(payload.insurance_estimated)) {
      throw new Error('Phí đăng ký và bảo hiểm dự tính phải là số tiền hợp lệ.');
    }
    const url = resolveServiceUrl('sales', '/sales/quotations');
    const { data } = await axiosClient.post<SalesResponse<QuotationResponse>>(url, {
      leadId: payload.lead_id,
      variantId: payload.variant_id,
      basePrice: payload.base_price,
      discountAmount: payload.discount_amount,
      registrationFeeEstimated: payload.registration_fee_estimated,
      insuranceEstimated: payload.insurance_estimated,
    });
    return mapQuotation(data?.data);
  },

  async updateQuotation(
    id: string,
    patch: QuotationPatchDraft,
  ): Promise<SalesQuotationRecord> {
    if (USE_MOCK_API) {
      throw new Error('Chỉnh sửa bản nháp báo giá chỉ có trong chế độ kết nối Sales.');
    }
    const cleanId = id.trim();
    if (!cleanId) {
      throw new Error('Mã phiếu báo giá không hợp lệ.');
    }
    const body: Record<string, unknown> = {};
    if (patch.variant_id !== undefined) {
      if (!Number.isInteger(patch.variant_id) || patch.variant_id <= 0) {
        throw new Error('Phiên bản xe báo giá không hợp lệ.');
      }
      body.variantId = patch.variant_id;
    }
    if (patch.base_price !== undefined) {
      if (!isQuotationMoney(patch.base_price) || patch.base_price === 0) {
        throw new Error('Giá niêm yết phải là số tiền hợp lệ lớn hơn 0.');
      }
      body.basePrice = patch.base_price;
    }
    if (patch.discount_amount !== undefined) {
      if (!isQuotationMoney(patch.discount_amount)) {
        throw new Error('Chiết khấu phải là số tiền hợp lệ.');
      }
      if (patch.base_price !== undefined && patch.discount_amount > patch.base_price) {
        throw new Error('Chiết khấu không được vượt quá giá niêm yết.');
      }
      body.discountAmount = patch.discount_amount;
    }
    if (patch.accessories_amount !== undefined) {
      if (!isQuotationMoney(patch.accessories_amount)) {
        throw new Error('Chi phí phụ kiện phải là số tiền hợp lệ.');
      }
      body.accessoriesAmount = patch.accessories_amount;
    }
    if (patch.registration_fee_estimated !== undefined) {
      if (!isQuotationMoney(patch.registration_fee_estimated)) {
        throw new Error('Phí đăng ký dự tính phải là số tiền hợp lệ.');
      }
      body.registrationFeeEstimated = patch.registration_fee_estimated;
    }
    if (patch.insurance_estimated !== undefined) {
      if (!isQuotationMoney(patch.insurance_estimated)) {
        throw new Error('Phí bảo hiểm dự tính phải là số tiền hợp lệ.');
      }
      body.insuranceEstimated = patch.insurance_estimated;
    }
    if (patch.valid_until !== undefined) {
      body.validUntil = patch.valid_until;
    }
    if (Object.keys(body).length === 0) {
      throw new Error('Chưa có thay đổi nào để cập nhật báo giá.');
    }
    const url = resolveServiceUrl('sales', `/sales/quotations/${encodeURIComponent(cleanId)}`);
    const { data } = await axiosClient.patch<SalesResponse<QuotationResponse>>(url, body);
    const quote = mapQuotation(data?.data);
    if (quote.quotation_id !== cleanId) {
      throw new Error('Sales chưa xác nhận được bản cập nhật cho phiếu báo giá này.');
    }
    return quote;
  },

  async getRecentQuotations(): Promise<SalesQuotationRecord[]> {
    if (USE_MOCK_API) return [];
    const url = resolveServiceUrl('sales', '/sales/quotations');
    const { data } = await axiosClient.get<SalesResponse<QuotationResponse[]>>(url, {
      params: { page: 1, pageSize: 20, sort: 'createdAt,desc' },
    });
    if (!Array.isArray(data?.data)) {
      throw new Error('Sales chưa trả về danh sách báo giá hợp lệ.');
    }
    return data.data.map(mapQuotation);
  },

  async getActivePromotions(page = 1, signal?: AbortSignal): Promise<{ items: SalesPromotion[]; totalPages: number }> {
    if (USE_MOCK_API) return { items: [], totalPages: 0 };
    const url = resolveServiceUrl('sales', '/sales/promotions');
    const { data } = await axiosClient.get<SalesResponse<PromotionApiItem[]> & {
      meta?: { page: number; totalPages: number };
    }>(url, { params: { activeOnly: true, page, pageSize: 20 }, signal });
    if (data?.meta?.page !== page || !Number.isSafeInteger(data.meta.totalPages) || data.meta.totalPages < 0 ||
        !Array.isArray(data.data) || data.data.some((item) => typeof item?.id !== 'string' || !uuidPattern.test(item.id) ||
          typeof item.promotionCode !== 'string' || typeof item.promotionName !== 'string' ||
          !['AMOUNT', 'PERCENT'].includes(String(item.discountType)) ||
          typeof item.discountValue !== 'number' || !Number.isFinite(item.discountValue))) {
      throw new Error('Sales trả về danh sách khuyến mãi không hợp lệ.');
    }
    const items: SalesPromotion[] = data.data.map((item) => {
      const terms = parsePromotionTerms(item.terms);
      return {
        id: item.id as string,
        promotionCode: item.promotionCode as string,
        promotionName: item.promotionName as string,
        discountType: item.discountType as 'AMOUNT' | 'PERCENT',
        discountValue: item.discountValue as number,
        ...(terms ? { terms } : {}),
      };
    });
    return { items, totalPages: data.meta.totalPages };
  },

  async changeQuotationPromotion(id: string, promotionId: string | null): Promise<SalesQuotationRecord> {
    if (USE_MOCK_API || !uuidPattern.test(id) || (promotionId !== null && !uuidPattern.test(promotionId))) {
      throw new Error('Cần báo giá và mã khuyến mãi hợp lệ từ Sales.');
    }
    const action = promotionId ? 'apply-promotion' : 'remove-promotion';
    const url = resolveServiceUrl('sales', `/sales/quotations/${id}/${action}`);
    const { data } = await axiosClient.post<SalesResponse<QuotationResponse>>(
      url, promotionId ? { promotionId } : undefined,
    );
    const quote = mapQuotation(data?.data);
    if (quote.quotation_id !== id || quote.approval_status !== 'DRAFT' ||
        (quote.promotion_id ?? null) !== promotionId) {
      throw new Error('Sales chưa xác nhận được thay đổi. Hãy tải lại báo giá để kiểm tra.');
    }
    return quote;
  },

  async submitQuotation(id: string): Promise<SalesQuotationRecord> {
    if (USE_MOCK_API) throw new Error('Gửi duyệt chỉ có trong chế độ kết nối Sales.');
    const url = resolveServiceUrl('sales', `/sales/quotations/${encodeURIComponent(id)}/submit`);
    const { data } = await axiosClient.post<SalesResponse<QuotationResponse>>(url);
    const quote = mapQuotation(data?.data);
    if (quote.quotation_id !== id || (quote.approval_status !== 'PENDING' && quote.approval_status !== 'APPROVED')) {
      throw new Error('Sales chưa xác nhận kết quả gửi duyệt cho phiếu này.');
    }
    return quote;
  },

  // Yêu cầu lái thử khách hàng đặt trực tuyến (PR #246 — /api/v1/sales/test-drive-requests)
  async listTestDriveRequests(
    status?: CustomerTestDriveRequestStatus,
    signal?: AbortSignal,
  ): Promise<SalesTestDriveRequestRecord[]> {
    if (USE_MOCK_API) return [];
    const url = resolveServiceUrl('sales', '/sales/test-drive-requests');
    const { data } = await axiosClient.get<SalesResponse<CustomerTestDriveRequestApiItem[]>>(url, {
      params: { page: 1, pageSize: 100, ...(status ? { status } : {}) },
      signal,
    });
    if (!Array.isArray(data?.data)) {
      throw new Error('Sales chưa trả về danh sách yêu cầu lái thử hợp lệ.');
    }
    return data.data.map(mapTestDriveRequestRecord);
  },

  async confirmTestDriveRequest(
    requestId: string,
    input: ConfirmSalesTestDriveRequestInput,
  ): Promise<SalesTestDriveRequestRecord> {
    if (USE_MOCK_API) {
      throw new Error('Xác nhận yêu cầu lái thử chỉ có trong chế độ kết nối Sales.');
    }
    if (!uuidPattern.test(requestId)) {
      throw new Error('Mã yêu cầu lái thử không hợp lệ.');
    }
    const url = resolveServiceUrl('sales', `/sales/test-drive-requests/${encodeURIComponent(requestId)}/confirm`);
    if (input.mode === 'EXISTING') {
      if (!uuidPattern.test(input.existingAppointmentId)) {
        throw new Error('Mã lịch lái thử được chọn không hợp lệ.');
      }
      const { data } = await axiosClient.post<SalesResponse<CustomerTestDriveRequestApiItem>>(url, {
        existingAppointmentId: input.existingAppointmentId,
      });
      const updated = mapTestDriveRequestRecord(data?.data);
      if (updated.id !== requestId || updated.status !== 'CONFIRMED') {
        throw new Error('Sales chưa xác nhận được liên kết yêu cầu lái thử.');
      }
      return updated;
    }

    if (!uuidPattern.test(input.leadId)) {
      throw new Error('Mã Lead khách hàng không hợp lệ.');
    }
    const appointmentDate = parseSalesAppointment(input.appointmentDate);
    const vin = requireTestDriveVin(input.vin);
    secureLicenseEndpoint(`/sales/test-drive-requests/${encodeURIComponent(requestId)}/confirm`);
    const licenseImageUrl = input.uploadedUrl && managedLicenseId(input.uploadedUrl, input.leadId)
      ? input.uploadedUrl
      : await salesService.uploadTestDriveLicense(input.leadId, input.photo);
    input.rememberUpload?.(licenseImageUrl);
    const { data } = await axiosClient.post<SalesResponse<CustomerTestDriveRequestApiItem>>(url, {
      leadId: input.leadId,
      vin,
      appointmentDate,
      licenseImageUrl,
    });
    const updated = mapTestDriveRequestRecord(data?.data);
    if (updated.id !== requestId || updated.status !== 'CONFIRMED') {
      throw new Error('Sales chưa xác nhận được lịch lái thử mới cho yêu cầu này.');
    }
    return updated;
  },

  async rejectTestDriveRequest(
    requestId: string,
    reason: string,
  ): Promise<SalesTestDriveRequestRecord> {
    if (USE_MOCK_API) {
      throw new Error('Từ chối yêu cầu lái thử chỉ có trong chế độ kết nối Sales.');
    }
    if (!uuidPattern.test(requestId)) {
      throw new Error('Mã yêu cầu lái thử không hợp lệ.');
    }
    const trimmed = reason.trim();
    if (!trimmed || trimmed.length > 500) {
      throw new Error('Vui lòng nhập lý do từ chối (tối đa 500 ký tự).');
    }
    const url = resolveServiceUrl('sales', `/sales/test-drive-requests/${encodeURIComponent(requestId)}/reject`);
    const { data } = await axiosClient.post<SalesResponse<CustomerTestDriveRequestApiItem>>(url, {
      reason: trimmed,
    });
    const updated = mapTestDriveRequestRecord(data?.data);
    if (updated.id !== requestId || updated.status !== 'REJECTED') {
      throw new Error('Sales chưa xác nhận được trạng thái từ chối cho yêu cầu này.');
    }
    return updated;
  },
};
