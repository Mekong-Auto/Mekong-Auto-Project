// src/services/salesService.ts
import {
  Lead,
  VehicleInventoryItem,
  TestDriveAppointment,
  SalesQuotation,
  VinReservation,
} from '../types/database';
import {
  axiosClient,
  resolveServiceUrl,
  USE_MOCK_API,
} from './axiosClient';

/**
 * Chuẩn hóa chuỗi thời gian hẹn lái thử từ Mobile sang chuẩn ISO-8601 TIMESTAMPTZ cho PostgreSQL
 */
const toPostgresTimestamp = (displayDate: string): string => {
  // Nếu người dùng nhập dạng "05/11/2026 - 09:30", chuyển sang ISO-8601
  const match = displayDate.match(
    /(\d{1,2})\/(\d{1,2})\/(\d{4})\s*[-•]?\s*(\d{1,2}):(\d{2})/
  );
  if (match) {
    const [, day, month, year, hour, minute] = match;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(
      2,
      '0'
    )}T${hour.padStart(2, '0')}:${minute}:00+07:00`;
  }
  const parsed = new Date(displayDate);
  return isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
};

// 1. Dữ liệu giả lập Khách tiềm năng kèm điểm AI (Bảng leads - mekong_sales & FastAPI SV09)
let MOCK_LEADS: Lead[] = [
  {
    lead_id: 'lead-001',
    customer_id: 'cust-sales-01',
    customer_name: 'Lê Hoàng Nam',
    customer_phone: '0903111222',
    assigned_sales_staff_id: 'sales-uuid-01',
    source: 'SHOWROOM_DIRECT',
    interested_model_id: 1,
    interested_model_name: 'Mekong Pickup Raptor 4x4 (Đỏ)',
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
    interested_model_id: 2,
    interested_model_name: 'CROSS-2026 1.8 HEV Hybrid',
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
    interested_model_id: 3,
    interested_model_name: 'SEDAN-LUX 2.0 Turbo',
    lead_status: 'CONTACTED',
    ai_score: 34.0,
    ai_classification: 'COLD',
    last_contact_date: '01/11/2026',
    next_follow_up_date: '10/11/2026',
  },
];

// 2. Dữ liệu giả lập Kho xe theo VIN (Bảng vehicle_inventory - mekong_vehicle SV03)
let MOCK_INVENTORY: VehicleInventoryItem[] = [
  {
    vin: 'VN1PICKUP2026RED1',
    variant_id: 101,
    model_name: 'Mekong Pickup',
    variant_name: 'Raptor 2.0 Bi-Turbo 4x4',
    listed_price: 980000000,
    engine_number: 'ENG-PK-8891',
    color: 'Đỏ (Chiếc cuối trong kho)',
    status: 'IN_WAREHOUSE',
    location: 'Kho A - Ô 01 (Đồng Nai)',
    pdi_status: 'PASSED',
  },
  {
    vin: 'VN1PICKUP2026RED2',
    variant_id: 101,
    model_name: 'Mekong Pickup',
    variant_name: 'Raptor 2.0 Bi-Turbo 4x4',
    listed_price: 980000000,
    engine_number: 'ENG-PK-9920',
    color: 'Đỏ (Đang vận chuyển từ hãng)',
    status: 'INCOMING',
    location: 'Đang về kho (Dự kiến 3 ngày)',
    pdi_status: 'PENDING',
  },
  {
    vin: 'VN1CROSS2026WHT01',
    variant_id: 102,
    model_name: 'CROSS-2026',
    variant_name: '1.8 HEV Hybrid Premium',
    listed_price: 860000000,
    engine_number: 'ENG-CR-3312',
    color: 'Trắng Ngọc Trai',
    status: 'IN_WAREHOUSE',
    location: 'Showroom Trưng Bày',
    pdi_status: 'PASSED',
  },
  {
    vin: 'VN1DEMO2026TEST01',
    variant_id: 102,
    model_name: 'CROSS-2026',
    variant_name: '1.8 HEV Hybrid (Xe Lái Thử)',
    listed_price: 860000000,
    engine_number: 'ENG-CR-0001',
    color: 'Đen Ánh Kim',
    status: 'TEST_DRIVE',
    location: 'Bãi xe Lái thử Showroom',
    pdi_status: 'PASSED',
  },
];

let MOCK_TEST_DRIVES: TestDriveAppointment[] = [];

export const salesService = {
  // Lấy danh sách Lead được phân công (hỗ trợ cả Flat DTO và Nested DTO từ SV02 + SV09)
  async getAssignedLeads(): Promise<Lead[]> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 300));
      return [...MOCK_LEADS].sort((a, b) => b.ai_score - a.ai_score);
    }
    const url = resolveServiceUrl('sales', '/sales/leads');
    const res = await axiosClient.get<
      Array<
        Lead & {
          customer?: { full_name?: string; phone?: string };
          interested_model?: { model_name?: string };
        }
      >
    >(url);
    return res.data
      .map((item) => ({
        ...item,
        customer_name:
          item.customer_name ?? item.customer?.full_name ?? 'Khách hàng tiềm năng',
        customer_phone: item.customer_phone ?? item.customer?.phone ?? '',
        interested_model_name:
          item.interested_model_name ??
          item.interested_model?.model_name ??
          `Mẫu xe #${item.interested_model_id}`,
      }))
      .sort((a, b) => b.ai_score - a.ai_score);
  },

  // Đặt lịch lái thử kèm ảnh bằng lái xe (Bảng test_drive_appointments - mekong_sales)
  async createTestDrive(
    payload: Omit<TestDriveAppointment, 'appointment_id' | 'status'>
  ): Promise<TestDriveAppointment> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 480));
      const created: TestDriveAppointment = {
        ...payload,
        appointment_id: `td-${Date.now()}`,
        status: 'SCHEDULED',
      };
      MOCK_TEST_DRIVES = [created, ...MOCK_TEST_DRIVES];
      MOCK_LEADS = MOCK_LEADS.map((l) =>
        l.lead_id === payload.lead_id ? { ...l, lead_status: 'TEST_DRIVEN' } : l
      );
      return created;
    }
    const url = resolveServiceUrl('sales', '/sales/test-drives');
    const res = await axiosClient.post<TestDriveAppointment>(url, {
      ...payload,
      appointment_date: toPostgresTimestamp(payload.appointment_date),
    });
    return res.data;
  },

  // Lấy danh sách kho xe theo VIN (Bảng vehicle_inventory - mekong_vehicle SV03)
  async getVehicleInventory(): Promise<VehicleInventoryItem[]> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 300));
      return [...MOCK_INVENTORY];
    }
    const url = resolveServiceUrl('vehicle', '/vehicles/inventory');
    const res = await axiosClient.get<
      Array<
        VehicleInventoryItem & {
          variant?: {
            variant_name?: string;
            listed_price?: number;
            model?: { model_name?: string };
          };
        }
      >
    >(url);
    return res.data.map((car) => ({
      ...car,
      model_name:
        car.model_name ?? car.variant?.model?.model_name ?? 'Mekong Motors',
      variant_name:
        car.variant_name ?? car.variant?.variant_name ?? `Phiên bản #${car.variant_id}`,
      listed_price: car.listed_price ?? car.variant?.listed_price ?? 0,
    }));
  },

  // Giữ xe theo VIN (Bảng vin_reservations - Chống trùng giữ xe đồng thời TH1)
  async reserveVin(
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

      return {
        reservation: {
          reservation_id: `res-${Date.now()}`,
          vin,
          lead_id: leadId,
          sales_staff_id: 'sales-uuid-01',
          hold_type: holdType,
          status: 'PENDING_DEPOSIT',
          expires_at: '24 giờ (Chờ Kế toán xác nhận cọc)',
        },
      };
    }

    const url = resolveServiceUrl('vehicle', '/vehicles/reservations');
    const res = await axiosClient.post<{
      reservation?: VinReservation;
      conflictSuggestion?: VehicleInventoryItem;
    }>(url, {
      vin,
      lead_id: leadId,
    });
    return res.data;
  },

  // Tạo báo giá nhanh lăn bánh (Bảng sales_quotations - mekong_sales SV02)
  async submitQuickQuote(payload: SalesQuotation): Promise<SalesQuotation> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 450));
      return {
        ...payload,
        quotation_id: `QT-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      };
    }
    const url = resolveServiceUrl('sales', '/sales/quotations');
    const res = await axiosClient.post<SalesQuotation>(url, payload);
    return res.data;
  },
};