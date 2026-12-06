import { workshopHttp } from '@mekong/api-client';
import { formatDate } from '../lib/format';
import { normalizeVin } from '../lib/workshop-vin';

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

export type AppointmentServiceType = 'PERIODIC_MAINTENANCE' | 'RECALL' | 'GENERAL_REPAIR';

export interface ServiceBookingPayload {
  serviceType: AppointmentServiceType;
  packageKm?: number;
  vin: string;
  plate?: string;
  date: string;
  timeSlot: string;
  note?: string;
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

/** POST /api/v1/services/appointments — BE tự gán customerId từ tài khoản đăng nhập. */
export async function createServiceBooking(payload: ServiceBookingPayload): Promise<BookingResult> {
  const { data } = await workshopHttp.post<AppointmentResponse>('/appointments', {
    vin: normalizeVin(payload.vin),
    appointmentDate: `${payload.date}T${slotStart(payload.timeSlot)}:00`,
    serviceType: payload.serviceType,
    ...(payload.packageKm ? { mileageMilestone: payload.packageKm } : {}),
    ...(payload.plate ? { licensePlate: payload.plate } : {}),
    ...(payload.note ? { note: payload.note } : {}),
  });

  const code =
    data.appointmentCode ??
    (data.id ? `APT-${data.id.slice(0, 8).toUpperCase()}` : 'ĐANG CẬP NHẬT');
  return {
    code,
    message: `Đã ghi nhận lịch hẹn cho xe ${normalizeVin(payload.vin)}.`,
    scheduledFor: data.appointmentDate ?? `${payload.date} ${payload.timeSlot}`,
  };
}

export interface CustomerAppointment {
  id: string;
  vin: string;
  appointmentDate: string;
  serviceType: AppointmentServiceType;
  status: string;
  mileageMilestone?: number;
  licensePlate?: string;
  note?: string;
  appointmentCode?: string;
}

export interface MyVehicle {
  vin: string;
  brand?: string;
  model?: string;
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

/** PATCH /api/v1/services/appointments/{id}/cancel */
export async function cancelAppointment(id: string): Promise<void> {
  await workshopHttp.patch(`/appointments/${id}/cancel`);
}
