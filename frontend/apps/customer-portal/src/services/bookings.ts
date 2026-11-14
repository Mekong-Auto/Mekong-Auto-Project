import { formatDate } from '../lib/format';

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

export interface ServiceBookingPayload {
  serviceType: string;
  packageKm?: number;
  vin: string;
  plate?: string;
  date: string;
  timeSlot: string;
  note?: string;
}

/** TODO(api): POST /api/v1/services/appointments */
export async function createServiceBooking(payload: ServiceBookingPayload): Promise<BookingResult> {
  await wait(750);
  return {
    code: makeCode('SB'),
    message: `Đã ghi nhận lịch hẹn ${payload.serviceType} cho xe ${payload.vin}.`,
    scheduledFor: `${payload.date} ${payload.timeSlot}`,
  };
}

export interface ReviewPayload {
  rating: number;
  scores: Record<string, number>;
  content: string;
  name: string;
}

/** TODO(api): POST /api/v1/finance/customer-reviews */
export async function submitReview(payload: ReviewPayload): Promise<BookingResult> {
  await wait(650);
  return {
    code: makeCode('RV'),
    message: `Cảm ơn ${payload.name}! Đánh giá ${payload.rating} sao của bạn đã được ghi nhận.`,
    scheduledFor: new Date().toISOString(),
  };
}
