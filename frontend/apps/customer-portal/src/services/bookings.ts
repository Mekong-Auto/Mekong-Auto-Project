import { checkAppointmentAvailability, workshopHttp, type AppointmentAvailability } from '@mekong/api-client';
import { formatDate } from '../lib/format';
import { getApiErrorCode } from '../lib/api-error';
import { normalizeVin } from '../lib/workshop-vin';

export type AppointmentServiceType =
  | 'PERIODIC_MAINTENANCE'
  | 'RECALL'
  | 'GENERAL_REPAIR'
  | 'INSPECTION_PACKAGE';

export type AppointmentRequestMode = 'INSPECTION' | 'REPAIR_ON_REQUEST';

/** Hạng mục BE chấp nhận khi đặt lịch (gói bảo dưỡng hoặc thao tác đơn lẻ). */
export interface AppointmentItemPayload {
  type: 'MAINTENANCE_PACKAGE' | 'OPERATION';
  code: string;
}

export interface ServiceBookingPayload {
  serviceType: AppointmentServiceType;
  requestMode?: AppointmentRequestMode;
  inspectionPackageCode?: string;
  systemCodes?: string[];
  packageKm?: number;
  vin: string;
  plate?: string;
  date: string;
  timeSlot: string;
  note?: string;
  items?: AppointmentItemPayload[];
}

export interface TestDrivePayload {
  fullName: string;
  phone: string;
  email?: string;
  modelCode: string;
  trimId?: string;
  trimName?: string;
  date: string;
  timeSlot: string;
  location: string;
  note?: string;
}

export interface BookingResult {
  code: string;
  message: string;
  scheduledFor: string;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function makeCode(prefix: string): string {
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${random}`;
}

/** TODO(api): POST /api/v1/sales/test-drives */
export async function createTestDrive(payload: TestDrivePayload): Promise<BookingResult> {
  await wait(750);
  return {
    code: makeCode('TD'),
    message: `Đã ghi nhận lịch lái thử ${payload.modelCode.toUpperCase()}${payload.trimName ? ` ${payload.trimName}` : ''} vào ${formatDate(payload.date)} lúc ${payload.timeSlot}.`,
    scheduledFor: `${payload.date} ${payload.timeSlot}`,
  };
}

interface AppointmentResponse {
  id: string;
  appointmentDate?: string;
  status?: string;
  appointmentCode?: string;
}

function slotStart(timeSlot: string): string {
  const match = timeSlot.match(/(\d{1,2}):(\d{2})/);
  if (!match) return '08:00';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

const AVAILABILITY_MESSAGE: Record<string, string> = {
  SLOT_FULL: 'Khung giờ bạn chọn đã đầy khoang. Vui lòng chọn khung giờ khác.',
  VEHICLE_ALREADY_BOOKED: 'Xe này đã có lịch trùng khung giờ trong tài khoản. Kiểm tra lại lịch đã đặt.',
  OUTSIDE_BUSINESS_HOURS:
    'Xưởng làm việc T2–T7, 08:00–17:30 và nghỉ Chủ nhật. Vui lòng chọn khung giờ khác.',
  WORKSHOP_HOLIDAY: 'Ngày bạn chọn trùng lịch nghỉ của xưởng. Vui lòng chọn ngày khác.',
  WORKSHOP_NOT_READY: 'Xưởng chưa mở nhận lịch cho ngày này. Vui lòng chọn ngày khác.',
  MINIMUM_LEAD_TIME: 'Cần đặt lịch trước ít nhất 30 phút. Vui lòng chọn khung giờ muộn hơn.',
};

export function describeAvailabilityReason(reason?: string | null): string {
  return (
    (reason ? AVAILABILITY_MESSAGE[reason] : undefined) ??
    'Khung giờ không khả dụng. Vui lòng chọn khung giờ hoặc ngày khác.'
  );
}

/** POST /api/v1/services/appointments/availability — kiểm tra trước khi tạo lịch. */
export async function checkBookingAvailability(payload: {
  vin: string;
  date: string;
  timeSlot: string;
  items?: AppointmentItemPayload[];
}): Promise<AppointmentAvailability> {
  return checkAppointmentAvailability({
    vin: normalizeVin(payload.vin),
    appointmentDate: `${payload.date}T${slotStart(payload.timeSlot)}:00`,
    ...(payload.items?.length ? { items: payload.items } : {}),
  });
}

const ITEM_REJECTION_CODES = new Set([
  'MAINTENANCE_PACKAGE_NOT_FOUND',
  'PACKAGE_NOT_APPLICABLE',
  'INVALID_APPOINTMENT_ITEM',
  'INVALID_APPOINTMENT_ITEM_TYPE',
  'SERVICE_OPERATION_NOT_FOUND',
  'OPERATION_NOT_APPLICABLE',
  'DUPLICATE_APPOINTMENT_OPERATION',
]);

/** POST /api/v1/services/appointments — BE tự gán customerId và trả trạng thái PENDING_CONFIRMATION. */
export async function createServiceBooking(payload: ServiceBookingPayload): Promise<BookingResult> {
  const vin = normalizeVin(payload.vin);

  const attempt = async (withItems: boolean): Promise<BookingResult> => {
    const items = withItems ? payload.items : undefined;
    const availability = await checkBookingAvailability({
      vin,
      date: payload.date,
      timeSlot: payload.timeSlot,
      items,
    });
    if (availability.status !== 'AVAILABLE') {
      throw new Error(describeAvailabilityReason(availability.reason));
    }

    const { data } = await workshopHttp.post<AppointmentResponse>('/appointments', {
      vin,
      appointmentDate: `${payload.date}T${slotStart(payload.timeSlot)}:00`,
      serviceType: payload.serviceType,
      ...(payload.requestMode ? { requestMode: payload.requestMode } : {}),
      ...(payload.inspectionPackageCode ? { inspectionPackageCode: payload.inspectionPackageCode } : {}),
      ...(payload.systemCodes?.length ? { systemCodes: payload.systemCodes } : {}),
      ...(payload.packageKm ? { mileageMilestone: payload.packageKm } : {}),
      ...(payload.plate ? { licensePlate: payload.plate } : {}),
      ...(payload.note ? { note: payload.note } : {}),
      ...(items?.length ? { items } : {}),
    });

    const code =
      data.appointmentCode ??
      (data.id ? `APT-${data.id.slice(0, 8).toUpperCase()}` : 'ĐANG CẬP NHẬT');
    return {
      code,
      message: `Đã ghi nhận lịch hẹn cho xe ${vin} — đang chờ xưởng xác nhận.`,
      scheduledFor: data.appointmentDate ?? `${payload.date} ${payload.timeSlot}`,
    };
  };

  try {
    return await attempt(Boolean(payload.items?.length));
  } catch (error) {
    // Seed xe cũ chưa map model chuẩn (BE-P3-26) có thể không áp dụng gói — vẫn tạo lịch, bỏ hạng mục.
    const code = getApiErrorCode(error);
    if (payload.items?.length && code && ITEM_REJECTION_CODES.has(code)) {
      return attempt(false);
    }
    throw error;
  }
}

export type CustomerAppointmentStatus =
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'ARRIVED'
  | 'CANCELLED'
  | 'NO_SHOW';

export interface CustomerAppointment {
  id: string;
  vin: string;
  appointmentDate: string;
  serviceType: AppointmentServiceType;
  status: CustomerAppointmentStatus;
  mileageMilestone?: number;
  licensePlate?: string;
  note?: string;
  appointmentCode?: string;
  estimatedDurationMinutes?: number;
}

export interface MyVehicle {
  vin: string;
  brand?: string;
  model?: string;
  modelCode?: string;
  variant?: string;
  licensePlate?: string;
  productionYear?: number;
  color?: string;
  currentMileage?: number;
  warrantyEndDate?: string;
  nextServiceKm?: number;
}

/** GET /api/v1/services/vehicles/mine — xe thuộc tài khoản đang đăng nhập. */
export async function listMyVehicles(): Promise<MyVehicle[]> {
  const { data } = await workshopHttp.get<MyVehicle[]>('/vehicles/mine');
  return data;
}

interface AppointmentPage {
  content?: CustomerAppointment[];
}

/** GET /api/v1/services/appointments/mine — danh sách lịch hẹn của tài khoản đang đăng nhập. */
export async function listMyAppointments(): Promise<CustomerAppointment[]> {
  const { data } = await workshopHttp.get<AppointmentPage>('/appointments/mine', {
    params: { size: 50 },
  });
  return data.content ?? [];
}

/**
 * PATCH /api/v1/services/appointments/{id}/cancel — BE bắt buộc reason không rỗng
 * (`AppointmentActionRequest.reason` @NotBlank) dù body được khai báo optional.
 */
export async function cancelAppointment(id: string, reason?: string): Promise<void> {
  await workshopHttp.patch(`/appointments/${id}/cancel`, {
    reason: reason?.trim() || 'Khách huỷ lịch hẹn qua cổng khách hàng',
  });
}

/** PATCH /api/v1/services/appointments/{id}/schedule — khách tự đổi giờ khi lịch còn PENDING/CONFIRMED. */
export async function rescheduleAppointment(
  id: string,
  payload: { date: string; timeSlot: string; reason?: string },
): Promise<void> {
  await workshopHttp.patch(`/appointments/${id}/schedule`, {
    appointmentDate: `${payload.date}T${slotStart(payload.timeSlot)}:00`,
    ...(payload.reason?.trim() ? { reason: payload.reason.trim() } : {}),
  });
}

export type ReceptionStatus = 'CHECKING' | 'WAITING' | 'RECEIVED' | 'CANCELLED';
export type ReceptionItemApprovalStatus = 'PENDING_APPROVAL' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';

export interface CustomerReceptionItem {
  id: string;
  itemType: string;
  itemCode?: string | null;
  name: string;
  description?: string | null;
  diagnosisStatus?: string;
  diagnosisNote?: string | null;
  approvalStatus: ReceptionItemApprovalStatus;
  repairAuthorized?: boolean;
  approvalReason?: string | null;
}

export interface CustomerReception {
  id: string;
  receptionCode: string;
  receptionType: 'APPOINTMENT' | 'WALK_IN';
  vin: string;
  status: ReceptionStatus;
  createdAt: string;
  receivedAt?: string | null;
  items: CustomerReceptionItem[];
}

/** GET /api/v1/services/receptions/mine — phiếu tiếp nhận của xe thuộc tài khoản đang đăng nhập. */
export async function listMyReceptions(): Promise<CustomerReception[]> {
  const { data } = await workshopHttp.get<CustomerReception[]>('/receptions/mine');
  return data;
}

/** PATCH /api/v1/services/receptions/{id}/items/{itemId}/approval — chỉ chủ xe; từ chối bắt buộc lý do. */
export async function decideReceptionItem(
  receptionId: string,
  itemId: string,
  status: 'ACCEPTED' | 'REJECTED',
  reason?: string,
): Promise<void> {
  await workshopHttp.patch(`/receptions/${receptionId}/items/${itemId}/approval`, {
    status,
    ...(reason?.trim() ? { reason: reason.trim() } : {}),
  });
}
