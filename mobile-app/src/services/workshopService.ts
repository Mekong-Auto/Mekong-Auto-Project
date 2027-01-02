// src/services/workshopService.ts
import {
  CustomerVehicle,
  RecallAlert,
  JobCard,
  JobTask,
  JobTaskStatus,
} from '../types/database';
import { USE_MOCK_API } from './axiosClient';

const DEMO_ONLY_ERROR =
  'workshopService chỉ dùng cho chế độ dữ liệu mẫu; kết nối Workshop thật đi qua workshopIntakeService / workshopTechnicianService.';

/**
 * Mở rộng kiểu JobTask để mang theo dữ liệu đối chiếu tiếp nhận từ Cố vấn dịch vụ
 * (ảnh vết trầy xước intake_images, số ODO và mức nhiên liệu lúc vào xưởng)
 */
export type TechnicianJobTask = JobTask & {
  operation_code?: string;
  intake_images?: string[];
  mileage_at_intake?: number;
  fuel_level?: string;
  job_card_status?: string;
  vehicle_model?: string;
  customer_name?: string;
};

/**
 * Mở rộng kiểu payload tiếp nhận xe để tương thích mọi tên trường ODO trong JobCard
 */
export type ReceptionPayload = Partial<JobCard> & {
  task_name?: string;
  service_type?: string;
  mileage_at_intake?: number;
  odo_in?: number;
  mileage_in?: number;
  current_mileage?: number;
  intake_images?: string[];
  fuel_level?: string;
};

/**
 * Chuẩn hóa chuỗi thời gian TIMESTAMPTZ (ISO-8601 từ PostgreSQL) về giờ HH:mm hiển thị trên Mobile
 */
const formatTimeDisplay = (rawTime?: string | null): string | null => {
  if (!rawTime) return null;
  if (/^\d{2}:\d{2}$/.test(rawTime)) return rawTime;
  const parsed = new Date(rawTime);
  if (isNaN(parsed.getTime())) return rawTime;
  return parsed.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

// Giữ VIN mẫu đồng nhất với seed Workshop 048 + 052 (0001 thuộc 37 VIN triệu hồi, 0050 là Fortuner không triệu hồi).
export const WORKSHOP_SAMPLE_VINS = {
  recall: 'RL4BZ3CDX00000001',
  standard: 'RL4BZ3CDX00000050',
} as const;

const MOCK_VEHICLES: Record<string, CustomerVehicle> = {
  [WORKSHOP_SAMPLE_VINS.recall]: {
    vin: WORKSHOP_SAMPLE_VINS.recall,
    license_plate: '51A-TEST01',
    customer_name: 'Khách hàng demo',
    brand: 'Toyota',
    model: 'Vios',
    production_year: 2026,
    current_mileage: 15000,
    color: 'Bạc',
  },
  [WORKSHOP_SAMPLE_VINS.standard]: {
    vin: WORKSHOP_SAMPLE_VINS.standard,
    license_plate: '51A-DT050',
    customer_name: 'Khách hàng demo',
    brand: 'Toyota',
    model: 'Fortuner',
    production_year: 2026,
    current_mileage: 10000,
    color: 'Trắng',
  },
  MR2KUAAG2N0056519: {
    vin: 'MR2KUAAG2N0056519',
    license_plate: '60A-888.99',
    customer_id: 'cust-uuid-001',
    customer_name: 'Nguyễn Văn An',
    customer_phone: '0909123456',
    brand: 'Toyota',
    model: 'Corolla Cross 1.8HEV Hybrid',
    production_year: 2026,
    current_mileage: 9850,
    color: 'Trắng Ngọc Trai',
  },
  RKLBA0BE4N1004345: {
    vin: 'RKLBA0BE4N1004345',
    license_plate: '51K-666.88',
    customer_id: 'cust-uuid-002',
    customer_name: 'Trần Thị Bích',
    customer_phone: '0918654321',
    brand: 'Toyota',
    model: 'Corolla Altis 1.8HEV Hybrid',
    production_year: 2025,
    current_mileage: 4900,
    color: 'Trắng Ngọc Trai',
  },
};

// Dữ liệu giả lập khớp chuẩn bảng recall_campaigns & recall_vins (seed Workshop 048 + 052)
const MOCK_RECALLS: Record<string, RecallAlert> = {
  [WORKSHOP_SAMPLE_VINS.recall]: {
    campaign_id: 2,
    campaign_code: 'RC-2026-TAKATA-01',
    title: 'Chiến dịch thay thế cụm bơm khí túi khí phía người lái',
    description: 'Mã phụ tùng: AIRBAG-MODULE-01',
    vin: WORKSHOP_SAMPLE_VINS.recall,
    is_serviced: false,
  },
};

// Danh sách công việc tại khoang xưởng của Kỹ thuật viên (chế độ demo)
let MOCK_TECH_TASKS: TechnicianJobTask[] = [
  {
    task_id: 'task-001',
    job_card_id: 'jc-uuid-1024',
    job_card_number: 'JC-2026-1024',
    vin: WORKSHOP_SAMPLE_VINS.recall,
    license_plate: '51A-TEST01',
    bay_id: 1,
    bay_number: 'BAY-01 (Sửa chữa nhanh)',
    technician_id: 'tech-uuid-01',
    task_name:
      '[TRIỆU HỒI RC-2026-TAKATA-01] Thay thế cụm bơm khí túi khí phía người lái + Bảo dưỡng 15.000km',
    standard_labor_hours: 1.5,
    hourly_rate: 350000,
    status: 'DISPATCHED',
    started_at: null,
    finished_at: null,
    mileage_at_intake: 15000,
    fuel_level: '3/4',
    intake_images: [],
    vehicle_model: 'Toyota Vios',
    customer_name: 'Khách hàng demo',
  },
  {
    task_id: 'task-002',
    job_card_id: 'jc-uuid-1020',
    job_card_number: 'JC-2026-1020',
    vin: WORKSHOP_SAMPLE_VINS.standard,
    license_plate: '51A-DT050',
    bay_id: 5,
    bay_number: 'BAY-05 (Bảo dưỡng định kỳ)',
    technician_id: 'tech-uuid-01',
    task_name: 'Thay dầu hộp số tự động, cân chỉnh thước lái điện tử',
    standard_labor_hours: 2.0,
    hourly_rate: 400000,
    status: 'IN_PROGRESS',
    started_at: '08:30',
    finished_at: null,
    mileage_at_intake: 10000,
    fuel_level: '1/2',
    intake_images: [],
    vehicle_model: 'Toyota Fortuner',
    customer_name: 'Khách hàng demo',
  },
];

export const workshopService = {
  // 1. Tra cứu hồ sơ xe theo VIN (chế độ demo)
  async getVehicleByVin(vin: string, demo = USE_MOCK_API): Promise<CustomerVehicle> {
    if (!demo) throw new Error(DEMO_ONLY_ERROR);
    const cleanVin = vin.trim().toUpperCase();
    await new Promise((r) => setTimeout(r, 380));
    const found = MOCK_VEHICLES[cleanVin];
    if (!found) {
      throw new Error(
        `VIN này chưa có trong dữ liệu demo. Chọn VIN mẫu trên màn hình hoặc nhập ${WORKSHOP_SAMPLE_VINS.recall}.`
      );
    }
    return found;
  },

  // 2. Kiểm tra cảnh báo triệu hồi (chế độ demo)
  async checkRecallByVin(vin: string, demo = USE_MOCK_API): Promise<RecallAlert | null> {
    if (!demo) throw new Error(DEMO_ONLY_ERROR);
    const cleanVin = vin.trim().toUpperCase();
    await new Promise((r) => setTimeout(r, 300));
    return MOCK_RECALLS[cleanVin] || null;
  },

  // 3. Tạo phiếu tiếp nhận xe mẫu (chế độ demo)
  async createReception(
    payload: ReceptionPayload,
    demo = USE_MOCK_API,
  ): Promise<{ job_card_number: string }> {
    if (!demo) throw new Error(DEMO_ONLY_ERROR);
    await new Promise((r) => setTimeout(r, 550));
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const jobCardNumber = `JC-2026-${randomNum}`;
    const vehicleInfo = payload.vin ? MOCK_VEHICLES[payload.vin] : undefined;

    const resolvedMileage =
      payload.mileage_at_intake ??
      payload.odo_in ??
      payload.mileage_in ??
      payload.current_mileage ??
      vehicleInfo?.current_mileage;

    const newTask: TechnicianJobTask = {
      task_id: `task-${randomNum}`,
      job_card_id: `jc-uuid-${randomNum}`,
      job_card_number: jobCardNumber,
      vin: payload.vin || WORKSHOP_SAMPLE_VINS.standard,
      license_plate: vehicleInfo?.license_plate || '51A-DT050',
      bay_id: 3,
      bay_number: 'BAY-03 (Bảo dưỡng định kỳ)',
      technician_id: 'tech-uuid-01',
      task_name:
        payload.initial_symptoms || 'Bảo dưỡng định kỳ & kiểm tra tổng quát',
      standard_labor_hours: 1.5,
      hourly_rate: 350000,
      status: 'DISPATCHED',
      started_at: null,
      finished_at: null,
      intake_images: payload.intake_images ? [...payload.intake_images] : [],
      mileage_at_intake: resolvedMileage,
      fuel_level: payload.fuel_level,
      vehicle_model: vehicleInfo ? `${vehicleInfo.brand} ${vehicleInfo.model}` : 'Toyota',
      customer_name: vehicleInfo?.customer_name ?? 'Khách hàng demo',
    };
    MOCK_TECH_TASKS = [newTask, ...MOCK_TECH_TASKS];

    return { job_card_number: jobCardNumber };
  },

  // 4. Lấy danh sách công việc của Kỹ thuật viên tại khoang xưởng (chế độ demo)
  async getTechnicianTasks(demo = USE_MOCK_API): Promise<TechnicianJobTask[]> {
    if (!demo) throw new Error(DEMO_ONLY_ERROR);
    await new Promise((r) => setTimeout(r, 320));
    return [...MOCK_TECH_TASKS];
  },

  // 5. Thêm nhanh Task mới được đẩy về từ WebSocket (/ws/service-progress) trong chế độ demo
  prependRealtimeTask(newTask: TechnicianJobTask): TechnicianJobTask[] {
    const exists = MOCK_TECH_TASKS.some((t) => t.task_id === newTask.task_id);
    if (!exists) {
      MOCK_TECH_TASKS = [newTask, ...MOCK_TECH_TASKS];
    }
    return [...MOCK_TECH_TASKS];
  },

  // 6. Cập nhật tiến độ sửa chữa (chế độ demo)
  async updateTaskStatus(
    taskId: string,
    _jobCardId: string,
    newStatus: JobTaskStatus,
    demo = USE_MOCK_API,
  ): Promise<TechnicianJobTask> {
    if (!demo) throw new Error(DEMO_ONLY_ERROR);
    const nowTime = formatTimeDisplay(new Date().toISOString());

    await new Promise((r) => setTimeout(r, 380));
    MOCK_TECH_TASKS = MOCK_TECH_TASKS.map((t) => {
      if (t.task_id === taskId) {
        return {
          ...t,
          status: newStatus,
          started_at:
            newStatus === 'IN_PROGRESS' && !t.started_at ? nowTime : t.started_at,
          finished_at: newStatus === 'FINISHED' ? nowTime : t.finished_at,
        };
      }
      return t;
    });

    const updated = MOCK_TECH_TASKS.find((t) => t.task_id === taskId);
    if (!updated) {
      throw new Error('Không tìm thấy hạng mục công việc demo để cập nhật.');
    }
    return updated;
  },

  async getWarrantyPolicy(vin: string, demo = USE_MOCK_API) {
    if (!demo) return null;
    const found = MOCK_VEHICLES[vin.trim().toUpperCase()];
    const mileage = found?.current_mileage ?? 18500;
    const kmLimit = 100000;
    const kmRemaining = Math.max(0, kmLimit - mileage);
    return {
      eligible: kmRemaining > 0,
      endDate: '2029-12-31',
      kmLimit,
      currentMileage: mileage,
      kmRemaining,
      reason: kmRemaining > 0
        ? 'Xe còn trong thời hạn bảo hành 3 năm / 100.000 km chính hãng.'
        : 'Xe đã vượt giới hạn km bảo hành tiêu chuẩn.',
    };
  },

  async getVehicleServiceHistory(vin: string, demo = USE_MOCK_API) {
    if (!demo) return [];
    const upper = vin.trim().toUpperCase();
    const found = MOCK_VEHICLES[upper];
    if (!found) return [];
    return [
      {
        jobCardId: `demo-hist-${upper.slice(-4)}`,
        jobCardNumber: `JC-HIST-${upper.slice(-4)}`,
        status: 'COMPLETED',
        completedAt: '2026-10-15T09:30:00+07:00',
        totalAmount: 1850000,
        services: ['Bảo dưỡng định kỳ 10.000 km', 'Thay dầu động cơ & lọc dầu'],
        intakeOdometer: Math.max(5000, found.current_mileage - 5000),
        serviceType: 'PERIODIC_MAINTENANCE',
        dealerName: 'Mekong Auto 3S',
      },
    ];
  },

  async getVehicleLifecycle(vin: string, demo = USE_MOCK_API) {
    if (!demo) return null;
    const upper = vin.trim().toUpperCase();
    const found = MOCK_VEHICLES[upper];
    if (!found) return null;
    const recall = MOCK_RECALLS[upper];
    const events = [
      ...(recall
        ? [
            {
              eventType: 'RECALL_CAMPAIGN' as const,
              occurredAt: '2026-12-01T08:00:00+07:00',
              referenceId: `demo-recall-${recall.campaign_id}`,
              referenceCode: recall.campaign_code,
              status: recall.is_serviced ? 'COMPLETED' : 'NOT_STARTED',
              title: `Chiến dịch triệu hồi ${recall.campaign_code}`,
              summary: `${recall.title} · ${recall.is_serviced ? 'Đã hoàn tất xử lý' : 'Chưa hoàn tất'}`,
              metadata: { campaignCode: recall.campaign_code },
              details: null,
            },
          ]
        : []),
      {
        eventType: 'JOB_CARD' as const,
        occurredAt: '2026-10-15T11:20:00+07:00',
        referenceId: `demo-hist-${upper.slice(-4)}`,
        referenceCode: `JC-HIST-${upper.slice(-4)}`,
        status: 'COMPLETED',
        title: `Lệnh sửa chữa JC-HIST-${upper.slice(-4)}`,
        summary: 'Loại: PERIODIC_MAINTENANCE · Thanh toán: CUSTOMER · Trạng thái: COMPLETED',
        metadata: {
          serviceType: 'PERIODIC_MAINTENANCE',
          billingMode: 'CUSTOMER',
          intakeOdometer: Math.max(5000, found.current_mileage - 5000),
          approvedQuotationTotal: 1850000,
        },
        details: {
          bay: 'BAY-03',
          bayName: 'Khoang BAY-03',
          qcResult: 'PASSED',
          technicianNames: ['KTV Nguyễn Minh Quân'],
        },
      },
      {
        eventType: 'APPOINTMENT' as const,
        occurredAt: '2026-10-14T15:00:00+07:00',
        referenceId: `demo-appt-${upper.slice(-4)}`,
        referenceCode: `APT-${upper.slice(-4)}`,
        status: 'ARRIVED',
        title: 'Lịch hẹn dịch vụ (PERIODIC_MAINTENANCE)',
        summary: 'Khách đặt lịch bảo dưỡng mốc 10.000 km tại xưởng Mekong Auto 3S.',
        metadata: { serviceType: 'PERIODIC_MAINTENANCE' },
        details: null,
      },
      {
        eventType: 'PRE_DELIVERY_ACCESSORY' as const,
        occurredAt: '2026-02-12T16:15:00+07:00',
        referenceId: `demo-acc-${upper.slice(-4)}`,
        referenceCode: `ACC-${upper.slice(-4)}`,
        status: 'COMPLETED',
        title: 'Lắp phụ kiện trước bàn giao',
        summary: 'Phim cách nhiệt 3M, camera hành trình & thảm sàn 5D · Đã nghiệm thu QC.',
        metadata: null,
        details: null,
      },
      {
        eventType: 'SALES_DELIVERY_SYNC' as const,
        occurredAt: '2026-02-15T09:00:00+07:00',
        referenceId: upper,
        referenceCode: upper,
        status: 'DELIVERED',
        title: 'Tiếp nhận / đồng bộ bàn giao xe mới từ Sales',
        summary: `Bàn giao xe ${found.brand} ${found.model} (${found.license_plate}) và kích hoạt bảo hành hãng.`,
        metadata: null,
        details: null,
      },
    ];
    return {
      generatedAt: '2026-12-24T17:00:00+07:00',
      fromDate: null,
      toDate: null,
      sortOrder: 'DESC',
      totalEvents: events.length,
      deliveredAt: '2026-02-15',
      events,
    };
  },
};
