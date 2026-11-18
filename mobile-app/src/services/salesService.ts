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
import { parseSalesAppointment } from '../utils/salesAppointment';
import { readDemoSalesRecords, saveDemoSalesRecord } from './salesDemoHistory';

type SalesResponse<T> = { data: T };

type LeadResponse = {
  leadId: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  assignedSalesStaffId?: string;
  source: Lead['source'];
  interestedModelId?: number;
  leadStatus: Lead['lead_status'];
  aiScore?: number;
  aiClassification?: Lead['ai_classification'];
  lastContactDate?: string;
  nextFollowUpDate?: string;
};

type TestDriveResponse = {
  appointmentId: string;
  leadId: string;
  customerId: string;
  vehicleInventoryId: string;
  salesStaffId: string;
  appointmentDate: string;
  licenseImageUrl: string;
  status: TestDriveAppointment['status'];
  feedbackNotes?: string | null;
};

type QuotationResponse = {
  quotationId: string;
  quotationCode: string;
  leadId: string;
  variantId: number;
  salesStaffId: string;
  basePrice: number;
  discountAmount: number;
  registrationFeeEstimated: number;
  insuranceEstimated: number;
  totalAmount: number;
  requiresManagerApproval: boolean;
  approvalStatus: SalesQuotation['approval_status'];
};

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

// 1. Dữ liệu giả lập Khách tiềm năng kèm điểm AI (Bảng leads - mekong_sales & FastAPI SV09)
const MOCK_LEADS: Lead[] = [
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

const demoRecordId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`.toUpperCase();

const demoCustomerName = (leadId: string) =>
  MOCK_LEADS.find((lead) => lead.lead_id === leadId)?.customer_name ?? 'Khách hàng demo';

const demoVehicleName = (car?: VehicleInventoryItem) =>
  [car?.model_name, car?.variant_name].filter(Boolean).join(' ') || 'Xe demo';

export const salesService = {
  getDemoSalesHistory() {
    if (!USE_MOCK_API) return { testDrives: [], quotations: [] };
    return {
      testDrives: readDemoSalesRecords('testDrives')
        .sort((a, b) => a.appointment_date.localeCompare(b.appointment_date)),
      quotations: readDemoSalesRecords('quotations')
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.quotation_id.localeCompare(a.quotation_id)),
    };
  },

  // Sales phân trang danh sách Lead và trả điểm AI nếu đã chấm.
  async getAssignedLeads(): Promise<Lead[]> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 300));
      return [...MOCK_LEADS].sort((a, b) => (b.ai_score ?? -1) - (a.ai_score ?? -1));
    }
    const url = resolveServiceUrl('sales', '/sales/leads');
    const { data } = await axiosClient.get<SalesResponse<LeadResponse[]>>(url, {
      params: { sort: 'aiScore,desc' },
    });
    if (!Array.isArray(data?.data)) throw new Error('Sales chưa trả về danh sách khách hàng hợp lệ.');
    return data.data
      .map((item): Lead => ({
        lead_id: item.leadId,
        customer_id: item.customerId,
        customer_name: item.customerName ?? 'Khách hàng tiềm năng',
        customer_phone: item.customerPhone ?? '',
        assigned_sales_staff_id: item.assignedSalesStaffId ?? '',
        source: item.source,
        interested_model_id: item.interestedModelId ?? 0,
        interested_model_name: item.interestedModelId ? `Mẫu xe #${item.interestedModelId}` : undefined,
        lead_status: item.leadStatus,
        ai_score: item.aiScore ?? null,
        ai_classification: item.aiClassification ?? null,
        last_contact_date: item.lastContactDate,
        next_follow_up_date: item.nextFollowUpDate,
      }))
      .sort((a, b) => (b.ai_score ?? -1) - (a.ai_score ?? -1));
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
    const vehicleInventoryId = payload.vehicle_inventory_id.trim().toUpperCase();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vehicleInventoryId)) {
      throw new Error('Chọn xe lái thử có VIN hợp lệ từ kho xe.');
    }
    const url = resolveServiceUrl('sales', '/sales/test-drives');
    const { data } = await axiosClient.post<SalesResponse<TestDriveResponse>>(url, {
      leadId: payload.lead_id,
      customerId: payload.customer_id.trim() || undefined,
      vehicleInventoryId,
      appointmentDate,
      licenseImageUrl,
    });
    const appointment = data?.data;
    if (!appointment?.appointmentId || !Number.isFinite(Date.parse(appointment.appointmentDate))) {
      throw new Error('Sales chưa xác nhận được mã lịch và thời gian lái thử.');
    }
    return {
      appointment_id: appointment.appointmentId,
      lead_id: appointment.leadId,
      customer_id: appointment.customerId,
      vehicle_inventory_id: appointment.vehicleInventoryId,
      sales_staff_id: appointment.salesStaffId,
      appointment_date: appointment.appointmentDate,
      license_image_url: appointment.licenseImageUrl,
      status: appointment.status,
      feedback_notes: appointment.feedbackNotes,
    };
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
    if (!Number.isSafeInteger(payload.discount_amount) || payload.discount_amount < 0 ||
      (payload.base_price > 0 && payload.discount_amount > payload.base_price)) {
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
    const url = resolveServiceUrl('sales', '/sales/quotations');
    const { data } = await axiosClient.post<SalesResponse<QuotationResponse>>(url, {
      leadId: payload.lead_id,
      variantId: payload.variant_id,
      discountAmount: payload.discount_amount,
    });
    const quote = data?.data;
    if (!quote?.quotationId || !Number.isFinite(quote.totalAmount) ||
      !['DRAFT', 'PENDING', 'APPROVED', 'REJECTED'].includes(quote.approvalStatus)) {
      throw new Error('Sales chưa xác nhận được tổng tiền hoặc trạng thái báo giá.');
    }
    return {
      quotation_id: quote.quotationId,
      quotation_code: quote.quotationCode,
      lead_id: quote.leadId,
      variant_id: quote.variantId,
      sales_staff_id: quote.salesStaffId,
      base_price: quote.basePrice,
      discount_amount: quote.discountAmount,
      registration_fee_estimated: quote.registrationFeeEstimated,
      insurance_estimated: quote.insuranceEstimated,
      total_amount: quote.totalAmount,
      requires_manager_approval: quote.requiresManagerApproval,
      approval_status: quote.approvalStatus,
    };
  },
};
